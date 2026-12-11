'use strict';

/**
 * Vercel entry point.
 *
 * The real application is ../server — an Express app that serves the API, the
 * React build (dist/), the question bank (data/) and the diagram/font assets
 * (public/). It exports the app instance directly, which is exactly what the
 * Vercel Node runtime expects, so this file only re-exports it.
 */
module.exports = require('../server');
