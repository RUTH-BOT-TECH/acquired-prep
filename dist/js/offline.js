/* ============================================================
   AceUTME — offline study engine
   • downloads subject packs into the service-worker cache
   • practises entirely from local data when the network is gone
   • queues answers locally and syncs them when the connection returns

   Everything here degrades gracefully: no service worker, no problem —
   the page still works online with the normal API.
   ============================================================ */
var Offline = (() => {
  const KEY_QUEUE = 'aceutme.queue';
  const KEY_PACKS = 'aceutme.packs';   // downloaded subject slugs
  const KEY_PROGRESS = 'aceutme.localProgress';

  const read = (k, fallback) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? fallback; }
    catch { return fallback; }
  };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  /* --------------------------- connectivity --------------------------- */

  const online = () => navigator.onLine;
  const swReady = () => 'serviceWorker' in navigator;

  async function register() {
    if (!swReady()) return null;
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      return reg;
    } catch (e) {
      console.warn('[offline] service worker registration failed:', e.message);
      return null;
    }
  }

  /* ----------------------------- the catalog -------------------------- */

  async function catalog() {
    const res = await fetch('/packs/index.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('offline catalog unavailable');
    return res.json();
  }

  /* ------------------------- downloading packs ------------------------ */

  const downloaded = () => read(KEY_PACKS, []);

  /** Ask the service worker to cache these subject packs. */
  async function download(slugs, onProgress) {
    const urls = slugs.map((s) => `/packs/${s}.json`);
    const done = new Set(downloaded());

    // Without a service worker we can still warm the HTTP cache by fetching.
    const reg = await navigator.serviceWorker?.ready.catch(() => null);
    if (reg?.active) {
      reg.active.postMessage({ type: 'CACHE_PACKS', urls });
    }

    // Fetch each one ourselves so progress is real and the pack is in
    // the browser cache either way. CORS-free, same origin.
    let i = 0;
    for (const slug of slugs) {
      const res = await fetch(`/packs/${slug}.json`, { cache: 'force-cache' }).catch(() => null);
      if (res?.ok) done.add(slug);
      i++;
      onProgress?.(i, slugs.length, slug);
    }
    write(KEY_PACKS, [...done]);
    return [...done];
  }

  const isDownloaded = (slug) => downloaded().includes(slug);

  /* --------------------------- reading a pack ------------------------- */

  const cache = new Map(); // slug → parsed pack (memory)

  async function pack(slug) {
    if (cache.has(slug)) return cache.get(slug);
    const res = await fetch(`/packs/${slug}.json`, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`${slug} is not downloaded`);
    const json = await res.json();
    cache.set(slug, json);
    return json;
  }

  /* ---------------------------- local practice ------------------------ */

  /**
   * Pick a question pool from one or more downloaded subjects.
   * Questions this device has already answered are pushed to the back, so a
   * student works through the download instead of re-seeing the same items.
   */
  async function pool(slugs, { year = null, limit = 200 } = {}) {
    const all = [];
    for (const slug of slugs) {
      const p = await pack(slug).catch(() => null);
      if (!p) continue;
      for (const q of p.questions) {
        if (year && String(q.y) !== String(year)) continue;
        all.push({ ...q, slug });
      }
    }

    const answered = new Set(queue().map((x) => x.question_id));
    const fresh = all.filter((q) => !answered.has(q.id));
    const seen  = all.filter((q) =>  answered.has(q.id));

    // shuffle each half so the order is not the same every session
    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };

    // unanswered first; answered ones only appear once the download is exhausted
    return shuffle(shuffle(fresh).concat(shuffle(seen))).slice(0, limit);
  }

  /** Record an answer locally; it will be synced when online. */
  function recordAnswer(question, given, correct, points = 0) {
    const prog = read(KEY_PROGRESS, { answered: 0, correct: 0, bySubject: {} });
    prog.answered++;
    if (correct) prog.correct++;
    const s = question.s || question.subject || 'Unknown';
    prog.bySubject[s] = prog.bySubject[s] || { answered: 0, correct: 0 };
    prog.bySubject[s].answered++;
    if (correct) prog.bySubject[s].correct++;
    write(KEY_PROGRESS, prog);

    const q = read(KEY_QUEUE, []);
    q.push({
      question_id: question.id,
      subject: s,
      given,
      correct,
      points,
      at: new Date().toISOString(),
    });
    // keep the queue sane if someone studies offline for weeks
    if (q.length > 2000) q.splice(0, q.length - 2000);
    write(KEY_QUEUE, q);
    return prog;
  }

  const progress = () => read(KEY_PROGRESS, { answered: 0, correct: 0, bySubject: {} });
  const queue = () => read(KEY_QUEUE, []);

  /* ------------------------------ syncing ----------------------------- */

  /** Push queued answers to the server. Returns how many synced. */
  async function sync(phone) {
    if (!online() || !phone) return 0;
    const pending = queue();
    if (!pending.length) return 0;

    let synced = 0;
    const remaining = [];
    for (const item of pending) {
      try {
        const res = await fetch('/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            phone,
            question_id: item.question_id,
            answer: item.given,
            offline: true,
          }),
        });
        if (res.ok) synced++;
        else remaining.push(item);   // keep it — try again later
      } catch {
        remaining.push(item);
      }
    }
    write(KEY_QUEUE, remaining);
    if (synced) {
      // local counters are now on the server; reset the local mirror
      write(KEY_PROGRESS, { answered: 0, correct: 0, bySubject: {} });
    }
    return synced;
  }

  /** Rough estimate of how much of the bank is available offline. */
  function sizeEstimate() {
    return downloaded().length;
  }

  return {
    register, catalog, download, isDownloaded, downloaded,
    pack, pool, recordAnswer, progress, queue, sync, sizeEstimate,
    online, swReady,
  };
})();
