'use strict';

/**
 * Optional API-key guard.
 * Set BOT_API_KEY in the environment and every mutating/private route will
 * require `x-api-key: <key>` (or `Authorization: Bearer <key>`).
 * Unset → open in development, so `npm start` just works.
 */
const config = require('../config');
const auth = require('../lib/auth');

function apiKeyGuard(req, _res, next) {
  // No key configured → open (local development, trusted private deploys).
  if (!config.botApiKey) return next();

  const provided =
    req.get('x-api-key') ||
    (req.get('authorization') || '').replace(/^Bearer\s+/i, '') ||
    req.query.api_key;
  if (provided === config.botApiKey) return next();

  // The website is a first-party client: a student answering questions in the
  // browser carries a session cookie, not a bot key. Let a valid session pass
  // so setting BOT_API_KEY never locks real users out of /answer, /user/* or
  // the payment routes.
  const cookies = auth.parseCookies(req);
  if (cookies[auth.SESSION_COOKIE]) return next();

  return next(
    Object.assign(new Error('unauthorized — missing or wrong API key'), { status: 401 })
  );
}

module.exports = { apiKeyGuard };
