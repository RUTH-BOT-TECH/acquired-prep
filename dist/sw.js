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
const VERSION = 'acquired-B2C2UR-a';
const SHELL_CACHE = `${VERSION}-shell`;
const IMG_CACHE = `${VERSION}-img`;
const PACK_CACHE = `${VERSION}-packs`;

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
          // drop every cache from the AceUTME era and any older build of this one
          .filter((k) => !k.startsWith(VERSION))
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
  if (data.type === 'CACHE_PACKS' && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(PACK_CACHE).then(async (cache) => {
        await Promise.all(
          data.urls.map((u) => fetch(u).then((r) => (r.ok ? cache.put(u, r) : null)).catch(() => null))
        );
        event.source?.postMessage({ type: 'PACKS_CACHED', urls: data.urls });
      })
    );
  }
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
});
