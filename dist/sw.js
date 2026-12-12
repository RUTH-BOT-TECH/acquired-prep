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
const VERSION = 'acquired-ChN-VATH';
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
      .then((cache) => cache.addAll(['/', '/icon.svg', '/manifest.webmanifest']).catch(() => undefined))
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

  // 2. Navigations — the network is the only source while it is reachable.
  //    A stale shell is the single most common reason a deploy "does not show",
  //    so the cached copy exists purely so the app opens with no connection.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const res = await fetch(req, { cache: 'no-store' });
          if (res.ok) cache.put('/', res.clone());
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
