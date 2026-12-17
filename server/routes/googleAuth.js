'use strict';

/**
 * Sign in with Google.
 *
 * WHY THIS IS SHAPED THE WAY IT IS
 *
 * Google proves who someone is, but it does not give us a phone number. Every
 * other part of this app — PIN delivery, WhatsApp, the leaderboard, the bot —
 * keys on phone. So Google sign-in cannot replace signup; it can only prove an
 * identity and hand off to "add your phone once".
 *
 * Two endpoints:
 *   POST /auth/google          { credential }  → sign in, or ask for a phone
 *   POST /auth/google/phone    { linkToken, phone, name? } → finish signup
 *
 * The `credential` is the ID token Google hands the browser. We verify its
 * signature against Google's published keys — never trust the client's word for
 * who someone is.
 */
const crypto = require('node:crypto');
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const scoring = require('../lib/scoring');
const auth = require('../lib/auth');
const config = require('../config');
const { normalisePhone, cleanName, normaliseSubjects } = require('../lib/utils');

const router = express.Router();

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const VALID_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/** Google's signing keys, cached for an hour. */
let certCache = { keys: null, fetchedAt: 0 };

async function googleKeys() {
  const fresh = Date.now() - certCache.fetchedAt < 60 * 60 * 1000;
  if (certCache.keys && fresh) return certCache.keys;

  const res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new ApiError(502, 'could not reach Google to verify sign-in');
  const json = await res.json();
  certCache = { keys: json.keys || [], fetchedAt: Date.now() };
  return certCache.keys;
}

const b64url = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/**
 * Verify a Google ID token and return its claims.
 * Throws unless the signature, issuer, audience and expiry all check out.
 */
async function verifyGoogleIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new ApiError(400, 'malformed Google sign-in token');

  const [rawHeader, rawPayload, rawSig] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(b64url(rawHeader).toString('utf8'));
    payload = JSON.parse(b64url(rawPayload).toString('utf8'));
  } catch {
    throw new ApiError(400, 'malformed Google sign-in token');
  }

  if (header.alg !== 'RS256') throw new ApiError(401, 'unexpected Google token algorithm');

  const keys = await googleKeys();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    // key rotated since we cached — refetch once
    certCache.fetchedAt = 0;
    const retry = await googleKeys();
    const again = retry.find((k) => k.kid === header.kid);
    if (!again) throw new ApiError(401, 'Google signing key not found');
    return finishVerify(again, rawHeader, rawPayload, rawSig, payload);
  }
  return finishVerify(jwk, rawHeader, rawPayload, rawSig, payload);
}

function finishVerify(jwk, rawHeader, rawPayload, rawSig, payload) {
  const { createPublicKey } = crypto;
  const key = createPublicKey({ key: jwk, format: 'jwk' });
  const ok = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${rawHeader}.${rawPayload}`),
    key,
    b64url(rawSig)
  );
  if (!ok) throw new ApiError(401, 'Google sign-in could not be verified');

  if (!VALID_ISSUERS.includes(payload.iss)) {
    throw new ApiError(401, 'Google sign-in came from an unexpected issuer');
  }
  if (payload.aud !== config.googleClientId) {
    throw new ApiError(401, 'Google sign-in was issued for a different app');
  }
  if (!payload.exp || payload.exp * 1000 < Date.now()) {
    throw new ApiError(401, 'Google sign-in has expired — try again');
  }
  if (!payload.sub) throw new ApiError(401, 'Google sign-in had no account id');

  return {
    sub: payload.sub,
    email: String(payload.email || '').toLowerCase() || null,
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || null,
    picture: payload.picture || null,
  };
}

/**
 * A short-lived signed token that carries a verified Google identity from
 * step 1 to step 2. Signed with the Google client secret so it cannot be forged
 * client-side, and it expires in 15 minutes.
 */
function makeLinkToken(claims) {
  const body = Buffer.from(
    JSON.stringify({ ...claims, exp: Date.now() + 15 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', config.googleClientSecret)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function readLinkToken(token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) throw new ApiError(400, 'sign-in session is invalid');
  const expect = crypto
    .createHmac('sha256', config.googleClientSecret)
    .update(body)
    .digest('base64url');
  if (
    sig.length !== expect.length ||
    !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))
  ) {
    throw new ApiError(401, 'sign-in session could not be verified');
  }
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  if (!claims.exp || claims.exp < Date.now()) {
    throw new ApiError(401, 'sign-in session expired — please try again');
  }
  return claims;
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

const isConfigured = () => Boolean(config.googleClientId && config.googleClientSecret);

/**
 * GET /auth/google/status — should the button be enabled, and for which app?
 *
 * The client id is public (every page that shows a Google button ships it in
 * its HTML/JS). Returning it here means the button keeps working even when the
 * client bundle was built without VITE_GOOGLE_CLIENT_ID baked in — the page
 * asks the server instead of trusting the build environment.
 */
/**
 * GET /auth/google/callback — used ONLY by the owner's one-tap Google Drive
 * backup link (state=drive-backup). It shows the consent code big and clear so
 * it can be copied back; it never creates a session. Normal sign-in uses the
 * POST /auth/google credential flow and never lands here.
 */
router.get(
  '/auth/google/callback',
  wrap(async (req, res) => {
    const code = String(req.query.code || '');
    if (!code) throw new ApiError(400, 'missing code');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html><html><body style="margin:0;padding:40px 20px;background:#0b5cab;color:#fff;font-family:sans-serif;text-align:center">
  <h1 style="font-size:22px">Drive backup connected ✅</h1>
  <p style="opacity:.9">Copy the code below and send it to your assistant:</p>
  <div style="background:#fff;color:#131212;padding:18px;border-radius:12px;font:16px/1.6 ui-monospace,monospace;word-break:break-all;max-width:620px;margin:22px auto">${code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')}</div>
</body></html>`);
  })
);

router.get(
  '/auth/google/status',
  wrap(async (_req, res) => {
    res.json({
      ok: true,
      enabled: isConfigured(),
      clientId: config.googleClientId || null,
    });
  })
);

/**
 * POST /auth/google { credential }
 *
 * Known account  → signs in and returns a session for that phone.
 * Unknown email  → returns { needsPhone: true, linkToken, email, name }.
 */
router.post(
  '/auth/google',
  wrap(async (req, res) => {
    if (!isConfigured()) throw new ApiError(503, 'Google sign-in is not configured yet');

    const claims = await verifyGoogleIdToken((req.body || {}).credential);
    if (!claims.email) throw new ApiError(422, 'Google did not share an email address');

    const store = await getStore();
    const existing = await store.getCredentialByLogin(claims.email);

    if (existing) {
      const user = await store.getUser(existing.phone);
      if (!user) throw new ApiError(404, 'account not found');
      if (user.is_banned) throw new ApiError(403, 'this account has been suspended');

      const token = auth.newToken();
      await store.createSession(token, existing.phone, auth.sessionExpiry());
      auth.setSessionCookie(res, token);

      return res.json({
        ok: true,
        known: true,
        token,
        user: publicUser(user, scoring.lagosDate(), existing.email),
        exam: scoring.examCountdown(),
      });
    }

    // Verified human, no account yet. They still need a phone number.
    res.json({
      ok: true,
      known: false,
      needsPhone: true,
      linkToken: makeLinkToken(claims),
      email: claims.email,
      name: claims.name,
      message: 'One more step — we just need your phone number.',
    });
  })
);

/**
 * POST /auth/google/phone { linkToken, phone, name?, subjects? }
 * Creates the account and signs the student in.
 */
router.post(
  '/auth/google/phone',
  wrap(async (req, res) => {
    if (!isConfigured()) throw new ApiError(503, 'Google sign-in is not configured yet');

    const body = req.body || {};
    const claims = readLinkToken(body.linkToken);
    const phone = normalisePhone(body.phone);
    const name = cleanName(body.name || claims.name || 'Student');
    const subjects = normaliseSubjects(body.subjects);

    const store = await getStore();

    // A phone number belongs to exactly one account. If this one exists, the
    // honest answer is "sign in with your password", not silent merging.
    const taken = await store.getCredential(phone);
    if (taken) {
      throw new ApiError(
        409,
        'that phone number already has an account — sign in with your password instead'
      );
    }

    let user = await store.getUser(phone);
    if (!user) {
      user = {
        phone,
        name,
        score: 0,
        streak: 0,
        longest_streak: 0,
        last_answer_date: null,
        subjects: [...new Set(['English', ...subjects])],
        premium_until: null,
        is_banned: false,
        session: {},
        created_at: new Date().toISOString(),
      };
    } else {
      user.name = user.name || name;
    }
    user = await store.saveUser(user);

    // Google-only accounts get an unguessable password so no one can log in
    // with a blank one. They can always set a real one later.
    await store.saveCredential({
      phone,
      email: claims.email,
      username: null,
      password: auth.hashPassword(crypto.randomBytes(32).toString('hex')),
    });

    const token = auth.newToken();
    await store.createSession(token, phone, auth.sessionExpiry());
    auth.setSessionCookie(res, token);

    res.json({
      ok: true,
      known: true,
      token,
      user: publicUser(user, scoring.lagosDate(), claims.email),
      exam: scoring.examCountdown(),
    });
  })
);

module.exports = { router, verifyGoogleIdToken, makeLinkToken, readLinkToken };
