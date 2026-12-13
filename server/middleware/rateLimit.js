'use strict';

/**
 * Tiny in-memory fixed-window rate limiter (no dependency).
 * Good enough for a single-instance deployment; on Vercel each warm lambda
 * keeps its own window, which is fine for abuse protection at this scale.
 *
 * WHY THERE ARE TWO BUCKETS
 *
 * A classroom is one IP address. Thirty students on the school WiFi share a
 * single x-forwarded-for value, so a per-IP limit counts the whole room as one
 * visitor. At 120 requests a minute the old limiter would have kicked out a
 * class of 30 within seconds of them starting to practise — every page load is
 * roughly ten requests and every answer two more.
 *
 * So the limiter now prefers the *account* when one is identifiable, and only
 * falls back to the IP for anonymous traffic. Signed-in students are metered
 * individually and never punish a classmate; anonymous bursts are still capped
 * per address, because that is the case an attacker occupies.
 */
const config = require('../config');

/** Who is making this request, as far as the limiter can tell. */
function identity(req) {
  // 1. a bearer token — the normal case for a signed-in student
  const auth = req.get('authorization') || '';
  const bearer = auth.replace(/^Bearer\s+/i, '').trim();
  if (bearer) return `t:${bearer.slice(-32)}`;

  // 2. a session cookie
  const cookie = req.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)([A-Za-z0-9_-]+)=([^;]+)/);
  if (m && /session|token|auth/i.test(m[1])) return `c:${m[2].slice(-32)}`;

  // 3. otherwise, the address
  return `ip:${req.get('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || 'unknown'}`;
}

function rateLimit({ windowMs = config.rateLimitWindowMs, max = config.rateLimitMax, anonMax = config.rateLimitMaxAnon } = {}) {
  const hits = new Map();

  return function limiter(req, res, next) {
    const key = identity(req);
    const signedIn = key.startsWith('t:') || key.startsWith('c:');
    // An identified student gets the account budget; an anonymous caller gets
    // the (higher) shared-IP budget, which has to absorb a whole classroom.
    const limit = signedIn ? max : anonMax;

    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.reset) {
      hits.set(key, { count: 1, reset: now + windowMs });
      if (hits.size > 20_000) {
        for (const [k, v] of hits) if (now > v.reset) hits.delete(k);
      }
      return next();
    }

    entry.count++;
    if (entry.count > limit) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return next(Object.assign(new Error('too many requests — slow down'), { status: 429 }));
    }
    return next();
  };
}

module.exports = { rateLimit };
