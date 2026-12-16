'use strict';

/**
 * Admin dashboard data — money, real users, activity.
 *
 * WHY THIS IS NOT PART OF THE APP
 *   A student account must never be able to become an admin, and the admin
 *   surface must never appear in the app: no nav entry, no route in the React
 *   bundle, no link from anywhere. #admin only exists if you know the address.
 *
 *   That makes the guard the whole security model. Three things protect it:
 *
 *   1. A SEPARATE SECRET. ADMIN_PASSWORD is its own environment variable, not a
 *      flag on a student row. Compromising a student account cannot reach this
 *      even if the router were wrong, because there is no student-shaped key.
 *   2. A SIGNED, SHORT-LIVED TOKEN. Sign-in exchanges the password for an HMAC
 *      token with an expiry, so the password is not resent on every request and
 *      is not stored in the browser beyond the initial exchange.
 *   3. LOUD FAILURE. With no ADMIN_PASSWORD set the endpoints return 503 and
 *      nothing renders. A missing secret must not mean an open door.
 *
 *   Rate limiting is applied to sign-in by server/index.js like every other
 *   route; a brute force is throttled per IP by that limiter.
 */

const crypto = require('node:crypto');
const express = require('express');

const { wrap } = require('../middleware/error');
const config = require('../config');
const { getStore } = require('../store');
const gateway = require('../lib/paymentGateway');
const questions = require('../lib/questions');

const router = express.Router();

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // one working day

/*
 * Statuses that mean "the money arrived".
 *
 * The payments table is written by two different paths: a checkout row starts
 * 'pending', and activatePremium() marks a verified payment 'success'. (The
 * /payment/confirm response says 'paid' to the browser, which is where the
 * wrong assumption came from.) Counting only the literal string 'paid' meant
 * every settled payment was invisible: "Earned", "Collected", "Paid at least
 * once" and the revenue chart stayed at ₦0 no matter how many students paid.
 * Accept all the settled spellings so a future writer cannot reintroduce it.
 */
const PAID_STATUSES = new Set(['paid', 'success', 'successful', 'completed']);
const isPaidStatus = (status) => PAID_STATUSES.has(String(status || '').toLowerCase());

/* --------------------------- credentials --------------------------- */

/**
 * The admin password.
 *
 * Read from the environment at request time rather than at boot, so rotating it
 * on Vercel takes effect without a redeploy of anything else. Trimmed: a
 * trailing newline pasted into the Vercel dashboard is the classic reason a
 * correct password "does not work".
 */
function adminPassword() {
  return String(process.env.ADMIN_PASSWORD || '').trim();
}

function isConfigured() {
  return adminPassword().length > 0;
}

/** Constant-time compare that does not leak length through an early return. */
function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  if (x.length !== y.length) {
    // Compare against itself so the timing is the same shape either way.
    crypto.timingSafeEqual(x, x);
    return false;
  }
  return crypto.timingSafeEqual(x, y);
}

/**
 * The signing key is derived from the password, not stored separately.
 *
 * That means rotating ADMIN_PASSWORD invalidates every issued token, which is
 * exactly what you want after a password change: old sessions die with it.
 */
function signingKey() {
  return crypto.createHash('sha256').update(`acquired-admin|${adminPassword()}`).digest();
}

function issueToken() {
  const expires = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ exp: expires })).toString('base64url');
  const sig = crypto.createHmac('sha256', signingKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', signingKey()).update(payload).digest('base64url');
  if (!safeEqual(sig, expected)) return false;
  try {
    const body = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number(body.exp) > Date.now();
  } catch {
    return false;
  }
}

/**
 * Guard for everything except sign-in.
 *
 * The token travels in the `x-admin-token` header rather than a cookie: this
 * page is not part of the app, must not share the student session cookie, and
 * must not be sendable by a browser automatically from another origin.
 */
function requireAdmin(req, res, next) {
  if (!isConfigured()) {
    return res.status(503).json({
      ok: false,
      error: 'ADMIN_PASSWORD is not set on this deployment',
    });
  }
  const token = req.get('x-admin-token') || '';
  if (!verifyToken(token)) {
    return res.status(401).json({ ok: false, error: 'not signed in as admin' });
  }
  return next();
}

/* ------------------------------ helpers ----------------------------- */

const NAIRA = (kobo) => Math.round(Number(kobo) || 0) / 100;

/** '2026-12-14T09:00:00.000Z' -> '2026-12-14' in the student's timezone. */
function dayKey(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  // WAT is UTC+1 with no DST, and every student is on it.
  const shifted = new Date(d.getTime() + 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

function daysAgo(n) {
  const now = new Date();
  const out = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    out.push(dayKey(new Date(now.getTime() - i * 24 * 60 * 60 * 1000)));
  }
  return out;
}

/**
 * What counts as a real student.
 *
 * Seed rows exist to make the leaderboard look populated before launch. Counting
 * them as users would lie to you about growth, so they are separated out and
 * never enter any money figure.
 */
function isSeed(user) {
  if (user.is_seed) return true;
  const phone = String(user.phone || '');
  // Belt and braces: the seed script's numbers are not valid Nigerian lines.
  return /^2340{5,}/.test(phone) || /^0{6,}/.test(phone);
}

/* ------------------------------ routes ------------------------------ */

/**
 * GET /admin/stats  — is the dashboard available at all?
 * Deliberately public and content-free, so the page can say "not configured"
 * instead of showing a login box that cannot work.
 */
router.get(
  '/admin/ping',
  wrap(async (_req, res) => {
    res.json({ ok: true, configured: isConfigured() });
  })
);

/** POST /admin/login  { password } -> { token, expiresAt } */
router.post(
  '/admin/login',
  wrap(async (req, res) => {
    if (!isConfigured()) {
      return res.status(503).json({ ok: false, error: 'ADMIN_PASSWORD is not set on this deployment' });
    }

    const given = String((req.body || {}).password || '');
    if (!given) {
      return res.status(400).json({ ok: false, error: 'a password is required' });
    }
    if (!safeEqual(given, adminPassword())) {
      // A small fixed delay turns a fast local check into something that is not
      // worth hammering even before the rate limiter kicks in.
      await new Promise((r) => setTimeout(r, 400));
      return res.status(401).json({ ok: false, error: 'wrong password' });
    }

    res.json({ ok: true, token: issueToken(), expiresAt: Date.now() + TOKEN_TTL_MS });
  })
);

/**
 * GET /admin/overview — everything the dashboard shows.
 *
 * One request. The lambda on this deployment is recycled roughly every minute
 * (see /health uptimeSeconds), so a dashboard that made eight calls would be
 * eight chances to render half a page.
 */
router.get(
  '/admin/overview',
  requireAdmin,
  wrap(async (req, res) => {
    const store = await getStore();
    const snap = await store.adminSnapshot();

    const now = Date.now();
    const today = dayKey(new Date());
    const last7 = daysAgo(7);
    const last30 = daysAgo(30);

    /* ----------------------------- users ---------------------------- */

    const realUsers = snap.users.filter((u) => !isSeed(u));
    const seeds = snap.users.length - realUsers.length;

    const byPhone = new Map();
    for (const u of snap.users) byPhone.set(u.phone, u);

    // Activity is "did something", not "has an account". A signup that never
    // answered a question is not an active student.
    const activity = new Map();
    const touch = (phone, when) => {
      if (!phone || !when) return;
      const prev = activity.get(phone);
      if (!prev || String(when) > String(prev)) activity.set(phone, when);
    };
    for (const a of snap.answerStats) touch(a.phone, a.last_at);
    for (const s of snap.sessionStats) touch(s.phone, s.last_at);

    const activeSince = (ms) => {
      const cutoff = now - ms;
      let n = 0;
      for (const [phone, when] of activity) {
        const user = byPhone.get(phone);
        if (!user || isSeed(user)) continue;
        if (new Date(when).getTime() >= cutoff) n += 1;
      }
      return n;
    };

    const answersByPhone = new Map(snap.answerStats.map((a) => [a.phone, a]));
    const premiumActive = realUsers.filter(
      (u) => u.premium_until && new Date(u.premium_until).getTime() > now
    ).length;

    /* ---------------------------- revenue --------------------------- */

    /*
     * Only payments the server verified and marked paid count as revenue. A
     * 'pending' row is someone who opened checkout and walked away — it is worth
     * seeing, but it is not money.
     *
     * grossKobo is what the student actually paid (price + passed-on fee). The
     * part that is ours is baseKobo: the fee and VAT are Flutterwave's and the
     * government's, and calling the whole charge "earned" would overstate every
     * figure on the page.
     */
    const paid = snap.payments.filter((p) => isPaidStatus(p.status));
    const pending = snap.payments.filter((p) => String(p.status || '').toLowerCase() === 'pending');

    const split = gateway.feeSplit(config.premiumPriceKobo);

    let grossKobo = 0;
    let netKobo = 0;
    let feesKobo = 0;
    for (const p of paid) {
      const amount = Number(p.amount) || 0;
      grossKobo += amount;
      // A payment for the premium price nets the price. A pin order or anything
      // else is counted at face value until it has its own split.
      const isPremium = amount === split.totalKobo;
      const base = isPremium ? split.baseKobo : amount;
      netKobo += base;
      feesKobo += amount - base;
    }

    const revenueDay = new Map();
    for (const p of paid) {
      const k = dayKey(p.paid_at || p.created_at);
      if (!k) continue;
      const cur = revenueDay.get(k) || { day: k, gross: 0, net: 0, count: 0 };
      const amount = Number(p.amount) || 0;
      const base = amount === split.totalKobo ? split.baseKobo : amount;
      cur.gross += amount / 100;
      cur.net += base / 100;
      cur.count += 1;
      revenueDay.set(k, cur);
    }

    const revenueSeries = last30.map(
      (day) => revenueDay.get(day) || { day, gross: 0, net: 0, count: 0 }
    );

    /* --------------------------- funnel ----------------------------- */

    const answeredPhones = new Set(snap.answerStats.filter((a) => a.n > 0).map((a) => a.phone));
    const payersPhones = new Set(paid.map((p) => p.phone));
    const verifiedEmail = new Set(
      snap.credentials.filter((c) => c.email && !/@acquiredprep\.app$/i.test(c.email)).map((c) => c.phone)
    );

    /* --------------------------- activity --------------------------- */

    const signupDay = new Map();
    for (const u of realUsers) {
      const k = dayKey(u.created_at);
      if (!k) continue;
      signupDay.set(k, (signupDay.get(k) || 0) + 1);
    }
    const signupSeries = last30.map((day) => ({ day, count: signupDay.get(day) || 0 }));

    /* ---------------------------- tables ---------------------------- */

    const students = realUsers
      .map((u) => {
        const a = answersByPhone.get(u.phone);
        return {
          phone: u.phone,
          name: u.name || null,
          joined: dayKey(u.created_at),
          score: Number(u.score) || 0,
          streak: Number(u.streak) || 0,
          answers: a ? Number(a.n) : 0,
          correct: a ? Number(a.correct) : 0,
          lastActive: activity.get(u.phone) || null,
          premium: Boolean(u.premium_until && new Date(u.premium_until).getTime() > now),
          premiumUntil: u.premium_until || null,
          banned: Boolean(u.is_banned),
          hasEmail: verifiedEmail.has(u.phone),
          hasPaid: payersPhones.has(u.phone),
        };
      })
      .sort((x, y) => String(y.lastActive || '').localeCompare(String(x.lastActive || '')));

    const transactions = snap.payments.slice(0, 200).map((p) => ({
      reference: p.reference,
      phone: p.phone,
      amount: NAIRA(p.amount),
      status: p.status,
      channel: p.channel || null,
      created: p.created_at,
      paid: p.paid_at || null,
    }));

    res.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      configured: true,
      money: {
        gross: NAIRA(grossKobo),
        net: NAIRA(netKobo),
        fees: NAIRA(feesKobo),
        currency: 'NGN',
        paidCount: paid.length,
        pendingCount: pending.length,
        pendingValue: NAIRA(pending.reduce((s, p) => s + (Number(p.amount) || 0), 0)),
        price: NAIRA(config.premiumPriceKobo),
        charge: NAIRA(split.totalKobo),
        series: revenueSeries,
        transactionCents: 'naira',
      },
      users: {
        total: realUsers.length,
        seedRows: seeds,
        premiumActive,
        newToday: realUsers.filter((u) => dayKey(u.created_at) === today).length,
        new7: realUsers.filter((u) => last7.includes(dayKey(u.created_at))).length,
        activeToday: activeSince(24 * 60 * 60 * 1000),
        active7: activeSince(7 * 24 * 60 * 60 * 1000),
        active30: activeSince(30 * 24 * 60 * 60 * 1000),
        withEmail: realUsers.filter((u) => verifiedEmail.has(u.phone)).length,
        series: signupSeries,
      },
      funnel: {
        signedUp: realUsers.length,
        answered: [...answeredPhones].filter((p) => {
          const u = byPhone.get(p);
          return u && !isSeed(u);
        }).length,
        paid: [...payersPhones].filter((p) => {
          const u = byPhone.get(p);
          return u && !isSeed(u);
        }).length,
      },
      engagement: {
        answers: snap.answerStats.reduce((s, a) => s + Number(a.n || 0), 0),
        mocks: Number(snap.mockCount) || 0,
      },
      students,
      transactions,
      pinOrders: (snap.pinOrders || []).slice(0, 100),
      health: {
        storage: config.storageDriver,
        questions: questions.getStats().total,
        paymentsConfigured: gateway.configured(),
        mockMode: String(config.flutterwave.mode),
      },
    });
  })
);

/** POST /admin/students/:phone/ban  { banned: true|false } */
router.post(
  '/admin/students/:phone/ban',
  requireAdmin,
  wrap(async (req, res) => {
    const store = await getStore();
    const phone = String(req.params.phone || '');
    const user = await store.getUser(phone);
    if (!user) return res.status(404).json({ ok: false, error: 'no such student' });

    const banned = Boolean((req.body || {}).banned);
    user.is_banned = banned;
    await store.saveUser(user);
    res.json({ ok: true, phone, banned });
  })
);

/**
 * POST /admin/verify-payments → re-check the recent unsettled payments with
 * Flutterwave and settle whatever actually paid, through the exact same path
 * the webhook would have used. This is the button the owner presses when the
 * money card looks behind — no more waiting for a webhook that never arrived.
 */
router.post(
  '/admin/verify-payments',
  requireAdmin,
  wrap(async (req, res) => {
    const { getStore } = require('../store');
    const { verifyPayment } = require('./payments');
    const store = await getStore();
    const rows = await store.listUnsettledPayments(Number((req.body || {}).limit) || 30);
    let settled = 0;
    const details = [];
    for (const row of rows) {
      try {
        await verifyPayment({ txRef: row.reference });
        settled += 1;
        details.push({ reference: row.reference, result: 'settled' });
      } catch (err) {
        details.push({ reference: row.reference, result: err.message });
      }
    }
    res.json({ ok: true, checked: rows.length, settled, details });
  })
);

module.exports = { router, requireAdmin };
