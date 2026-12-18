'use strict';

/**
 * ACQUIRED PREP API — entry point.
 * Works on any Node host and on Vercel (serverless via api/index.js).
 */
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const config = require('./config');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');
const { rateLimit } = require('./middleware/rateLimit');
const { apiKeyGuard } = require('./middleware/auth');
const questions = require('./lib/questions');
const packs = require('./lib/packs');
const { scoreCard } = require('./lib/botEngine');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // CORS — the WhatsApp bot webhook, admin dashboard and CBT web client are
  // all cross-origin, so allow them everywhere.
  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // One hostname for the whole site — everything else 308s to the bare
  // domain. Placed before body parsing: a redirect must cost nothing and must
  // never consume a webhook's payload. See middleware-www.js for the reasons.
  app.use(require('./middleware-www'));

  // Capture the raw body so webhook signatures can be checked if ever needed.
  // (Flutterwave v3 uses a shared secret header, not a body signature.)
  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  // security-ish headers
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });

  // warm the question bank + store on boot (fire-and-forget)
  questions.load();
  const { getStore } = require('./store');
  getStore().catch((err) => console.error('[store] init failed', err.message));

  app.get('/api', (_req, res) => {
    res.set('Cache-Control', 'private, no-store');
    res.json({
      ok: true,
      name: 'ACQUIRED PREP API',
      tagline: 'JAMB UTME 2027 WhatsApp prep bot — 25 subjects, past questions, streaks, leaderboard',
      version: '1.0.0',
      exam: 'JAMB UTME 2027',
      docs: 'https://github.com/your-org/aceutme#readme',
      endpoints: {
        'GET /health': 'service + question bank stats',
        'GET /subjects': 'all 25 UTME subjects with question counts',
        'GET /years?subject=biology': 'years available per subject',
        'GET /question?subject=biology': 'random question (answer hidden)',
        'GET /question?subject=physics&year=2019': 'random question from a year',
        'GET /question?subject=biology&format=text': 'WhatsApp-ready formatting',
        'POST /answer': 'grade an answer → result + explanation + points',
        'GET /daily-question?subject=biology': 'question of the day',
        'GET /daily-questions': 'all four subjects for the daily broadcast',
        'POST /user/register': 'register a WhatsApp number',
        'GET /user/score?phone=234...': 'score, streak, accuracy, rank',
        'GET /user/progress?phone=234...': 'full per-subject progress report',
        'POST /user/score/update': 'adjust score by a delta',
        'POST /user/subjects': 'save the subjects a student picked',
        'GET /leaderboard': 'top 10 students',
        'POST /payment/initiate': 'Flutterwave transfer for ₦2,000 premium',
        'GET /payment/verify?reference=...': 'verify + activate premium',
        'POST /payment/webhook': 'Flutterwave server webhook',
        'GET /webhook/whatsapp': 'Meta webhook verification',
        'POST /webhook/whatsapp': 'incoming WhatsApp messages → bot replies',
      },
    });
  });

  const publicDir = path.resolve(__dirname, '..', 'public');
  const dataDir = path.resolve(__dirname, '..', 'data');

  // Build identity. The cached pages use it to tell "cached old copy" from
  // "this deploy is broken".
  const BUILD_ID = (() => {
    // Prefer the bundle's own identity: it is the thing that actually changes
    // between deploys, and it stays identical on every cold start. File mtimes
    // are useless here — unpacking the bundle resets them, and the source
    // files carry a fixed 2018 timestamp, which is what this used to report.
    if (config.bundleSha) return String(config.bundleSha).slice(0, 12);
    try {
      const html = fs.readFileSync(path.join(publicDir, '..', 'dist', 'index.html'), 'utf8');
      const m = html.match(/assets\/index-([A-Za-z0-9_-]+)\.js/);
      if (m) return m[1];
    } catch { /* fall through to mtime */ }
    try {
      const st = fs.statSync(path.join(publicDir, 'css', 'app.css'));
      return new Date(st.mtimeMs).toISOString().slice(0, 16).replace('T', ' ');
    } catch { return 'unknown'; }
  })();

  app.get('/build', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, build: BUILD_ID, sw: 'acquired-v1' });
  });

  app.get('/health', (_req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const stats = questions.getStats();
    res.json({
      ok: true,
      status: 'healthy',
      uptimeSeconds: Math.round(process.uptime()),
      env: config.env,
      storage: config.storageDriver,
      questions: stats,
      examDate: config.examDate,
      scoreCard: typeof scoreCard === 'function' ? 'ready' : 'missing',
    });
  });

  // ---- website: static pages under /public (same origin as the API) ----
  // Everyone gets the public API. Mutating endpoints get the optional key guard.
  app.use('/answer', apiKeyGuard);
  app.use('/user', apiKeyGuard);
  app.use('/payment/initiate', apiKeyGuard);
  app.use('/payment/verify', apiKeyGuard);

  // ---- question bank & stores warm-up already triggered above ----

  app.use(rateLimit());
  // Identity and scores must never live in a cache. Vercel's default for
  // responses without Cache-Control is `public, max-age=0, must-revalidate`
  // and the /auth/me "not signed in" body is a constant with a constant ETag,
  // keyed by URL alone — so a carrier proxy, a school gateway or the edge
  // cache can hand that 401 back to a student who IS signed in, and every
  // refresh signs them out. `private, no-store` removes the whole class.
  // Static assets are skipped: `send` only sets Cache-Control when the header
  // is absent, so pre-setting it would silently strip their year-long caching.
  const STATIC_PREFIXES = ['/assets/', '/fonts/', '/css/', '/js/', '/img/', '/packs/', '/dev/'];
  const STATIC_FILES = [
    '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png',
    '/apple-touch-icon.png', '/og-image.png', '/favicon.ico',
  ];
  app.use('/',
    (req, res, next) => {
      if (STATIC_PREFIXES.some((p) => req.path.startsWith(p)) || STATIC_FILES.includes(req.path)) {
        return next();
      }
      res.set('Cache-Control', 'private, no-store');
      next();
    },
    routes
  ); // API first (so /leaderboard returns JSON to API clients)

  // ---- website pages (last) ----
  const page = (name) => (_req, res) => {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.set('X-Ace-Build', BUILD_ID);
    res.sendFile(path.join(publicDir, name));
  };

  // ---- the React app (vite build → ../dist) -------------------------
  // Static assets are hashed by Vite, so they can be cached hard.
  const distDir = process.env.DIST_DIR || path.resolve(__dirname, '..', 'dist');
  const hasDist = fs.existsSync(path.join(distDir, 'index.html'));
  if (hasDist) {
    app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }));
    app.use('/fonts', express.static(path.join(publicDir, 'fonts'), { maxAge: '1y', immutable: true }));
    // Root-level files the head and the link crawlers ask for by exact name:
    // the manifest, the icons, and the share card. Enumerated rather than
    // served with a directory middleware, so /index.html and /build and the
    // rest of the app's routes keep going through their own handlers.
    const ROOT_FILES = [
      'manifest.webmanifest',
      'icon.svg',
      'icon-192.png',
      'icon-512.png',
      'apple-touch-icon.png',
      'og-image.png',
    ];
    for (const name of ROOT_FILES) {
      app.get(`/${name}`, (_req, res) => {
        // Icons can be cached for a while; the share card changes when the
        // brand does, so keep it short enough that a rebrand is not stuck in
        // someone's preview for a day.
        res.set('Cache-Control', name === 'og-image.png' ? 'public, max-age=600' : 'public, max-age=3600');
        res.sendFile(path.join(distDir, name));
      });
    }
  }

  app.use('/css', express.static(path.join(publicDir, 'css'), { maxAge: '1h' }));
  app.use('/js', express.static(path.join(publicDir, 'js'), { maxAge: '1h' }));
  app.use('/img', express.static(path.join(publicDir, 'img'), { maxAge: '1d' }));
  app.use('/dev', express.static(path.join(publicDir, 'dev')));

  // Offline question packs.
  // The deployed bundle omits public/packs (3.6 MB that is fully derivable from
  // data/). Serve the pre-built files when they exist — local dev and any older
  // deployment — and rebuild in memory from the question bank when they don't.
  app.use('/packs', express.static(path.join(publicDir, 'packs'), {
    maxAge: '7d',
    fallthrough: true,
  }));
  app.get('/packs/:name', (req, res) => {
    const buf = packs.get(req.params.name, dataDir);
    if (!buf) return res.status(404).json({ error: 'no such pack' });
    res.set('Content-Type', 'application/json; charset=utf-8');
    res.set('Cache-Control', 'public, max-age=604800');
    res.send(buf);
  });

  // PWA: the service worker must be served from the root scope
  app.get('/sw.js', (_req, res) => {
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/javascript');
    // dist first (a fresh build), then public/ (local dev)
    const distSw = path.join(process.env.DIST_DIR || path.resolve(__dirname, '..', 'dist'), 'sw.js');
    res.sendFile(fs.existsSync(distSw) ? distSw : path.join(publicDir, 'sw.js'));
  });
  app.get('/manifest.webmanifest', (_req, res) => {
    res.type('application/manifest+json');
    res.sendFile(path.join(publicDir, 'manifest.webmanifest'));
  });

  // The Acquired Prep WhatsApp channel page + crawler files. Standalone HTML on
  // purpose: the React shell is hash-routed, so this is the one URL search
  // engines can actually read and rank ("Acquired Prep WhatsApp channel").
  app.get(['/whatsapp-channel', '/whatsapp-channel/'], page('whatsapp-channel.html'));
  app.get(['/login', '/login/'], page('login.html'));
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain');
    res.sendFile(path.join(publicDir, 'robots.txt'));
  });
  app.get('/sitemap.xml', (_req, res) => {
    res.type('application/xml');
    res.sendFile(path.join(publicDir, 'sitemap.xml'));
  });
  // Google Search and browsers still fetch /favicon.ico as the fallback —
  // without it the search result shows a globe instead of the brand icon.
  // Our icon is a 192px PNG (a multiple of 48px square, which is what Google
  // asks for), so serve it from that exact path.
  app.get('/favicon.ico', (_req, res) => {
    const distIco = path.join(process.env.DIST_DIR || path.resolve(__dirname, '..', 'dist'), 'icon-192.png');
    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=86400');
    res.sendFile(fs.existsSync(distIco) ? distIco : path.join(publicDir, 'icon-192.png'));
  });

  // Deep links are served by the React shell below. (These used to map to
  // standalone HTML files from the pre-React app; those files are gone, and
  // sending a visitor to a missing file returned 404 for every shared link.)

  // Everything else that is not an API call belongs to the React router.
  // Hash routing means the server only ever sees "/", but deep links and
  // crawlers still get the app shell.
  //
  // This shell must NEVER be cached. It is the one file that points at the
  // current hashed bundle: if a phone holds an old copy, it happily loads an
  // old index-<hash>.js that still exists on the CDN, and the app looks
  // stale even though the deploy succeeded. Vercel's default here is
  // `public, max-age=0` with a strong ETag, which lets a mobile browser
  // reuse its stored copy without asking — that is the "I updated it but my
  // phone still shows the old thing" report. Send explicit no-store so the
  // only cache in the path is the service worker, which fetches network-first.
  /* The admin dashboard is served from its own standalone file, never from the
   * React bundle. /admin returns that file directly so the student app does not
   * even ship the code path, and an unauthenticated visitor gets the admin
   * sign-in page rather than the app's index.html. Nothing links here. */
  app.get(['/admin', '/admin/'], (req, res, next) => {
    const page = path.join(__dirname, '..', 'admin', 'index.html');
    if (!fs.existsSync(page)) return next();
    res.set('Cache-Control', 'no-store, must-revalidate');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(page);
  });

  if (hasDist) {
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || /\.[a-z0-9]+$/i.test(req.path)) return next();
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
      res.set('X-Ace-Build', BUILD_ID);
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

if (require.main === module) {
  app.listen(config.port, '0.0.0.0', () => {
    const stats = questions.getStats();
    console.log('');
    console.log('  🎓  ACQUIRED PREP API');
    console.log(`  ▶   http://localhost:${config.port}`);
    console.log(`  📦  storage: ${config.storageDriver}`);
    console.log(`  📚  questions: ${stats.total} (${Object.entries(stats.bySubject).map(([s, n]) => `${s} ${n}`).join(', ')})`);
    console.log(`  📅  JAMB UTME: ${config.examDate}`);
    console.log('');
  });
}

module.exports = app;
