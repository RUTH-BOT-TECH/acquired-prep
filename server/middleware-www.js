'use strict';

/**
 * One hostname for the whole site.
 *
 * `www.acquiredprep.com.ng` and `acquiredprep.com.ng` are different origins to
 * a browser, to Google's OAuth client, and to a cookie jar. Serving both means
 * maintaining every one of those twice, and any mismatch shows up as a login
 * that vanishes or a Google button that refuses. Vercel does not redirect
 * between them on its own.
 *
 * So: pick `acquiredprep.com.ng` as the canonical host and send everything
 * else there with a 308, which preserves the method and body — a form post or
 * a fetch must not be turned into a GET by a redirect.
 *
 * Webhooks are exempt. Flutterwave signs a payload against the exact URL it
 * was configured with; rewriting the host could invalidate that signature, and
 * a silently dropped webhook is a student who paid and is still locked out.
 */
module.exports = function wwwRedirect(req, res, next) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (!host) return next();

  // Only touch our own bare-vs-www pair. Preview deployments, the vercel.app
  // host and localhost keep whatever they were given.
  if (!host.endsWith('acquiredprep.com.ng')) return next();
  if (host === 'acquiredprep.com.ng') return next();

  if (/^\/(payment\/(webhook|callback)|webhook)\b/i.test(req.path)) return next();

  const url = `https://acquiredprep.com.ng${req.originalUrl || req.url}`;
  res.status(308).set('Location', url).end();
};
