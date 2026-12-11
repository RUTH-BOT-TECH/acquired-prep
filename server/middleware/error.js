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
  res.status(status).json({
    ok: false,
    error: status >= 500 ? 'something went wrong on our side' : err.message,
    ...(err.details ? { details: err.details } : {}),
  });
}

/** async route wrapper so we never need try/catch in every handler */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { notFound, errorHandler, wrap, ApiError };
