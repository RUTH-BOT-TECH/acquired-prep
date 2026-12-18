/* ACQUIRED PREP — service worker.
 *
 * Strategy
 *   • Navigations  → network first. HTML is what changes on deploy. A phone
 *                    that visited once must still see the next release.
 *   • Hashed assets (/assets/*, /fonts/*) → cache-first. Vite fingerprints
 *                    them, so a stale hit is impossible.
 *   • Images (/img/*) → cache-first, they never change.
 *   • Offline packs (/packs/*, /offline/*) → cache-first, downloaded on demand.
 *   • API (/auth, /answer, /user, /leaderboard, /mock, /question, /payment)
 *                    → NEVER cached. Scores must be server-authoritative.
 */
const VERSION = 'acquired-v2';
const SHELL_CACHE = `${VERSION}-shell`;
const IMG_CACHE = `${VERSION}-img`;
/* Constant, not versioned: a new build must not orphan downloaded packs. */
const PACK_CACHE = 'acquired-packs';

/** Anything that must never be served from cache, ever. */
const NEVER = [
  // the build identity itself — asking it must always reach the server,
  // otherwise the updater compares the new build against a cached answer
  '/build',
  '/auth',
  '/answer',
  '/user',
  '/leaderboard',
  '/mock',
  '/question',
  '/questions',
  '/subjects',
  '/years',
  '/payment',
  '/daily-question',
  '/daily-questions',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        cache
          .addAll([
            '/',
            '/icon.svg',
            '/icon-192.png',
            '/apple-touch-icon.png',
            '/manifest.webmanifest',
          ])
          .catch(() => undefined)
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          // drop every cache from the AceUTME era and any older build of this
          // one — but never the offline packs: a new build must not make a
          // student re-download 3.6 MB of questions they already have.
          .filter((k) => k !== PACK_CACHE && !k.startsWith(VERSION))
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
      // A tab opened before this worker existed is still running the previous
      // build. Reload the ones we control, once, so the release actually lands.
      const tabs = await self.clients.matchAll({ type: 'window' });
      for (const t of tabs) {
        try { t.postMessage({ type: 'RELOAD_FOR_BUILD', version: VERSION }); } catch { /* ignore */ }
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const path = url.pathname;

  // 1. API — always straight to the network, never cached.
  if (NEVER.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))) {
    return;
  }

  // 2. Navigations — always the network while it is reachable.
  //
  //    `no-store` matters more than it looks. A phone that installed the app
  //    months ago may be holding an HTTP cache entry for this URL, and a cached
  //    index.html points at bundle filenames that no longer exist. The cached
  //    copy below exists ONLY so the app opens with no connection at all.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const res = await fetch(req, { cache: 'no-store' });

          // A followed redirect is a trap. `fetch` follows the 308 to the
          // canonical host and hands us the final document, but the browser
          // still believes it is on the address it was asked for — so the
          // page renders while the URL bar (and the document origin, and
          // therefore Google's OAuth check) says the old host. Hand the
          // redirect back un-followed and let the browser do it properly, so
          // the address bar, the origin and the cookie jar all agree.
          if (res.redirected && res.url && res.url !== req.url) {
            return Response.redirect(res.url, 308);
          }

          if (res.ok) {
            cache.put('/', res.clone());

            // Self-heal. Compare the build this document advertises against
            // the one this worker was stamped with. If the page is newer than
            // the worker, a newer release exists — install it now and drop the
            // old caches, instead of waiting for the browser to get round to
            // checking, which on an installed PWA can take days.
            try {
              const html = await res.clone().text();
              const m = html.match(/name="app-build" content="([^"]+)"/);
              const pageBuild = m && m[1];
              if (pageBuild && pageBuild !== VERSION.replace('acquired-', '')) {
                event.waitUntil(
                  (async () => {
                    try {
                      const reg = self.registration;
                      await reg.update();
                      const keys = await caches.keys();
                      await Promise.all(
                        keys.filter((k) => !k.includes(pageBuild)).map((k) => caches.delete(k))
                      );
                    } catch {
                      /* never let housekeeping break a page load */
                    }
                  })()
                );
              }
            } catch {
              /* header parsing is best-effort */
            }

            return res;
          }
          return res;
        } catch {
          return (await cache.match('/')) || new Response('Offline', { status: 503 });
        }
      })()
    );
    return;
  }

  // 3. Hashed build output — immutable, cache-first.
  if (path.startsWith('/assets/') || path.startsWith('/fonts/')) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // 4. Diagrams — cache-first; a few KB each and never mutate.
  if (path.startsWith('/img/')) {
    event.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          return hit || new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  // 5. Offline study packs — cache-first, on demand.
  if (path.startsWith('/packs/') || path.startsWith('/offline/')) {
    event.respondWith(
      caches.open(PACK_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          return new Response('{"error":"not downloaded"}', {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      })
    );
  }
});

/** The offline page asks us to pre-download a set of packs. */
self.addEventListener('message', (event) => {
  const data = event.data || {};

  /* Download packs on request.
   *
   * This used to reply PACKS_CACHED unconditionally — including when every
   * fetch had failed — so the page told a student "saved for offline" while
   * storing nothing. It now counts what actually landed and says so.
   *
   * The cache name is a constant so the page can open the same one; it used to
   * be versioned (VERSION-packs), which meant a new build silently orphaned
   * every pack a student had already downloaded.
   */
  if (data.type === 'CACHE_PACKS' && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(PACK_CACHE).then(async (cache) => {
        const stored = [];
        for (const u of data.urls) {
          try {
            const r = await fetch(u, { cache: 'no-cache' });
            if (r.ok) {
              await cache.put(u, r.clone());
              stored.push(u);
            }
          } catch (_err) {
            /* offline or 404 — reported below, not swallowed */
          }
        }
        event.source?.postMessage({
          type: 'PACKS_CACHED',
          urls: data.urls,
          stored,
          failed: data.urls.filter((u) => !stored.includes(u)),
        });
      })
    );
  }

  if (data.type === 'PACK_STATUS' && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(PACK_CACHE).then(async (cache) => {
        const present = {};
        for (const u of data.urls) present[u] = Boolean(await cache.match(u));
        event.source?.postMessage({ type: 'PACK_STATUS', present });
      })
    );
  }

  if (data.type === 'CLEAR_PACKS') {
    event.waitUntil(
      caches.delete(PACK_CACHE).then(() => event.source?.postMessage({ type: 'PACKS_CLEARED' }))
    );
  }

  if (data.type === 'SKIP_WAITING') self.skipWaiting();
});
