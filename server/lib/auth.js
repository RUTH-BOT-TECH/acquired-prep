'use strict';

/**
 * Web authentication for the ACQUIRED PREP site.
 *   • phone (or email) + password signup/login
 *   • scrypt password hashing (node:crypto — no dependency)
 *   • opaque session tokens in SQLite/JSON, sent as an httpOnly cookie
 *
 * The WhatsApp bot uses x-api-key; students on the site use sessions.
 * Both resolve to the same `users` row.
 */
const crypto = require('node:crypto');
const config = require('../config');

const SESSION_COOKIE = 'ace_session';
const SESSION_TTL_DAYS = 30;

/* ----------------------------- passwords ---------------------------- */

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  const [algo, salt, hash] = String(stored).split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------------------------ tokens ------------------------------ */

const newToken = () => crypto.randomBytes(32).toString('base64url');

function sessionExpiry() {
  const d = new Date();
  d.setDate(d.getDate() + SESSION_TTL_DAYS);
  return d.toISOString();
}

/* ------------------------------ guards ------------------------------ */

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setSessionCookie(res, token, { clear = false } = {}) {
  const maxAge = clear ? 0 : SESSION_TTL_DAYS * 24 * 60 * 60;
  const secure = config.isProduction ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${clear ? '' : token}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${secure}`
  );
}

const isEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v || ''));
const isPhoneish = (v) => /^[+]?[\d\s()-]{7,20}$/.test(String(v || ''));

module.exports = {
  hashPassword,
  verifyPassword,
  newToken,
  sessionExpiry,
  parseCookies,
  setSessionCookie,
  SESSION_COOKIE,
  SESSION_TTL_DAYS,
  isEmail,
  isPhoneish,
};
