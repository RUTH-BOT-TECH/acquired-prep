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

/**
 * The registrable domain of the site we actually serve, so one session works
 * on both `acquiredprep.com.ng` and `www.acquiredprep.com.ng`.
 *
 * Without a Domain attribute a cookie is *host-only*: signing in at the bare
 * domain leaves you signed out on `www`, and vice versa. Students reach this
 * site both ways — some type it, some follow a link — so that is a login that
 * appears to vanish. Naming the domain makes the cookie shared.
 *
 * Only safe where both hostnames are genuinely the same deployment and the
 * API is under that domain. A vercel.app host is a public suffix — a Domain of
 * `.vercel.app` would be rejected by the browser and would be a security
 * problem anyway. So anything that is not our own domain stays host-only.
 */
function sessionCookieDomain(req) {
  // The parent domain we'd LIKE to share (bare + www), taken from publicBaseUrl.
  let parent = '';
  try {
    parent = registrableDomain(new URL(config.publicBaseUrl).hostname);
  } catch {
    parent = '';
  }
  if (!parent) return '';

  // Only claim the shared domain when the request actually arrived on that
  // domain (bare or www). Any other host — the vercel.app URL, a preview
  // deployment, localhost, a proxied sandbox — must get a HOST-ONLY cookie:
  // a Domain attribute that does not match the response host makes the
  // browser drop the cookie silently, and the session then dies on the very
  // next refresh ("it logs me out every time I reload"). Deriving the
  // decision from the request host, not from configuration, keeps one login
  // working wherever the student actually is.
  const host = String((req && (req.headers['x-forwarded-host'] || req.headers.host)) || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!host) return '';
  if (host === parent || host.endsWith(`.${parent}`)) return `; Domain=${parent}`;
  return '';
}

function registrableDomain(host) {
  if (!host) return '';
  if (host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return '';
  if (host.endsWith('.vercel.app')) return '';
  // A cookie Domain must be the registrable domain, never a public suffix.
  // `.com.ng`, `.co.ke` and friends are suffixes, not domains — a browser
  // rejects them outright. The suffix list below covers the ccTLD
  // second-level registrations this site could plausibly live under; anything
  // not listed falls back to the last two labels, which a browser will reject
  // on its own if it is wrong. Rejecting our own guess is fine; shipping a
  // silently broken login is not.
  const MULTI_LABEL_SUFFIXES = new Set([
    'com.ng', 'org.ng', 'net.ng', 'edu.ng', 'gov.ng', 'sch.ng', 'mil.ng', 'i.ng',
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'ltd.uk', 'plc.uk',
    'co.ke', 'or.ke', 'ne.ke', 'go.ke', 'ac.ke',
    'com.gh', 'org.gh', 'edu.gh', 'gov.gh',
    'co.za', 'org.za', 'web.za',
    'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
    'co.in', 'org.in', 'net.in', 'ac.in', 'gov.in',
    'com.br', 'com.mx', 'com.tr', 'com.pk', 'com.eg', 'com.sa',
    'co.jp', 'or.jp', 'ne.jp', 'ac.jp', 'go.jp',
    'com.cn', 'net.cn', 'org.cn', 'gov.cn',
    'com.sg', 'com.my', 'com.ph', 'com.hk', 'com.tw',
  ]);

  const labels = host.split('.');
  if (labels.length < 2) return '';
  let take = 2;
  if (labels.length >= 3 && MULTI_LABEL_SUFFIXES.has(labels.slice(-2).join('.'))) take = 3;
  const parent = labels.slice(-take).join('.');
  // A two-label parent is only a domain if it is not itself a known suffix.
  if (take === 2 && MULTI_LABEL_SUFFIXES.has(parent)) return '';
  // Never emit a bare TLD.
  if (!parent.includes('.')) return '';
  return parent;
}

function setSessionCookie(res, token, { clear = false, req = null } = {}) {
  const maxAge = clear ? 0 : SESSION_TTL_DAYS * 24 * 60 * 60;
  const secure = config.isProduction ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${clear ? '' : token}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${secure}${sessionCookieDomain(req)}`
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
