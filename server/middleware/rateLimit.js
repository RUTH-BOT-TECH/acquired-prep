'use strict';

/**
 * Tiny in-memory fixed-window rate limiter (no dependency).
 * Good enough for a single-instance deployment; on Vercel each warm lambda
 * keeps its own window, which is fine for abuse protection at this scale.
 */
const config = require('../config');

function rateLimit({ windowMs = config.rateLimitWindowMs, max = config.rateLimitMax } = {}) {
  const hits = new Map();

  return function limiter(req, res, next) {
    const key = req.get('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.reset) {
      hits.set(key, { count: 1, reset: now + windowMs });
      if (hits.size > 10_000) {
        for (const [k, v] of hits) if (now > v.reset) hits.delete(k);
      }
      return next();
    }

    entry.count++;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      return next(Object.assign(new Error('too many requests — slow down'), { status: 429 }));
    }
    return next();
  };
}

module.exports = { rateLimit };
