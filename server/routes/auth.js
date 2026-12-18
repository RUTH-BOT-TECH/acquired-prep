'use strict';

/**
 * Website auth — signup / login / logout / me.
 * Credentials are stored separately from the public `users` record so the
 * WhatsApp bot never touches password material.
 */
const crypto = require('node:crypto');
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const scoring = require('../lib/scoring');
const auth = require('../lib/auth');
const questions = require('../lib/questions');
const { normalisePhone, cleanName, normaliseSubjects } = require('../lib/utils');
const config = require('../config');
const mailer = require('../lib/mailer');

const router = express.Router();

const PASSWORD_MIN = 6;

/**
 * A passport photograph arrives already cropped and shrunk by the browser
 * (240px square, JPEG), so all the server has to refuse is anything that is
 * not an image data URL or has grown past a sane size. `null` removes it.
 */
function normaliseAvatar(value) {
  if (value === null || value === '') return null;
  const raw = String(value);
  if (!/^data:image\/(png|jpeg|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    throw new ApiError(400, 'the photograph must be an image');
  }
  // 240px JPEG is ~16 KB of base64; 48 KB leaves room without storing a dump.
  if (raw.length > 48 * 1024) throw new ApiError(400, 'that photograph is too large — try a smaller picture');
  return raw;
}

function publicUser(user, today = scoring.lagosDate(), email = null) {
  return {
    phone: user.phone,
    email: email || null,
    name: user.name,
    avatar: user.avatar || null,
    score: Number(user.score || 0),
    streak: scoring.isStreakAlive(user, today) ? Number(user.streak || 0) : 0,
    subjects: user.subjects || [],
    premium: scoring.isPremium(user, today),
    premiumUntil: user.premium_until || null,
    createdAt: user.created_at,
  };
}

/** Resolve the logged-in student from the session cookie (or Bearer token). */
async function resolveUser(req) {
  const cookies = auth.parseCookies(req);
  const token = cookies[auth.SESSION_COOKIE] || (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const store = await getStore();
  const session = await store.getSession(token);
  if (!session) return null;
  const user = await store.getUser(session.phone);
  return user ? { user, token } : null;
}

/** Middleware: 401 unless a valid session exists. */
async function requireAuth(req, _res, next) {
  try {
    const found = await resolveUser(req);
    if (!found) throw new ApiError(401, 'not signed in');
    req.user = found.user;
    req.token = found.token;
    next();
  } catch (err) {
    next(err);
  }
}

/** POST /auth/signup  { name, phone, email?, password, subjects? } */
router.post(
  '/auth/signup',
  wrap(async (req, res) => {
    const body = req.body || {};
    const name = cleanName(body.name);
    const password = String(body.password || '');
    const email = body.email ? String(body.email).trim() : null;

    // optional public handle; candidates may sign in with it instead of a phone
    const username = body.username
      ? String(body.username).trim().toLowerCase().replace(/[^a-z0-9_.]/g, '')
      : null;

    if (!name) throw new ApiError(400, 'please enter your name');
    if (password.length < PASSWORD_MIN) {
      throw new ApiError(400, `password must be at least ${PASSWORD_MIN} characters`);
    }
    if (email && !auth.isEmail(email)) throw new ApiError(400, 'that email does not look right');
    if (username && (username.length < 3 || username.length > 20)) {
      throw new ApiError(400, 'username must be 3 to 20 characters');
    }

    let phone;
    try {
      phone = normalisePhone(body.phone);
    } catch {
      throw new ApiError(400, 'enter a valid Nigerian phone number, e.g. 08031234567');
    }

    const store = await getStore();
    if (await store.getCredential(phone)) {
      throw new ApiError(409, 'an account with this phone already exists — sign in instead');
    }
    if (email && (await store.emailTaken(email))) {
      throw new ApiError(409, 'that email is already registered');
    }
    if (username && (await store.usernameTaken(username))) {
      throw new ApiError(409, 'that username is taken — try another');
    }

    const subjects = normaliseSubjects(body.subjects).length
      ? normaliseSubjects(body.subjects)
      : ['English'];

    /* Agent referral code — optional, exactly as the student typed it (or as
     * the ref link auto-filled it). It sticks to the account: every Premium
     * this student ever buys credits that agent's commission. Pending agents
     * count — a teacher shares their link the day they apply, and those
     * students must keep paying out once approval lands (backfillCommission).
     * Rejected/suspended codes, and a student referring themselves, are
     * ignored quietly — signup must never fail over it. */
    const refCode = String(body.ref || body.agentCode || '').trim().toUpperCase();
    let agentRef = null;
    if (refCode) {
      try {
        const agentsLib = require('../lib/agents');
        const agent = await agentsLib.findAgentByCode(refCode);
        if (agent && ['approved', 'pending'].includes(agent.status) && !agentsLib.isSelfReferral(agent.phone, phone)) {
          agentRef = agent.code;
        }
      } catch (err) {
        console.warn('[signup] agent ref not applied:', err.message);
      }
    }

    let user = await store.getUser(phone);
    if (!user) {
      user = {
        phone, name, score: 0, streak: 0, longest_streak: 0,
        last_answer_date: null, subjects: [...new Set(['English', ...subjects])],
        premium_until: null, is_banned: false, session: {}, agent_ref: agentRef,
        created_at: new Date().toISOString(),
      };
    } else {
      user.name = user.name || name;
      user.subjects = [...new Set([...(user.subjects || []), ...subjects])];
      if (agentRef && !user.agent_ref) user.agent_ref = agentRef;
    }
    user = await store.saveUser(user);

    await store.saveCredential({
      phone,
      email,
      username,
      password: auth.hashPassword(password),
    });

    const token = auth.newToken();
    await store.createSession(token, phone, auth.sessionExpiry());
    auth.setSessionCookie(res, token, { req });

    // Fire and forget: a failed WhatsApp/SMS must never cost someone their
    // account. Most numbers will not be on WhatsApp and that is fine.
    require('../lib/notify')
      .welcome(phone, name)
      .catch((err) => console.warn('[auth] welcome notification skipped:', err.message));

    res.status(201).json({
      ok: true,
      message: `Welcome to ACQUIRED PREP, ${name}! 🎓`,
      token,
      user: publicUser(user, scoring.lagosDate(), email),
      exam: scoring.examCountdown(),
    });
  })
);

/** POST /auth/login { login: phone|email, password } */
router.post(
  '/auth/login',
  wrap(async (req, res) => {
    const body = req.body || {};
    const rawLogin = String(body.login || body.identifier || body.phone || body.email || '').trim();
    const password = String(body.password || '');
    if (!rawLogin || !password) {
      throw new ApiError(400, 'enter your username, phone or email and password');
    }

    const store = await getStore();

    // allow "0803…" and "+234…" to match the stored normalised phone
    let login = rawLogin;
    try { login = normalisePhone(rawLogin); } catch { /* keep email as-is */ }

    const cred = await store.getCredentialByLogin(login);
    if (!cred || !auth.verifyPassword(password, cred.password)) {
      throw new ApiError(401, 'wrong username/phone/email or password');
    }

    const user = await store.getUser(cred.phone);
    if (!user) throw new ApiError(404, 'account not found');
    if (user.is_banned) throw new ApiError(403, 'this account has been suspended');

    const token = auth.newToken();
    await store.createSession(token, cred.phone, auth.sessionExpiry());
    auth.setSessionCookie(res, token, { req });

    res.json({
      ok: true,
      message: `Welcome back, ${user.name || 'student'}! 👋`,
      token,
      user: publicUser(user, scoring.lagosDate(), cred.email),
      exam: scoring.examCountdown(),
    });
  })
);

/** POST /auth/logout */
router.post(
  '/auth/logout',
  wrap(async (req, res) => {
    const found = await resolveUser(req);
    if (found) await (await getStore()).deleteSession(found.token);
    auth.setSessionCookie(res, '', { clear: true, req });
    res.json({ ok: true, message: 'Signed out' });
  })
);

/** GET /auth/me — who am I? */
router.get(
  '/auth/me',
  wrap(async (req, res) => {
    const found = await resolveUser(req);
    if (!found) return res.status(401).json({ ok: false, error: 'not signed in' });
    const today = scoring.lagosDate();
    const store = await getStore();
    const stats = await store.statsFor(found.user.phone);
    const { rank, totalPlayers } = await store.rankOf(found.user.phone);
    const cred = await store.getCredential(found.user.phone);
    res.json({
      ok: true,
      // Hand the proven token back so a browser that lost its local copy
      // (storage eviction, private mode, a second origin) can re-seed it
      // and stop force-logging-out a session the server still trusts.
      token: found.token,
      user: publicUser(found.user, today, cred?.email),
      progress: stats,
      rank: { position: rank, totalPlayers },
      exam: scoring.examCountdown(today),
      subjectsAvailable: questions.getAllSubjects(),
    });
  })
);

/** POST /auth/password { current, next } — change password while signed in */
router.post(
  '/auth/password',
  requireAuth,
  wrap(async (req, res) => {
    const body = req.body || {};
    const current = String(body.current || body.currentPassword || '');
    const next = String(body.next || body.newPassword || body.password || '');
    if (next.length < PASSWORD_MIN) throw new ApiError(400, `new password must be at least ${PASSWORD_MIN} characters`);

    const store = await getStore();
    const cred = await store.getCredential(req.user.phone);
    if (!cred || !auth.verifyPassword(current, cred.password)) {
      throw new ApiError(401, 'current password is wrong');
    }
    await store.saveCredential({ phone: cr(cred), email: cred.email, password: auth.hashPassword(next) });
    res.json({ ok: true, message: 'Password updated' });

    function cr(c) { return c.phone; }
  })
);

/** POST /auth/profile { name?, email?, avatar? } — update name, email, photo.
 *
 * Every field is optional so one control can be saved without resending the
 * rest: the passport photograph is uploaded on its own from Settings, and the
 * old contract that made `name` mandatory meant that call had to pretend to
 * rename the student to change a picture.
 */
router.post(
  '/auth/profile',
  requireAuth,
  wrap(async (req, res) => {
    const body = req.body || {};
    const hasAvatar = Object.prototype.hasOwnProperty.call(body, 'avatar');
    const avatar = hasAvatar ? normaliseAvatar(body.avatar) : undefined;

    const typedName = typeof body.name === 'string' ? body.name.trim() : '';
    const name = typedName ? cleanName(body.name) : (req.user.name || '');
    if (!name && !typedName) throw new ApiError(400, 'name is required');

    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    if (email && !auth.isEmail(email)) throw new ApiError(400, 'that email does not look valid');

    const store = await getStore();
    const phone = req.user.phone;

    // Keep the original timestamp. saveUser passes created_at straight to a
    // COALESCE and to the JSON store, and a value that is re-derived from an
    // already-formatted string can come back as "Invalid Date" — which then
    // reads as a bad account age. The stored value is correct; do not touch it.
    const next = { ...req.user, name };
    if (hasAvatar) next.avatar = avatar;
    const updated = await store.saveUser(next);

    const cred = await store.getCredential(phone);
    if (cred) {
      if (email && email !== cred.email) {
        if (await store.emailTaken(email)) throw new ApiError(409, 'that email is already in use');
      }
      await store.saveCredential({
        phone,
        email: email || cred.email,
        password: cred.password,
      });
    }

    const today = scoring.lagosDate();
    res.json({
      ok: true,
      message: 'Profile updated',
      user: publicUser(updated || req.user, today, email || cred?.email),
    });
  })
);

/** POST /auth/subjects { subjects: [] } — update exam combination */
router.post(
  '/auth/subjects',
  requireAuth,
  wrap(async (req, res) => {
    const list = normaliseSubjects((req.body || {}).subjects);
    if (!Array.isArray(list) || list.length < 2) {
      throw new ApiError(400, 'pick English plus at least one other subject');
    }
    const store = await getStore();
    const updated = await store.saveUser({ ...req.user, subjects: list });
    res.json({
      ok: true,
      message: 'Subjects updated',
      user: publicUser(updated || { ...req.user, subjects: list }),
    });
  })
);

/** DELETE /auth/account — permanently remove a student */
router.delete(
  '/auth/account',
  requireAuth,
  wrap(async (req, res) => {
    const store = await getStore();
    const phone = req.user.phone;
    if (typeof store.deleteUser === 'function') await store.deleteUser(phone);
    else {
      await store.deleteSession(req.token);
      await store.saveUser({ ...req.user, name: 'Deleted Student', score: 0, streak: 0 });
    }
    auth.setSessionCookie(res, '', { clear: true, req });
    res.json({ ok: true, message: 'Account deleted' });
  })
);

/* ======================================================= password reset */

/**
 * POST /auth/forgot-password   { email }
 *
 * Always answers the same thing, whether or not the address exists. Saying
 * "no account with that email" would turn this endpoint into a way to test
 * which of your students' addresses are registered.
 *
 * The token is stored hashed, expires in RESET_TOKEN_MINUTES, and is consumed
 * on first use — see takeResetToken(), which marks it used inside the same
 * statement that reads it so two taps on the same link cannot both succeed.
 */
router.post(
  '/auth/forgot-password',
  wrap(async (req, res) => {
    const email = String((req.body || {}).email || '').trim().toLowerCase();
    const reply = {
      ok: true,
      message: 'If that address is on an account, a reset link is on its way.',
    };

    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.json(reply);

    const store = await getStore();
    let cred = null;
    try {
      cred = await store.getCredentialByLogin(email);
    } catch {
      cred = null;
    }
    // no account, or an account with no email on it — same answer either way
    if (!cred || !cred.email || String(cred.email).toLowerCase() !== email) return res.json(reply);

    // Rate limit by address: three per hour is plenty for a human and useless
    // for someone trying to flood an inbox.
    try {
      const recent = await store.countRecentResetTokens(cred.phone, 60);
      if (recent >= 3) return res.json(reply);
    } catch {
      /* counting is a nicety; a missing method must not block a real reset */
    }

    const raw = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
    const expiresAt = new Date(Date.now() + config.resetTokenMinutes * 60_000).toISOString();

    await store.saveResetToken({ tokenHash, phone: cred.phone, expiresAt });
    try {
      await store.purgeResetTokens(cred.phone);
    } catch {
      /* housekeeping only */
    }

    let user = null;
    try {
      user = await store.getUser(cred.phone);
    } catch {
      user = null;
    }
    const link = `${config.publicBaseUrl}/#/reset-password?token=${raw}`;
    const { subject, html, text } = mailer.passwordReset({
      name: user && user.name,
      link,
      minutes: config.resetTokenMinutes,
    });

    // Awaited on purpose. On Vercel the function is frozen the moment the
    // response is sent, so a floating fetch never leaves the building — the
    // link was saved but no email ever arrived. mailer.send never throws and
    // times out at 10s, so awaiting costs at most that much in the worst
    // case and nothing in the normal one.
    await mailer.send({ to: cred.email, subject, html, text });

    return res.json(reply);
  })
);

/**
 * POST /auth/reset-password   { token, password }
 *
 * The token is the only proof of identity here — the student may have no
 * session, having long since been logged out. That is why it is 32 random
 * bytes, stored hashed, single-use and short-lived.
 */
router.post(
  '/auth/reset-password',
  wrap(async (req, res) => {
    const body = req.body || {};
    const token = String(body.token || '').trim();
    const password = String(body.password || '');

    if (!token) throw new ApiError(400, 'this reset link is incomplete');
    if (password.length < 6) throw new ApiError(400, 'choose a password of at least 6 characters');

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const store = await getStore();
    const row = await store.takeResetToken(tokenHash);

    if (!row) {
      throw new ApiError(
        400,
        'this reset link has expired or has already been used — request a new one'
      );
    }

    const prev = await store.getCredential(row.phone);
    if (!prev) throw new ApiError(400, 'that account no longer exists');

    await store.saveCredential({
      phone: row.phone,
      email: prev.email,
      username: prev.username,
      password: auth.hashPassword(password),
    });

    // A reset means the old password may be in someone else's hands. Kill every
    // live session so the person resetting is the only one left holding keys.
    try {
      await store.deleteSessionsForPhone(row.phone);
    } catch {
      /* older stores may not have it; the password has still changed */
    }

    res.json({ ok: true, phone: row.phone, message: 'Password changed. You can sign in now.' });
  })
);

module.exports = { router, requireAuth, resolveUser, publicUser };
