/**
 * Offline study packs.
 *
 * The pack files have existed for a while — public/packs/<subject>.json, one
 * slimmed copy of each subject's bank, served cache-first by the service
 * worker. Nothing in the app ever asked for them, so "Study offline" led to a
 * page that told students to download a pack and gave them no way to do it.
 * The downloads only ever worked from the old vanilla-JS client.
 *
 * The service worker is the right place to do the fetching: it can write into
 * the Cache API, which is what makes the pack survive a reload with no signal.
 * So this module does two things — ask the worker to cache a pack, then read
 * the pack back out of the cache.
 *
 * Sizes matter here. English alone is ~500 KB gzipped; a candidate on a
 * metered connection should be told that before the tap, not after.
 */

export type PackMeta = {
  slug: string;
  subject: string;
  emoji: string;
  count: number;
  kb: number;
};

export type PackIndex = {
  built: string;
  totalQuestions: number;
  totalKB: number;
  subjects: PackMeta[];
};

export type PackQuestion = {
  id: string;
  s: string;
  y?: string;
  q: string;
  o: Record<string, string>;
  a: string;
  e?: string;
};

/* Must match PACK_CACHE in public/sw.js. */
const CACHE = "acquired-packs";
const INDEX_KEY = "/packs/index.json";
const packUrl = (slug: string) => `/packs/${slug}.json`;

/** True when a service worker is controlling this page. */
export function swReady() {
  return typeof navigator !== "undefined" && Boolean(navigator.serviceWorker?.controller);
}

function swMessage<T>(payload: unknown, expect: string, timeoutMs = 120000): Promise<T> {
  return new Promise((resolve, reject) => {
    const sw = navigator.serviceWorker?.controller;
    if (!sw) {
      reject(new Error("Offline storage is not ready yet. Reload the page and try again."));
      return;
    }
    const timer = setTimeout(() => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      reject(new Error("The download took too long. Check your connection and try again."));
    }, timeoutMs);

    function onMessage(ev: MessageEvent) {
      if (ev.data && ev.data.type === expect) {
        clearTimeout(timer);
        navigator.serviceWorker.removeEventListener("message", onMessage);
        resolve(ev.data as T);
      }
    }

    navigator.serviceWorker.addEventListener("message", onMessage);
    sw.postMessage(payload);
  });
}

/**
 * Ask the worker to fetch and cache these packs.
 *
 * The worker reports what it actually stored. It used to reply "done" even
 * when every fetch had failed, which is how a student could be told a pack was
 * saved while the device held nothing.
 */
export async function downloadPacks(slugs: string[]) {
  const urls = slugs.map(packUrl);
  const res = await swMessage<{ type: string; urls: string[]; stored: string[]; failed: string[] }>(
    { type: "CACHE_PACKS", urls },
    "PACKS_CACHED"
  );
  const storedSlugs = (res.stored || []).map((u) => u.replace(/^\/packs\//, "").replace(/\.json$/, ""));
  return { stored: storedSlugs, failed: res.failed || [] };
}

export async function readPackIndex(): Promise<PackIndex | null> {
  try {
    const res = await fetch(INDEX_KEY, { cache: "no-cache" });
    if (!res.ok) return null;
    return (await res.json()) as PackIndex;
  } catch {
    return null;
  }
}

/** True when this pack is already stored and readable with no network. */
export async function isCached(slug: string): Promise<boolean> {
  if (!("caches" in window)) return false;
  try {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(packUrl(slug));
    return Boolean(hit);
  } catch {
    return false;
  }
}

export async function cachedSlugs(slugs: string[]): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  await Promise.all(
    slugs.map(async (s) => {
      out[s] = await isCached(s);
    })
  );
  return out;
}

/**
 * Read a pack.
 *
 * Cache first, network second — that order is the whole point: with no signal
 * the network branch fails and the cache answers, which is what "offline" has
 * to mean.
 */
export async function loadPack(slug: string): Promise<PackQuestion[]> {
  const url = packUrl(slug);
  let text: string | null = null;

  if ("caches" in window) {
    const cache = await caches.open(CACHE).catch(() => null);
    const hit = await cache?.match(url);
    if (hit) text = await hit.text();
  }

  if (!text) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error("That pack has not been downloaded yet.");
    text = await res.text();
  }

  const pack = JSON.parse(text) as { questions?: PackQuestion[] } | PackQuestion[];
  const list = Array.isArray(pack) ? pack : pack.questions || [];
  return list;
}

export async function clearPacks() {
  if (!("caches" in window)) return;
  const cache = await caches.open(CACHE).catch(() => null);
  const keys = cache ? await cache.keys() : [];
  await Promise.all(keys.map((k) => cache!.delete(k)));
}
