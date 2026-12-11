'use strict';

/**
 * Website auth — signup / login / logout / me.
 * Credentials are stored separately from the public `users` record so the
 * WhatsApp bot never touches password material.
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const scoring = require('../lib/scoring');
const auth = require('../lib/auth');
const questions = require('../lib/questions');
const { normalisePhone, cleanName, normaliseSubjects } = require('../lib/utils');

const router = express.Router();

const PASSWORD_MIN = 6;

function publicUser(user, today = scoring.lagosDate(), email = null) {
  return {
    phone: user.phone,
    email: email || null,
    name: user.name,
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

    let user = await store.getUser(phone);
    if (!user) {
      user = {
        phone, name, score: 0, streak: 0, longest_streak: 0,
        last_answer_date: null, subjects: [...new Set(['English', ...subjects])],
        premium_until: null, is_banned: false, session: {},
        created_at: new Date().toISOString(),
      };
    } else {
      user.name = user.name || name;
      user.subjects = [...new Set([...(user.subjects || []), ...subjects])];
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
    auth.setSessionCookie(res, token);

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
    auth.setSessionCookie(res, token);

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
    auth.setSessionCookie(res, '', { clear: true });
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
    const next = String(body.next || body.newPassword || '');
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

/** POST /auth/profile { name, email? } — update name + email */
router.post(
  '/auth/profile',
  requireAuth,
  wrap(async (req, res) => {
    const body = req.body || {};
    const name = cleanName(body.name);
    if (!name) throw new ApiError(400, 'name is required');
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    if (email && !auth.isEmail(email)) throw new ApiError(400, 'that email does not look valid');

    const store = await getStore();
    const phone = req.user.phone;

    const updated = await store.saveUser({ ...req.user, name });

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
    auth.setSessionCookie(res, '', { clear: true });
    res.json({ ok: true, message: 'Account deleted' });
  })
);

module.exports = { router, requireAuth, resolveUser, publicUser };
