'use strict';

const { ApiError } = require('../lib/utils');

function notFound(req, res) {
  res.status(404).json({
    ok: false,
    error: `no route for ${req.method} ${req.path}`,
    hint: 'check GET / or GET /health for the endpoint list',
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[error]', req.method, req.path, err);
  // 5xx messages are hidden by default so internals never leak. Errors we
  // wrote on purpose for the customer (e.g. "wallet needs topping up") set
  // `expose = true` and are safe to show verbatim.
  const safe = status < 500 || err.expose === true;
  res.status(status).json({
    ok: false,
    error: safe ? err.message : 'something went wrong on our side',
    ...(err.details ? { details: err.details } : {}),
  });
}

/** async route wrapper so we never need try/catch in every handler */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { notFound, errorHandler, wrap, ApiError };
