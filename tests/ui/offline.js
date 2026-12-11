/**
 * Offline behaviour test.
 * 1. Loads the offline page with a working "network".
 * 2. Verifies it reads the pack catalog and lists subjects.
 * 3. Simulates the connection dropping, then checks practice still works
 *    entirely from the downloaded pack.
 */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', '..', 'public');
const BASE = 'http://localhost:3000';
const results = [];
const check = (label, cond, extra = '') => {
  results.push(!!cond);
  console.log(`${cond ? '  ✓' : '  ✗'} ${label}${extra ? ' — ' + extra : ''}`);
};

// a small but real pack, read from disk so it works with no network at all
const pack = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'packs/physics.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'packs/index.json'), 'utf8'));

(async () => {
  console.log('\n═══ OFFLINE PAGE: online → download → go offline → practise ═══');

  const html = fs.readFileSync(path.join(PUBLIC, 'offline.html'), 'utf8');
  const vc = new VirtualConsole();
  const errs = [];
  vc.on('jsdomError', (e) => errs.push(e.message));

  const dom = new JSDOM(html, {
    url: BASE + '/offline',
    runScripts: 'outside-only',
    virtualConsole: vc,
    pretendToBeVisual: true,
  });
  const w = dom.window;

  let ONLINE = true;
  const served = [];

  w.fetch = async (url, opts = {}) => {
    const u = String(url).replace(/^https?:\/\/[^/]+/, '');
    served.push(u);

    if (!ONLINE && u.startsWith('/answer')) throw new Error('offline');

    // serve packs from disk — this is what the SW cache would hand back
    if (u === '/packs/index.json') {
      return { ok: true, status: 200, json: async () => catalog };
    }
    if (u.startsWith('/packs/') && u.endsWith('.json')) {
      const slug = u.replace('/packs/', '').replace('.json', '');
      const f = path.join(PUBLIC, 'packs', slug + '.json');
      if (fs.existsSync(f)) {
        return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    }
    if (u.startsWith('/auth/me')) {
      return { ok: true, status: 200, json: async () => ({ ok: true,
        user: { phone: '2348031234567', name: 'Offline Student', score: 40, streak: 2,
                subjects: ['English', 'Physics', 'Chemistry', 'Biology'], premium: false },
        progress: {}, rank: {}, exam: {} }) };
    }
    if (u.startsWith('/subjects')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, totalQuestions: 4551, subjects: [] }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };

  Object.defineProperty(w.navigator, 'onLine', { get: () => ONLINE, configurable: true });
  w.scrollTo = () => {};
  if (!w.matchMedia) w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  if (!w.navigator.serviceWorker) {
    Object.defineProperty(w.navigator, 'serviceWorker', {
      value: {
        register: async () => ({ active: { postMessage() {} } }),
        ready: Promise.resolve({ active: { postMessage() {} } }),
      },
      configurable: true,
    });
  }

  for (const s of w.document.querySelectorAll('script[src], script:not([src])')) {
    let code;
    if (s.src) {
      const p = s.src.replace(BASE, '');
      const fp = path.join(PUBLIC, p);
      if (fs.existsSync(fp)) code = fs.readFileSync(fp, 'utf8'); else continue;
    } else { code = s.textContent; if (!code.trim()) continue; }
    try { w.eval(code); } catch (e) { errs.push(e.message); }
  }
  await new Promise((r) => setTimeout(r, 900));

  const d = w.document;

  console.log('\n-- catalog + list --');
  check('catalog fetched', served.includes('/packs/index.json'));
  check('subject list rendered', d.querySelectorAll('.dl-row').length > 0,
    d.querySelectorAll('.dl-row').length + ' rows');
  check('toggle switches present', d.querySelectorAll('.switch').length === d.querySelectorAll('.dl-row').length);
  // Assert the badge shows a real, comma-formatted count rather than pinning a
  // number — the bank grows, and a stale literal here fails for no good reason.
  const totalTxt = d.querySelector('#totalBadge')?.textContent || '';
  const totalNum = Number((totalTxt.match(/([\d,]+)/) || [])[1]?.replace(/,/g, '') || 0);
  check('question total shown', totalNum > 4000, totalTxt);
  check('connection badge says online', /Online/.test(d.querySelector('#connBadge')?.textContent || ''));

  console.log('\n-- download a subject --');
  // click the Physics toggle, then download
  const switches = [...d.querySelectorAll('.switch')];
  const physIdx = catalog.subjects.findIndex((s) => s.slug === 'physics');
  switches[physIdx].click();
  await new Promise((r) => setTimeout(r, 100));
  check('physics toggled on', switches[physIdx].classList.contains('on'));

  d.querySelector('#downloadAll').click();
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 100));
  check('packs fetched during download', served.filter((u) => u.startsWith('/packs/') && u.endsWith('.json')).length > 5);

  console.log('\n-- now go offline --');
  ONLINE = false;
  w.dispatchEvent(new w.Event('offline'));
  await new Promise((r) => setTimeout(r, 200));
  check('badge switches to offline', /Offline/.test(d.querySelector('#connBadge')?.textContent || ''),
    d.querySelector('#connBadge')?.textContent);

  check('practice area visible', !d.querySelector('#qWrap').classList.contains('hidden'));
  check('a question rendered', (d.querySelector('#qText')?.textContent || '').length > 10,
    (d.querySelector('#qText')?.textContent || '').slice(0, 50));
  check('four options', d.querySelectorAll('.option').length === 4);

  console.log('\n-- answer offline --');
  const opts = [...d.querySelectorAll('.option')];
  opts[0].click();
  await new Promise((r) => setTimeout(r, 250));
  check('explanation appears', !d.querySelector('#explain').classList.contains('hidden'));
  check('explanation has text', (d.querySelector('#explain')?.textContent || '').length > 15);
  check('a correct/wrong option marked',
    d.querySelectorAll('.option.correct').length === 1);
  check('next button enabled', !d.querySelector('#nextBtn').classList.contains('hidden'));

  const OfflineRef = w.Offline;
  check('answer queued locally', OfflineRef.queue().length >= 1,
    OfflineRef.queue().length + ' queued');
  check('local progress recorded', OfflineRef.progress().answered >= 1);

  console.log('\n-- next question works with no network --');
  d.querySelector('#nextBtn').click();
  await new Promise((r) => setTimeout(r, 250));
  check('advanced to a new question', (d.querySelector('#qText')?.textContent || '').length > 10);
  check('sync card shown (answers pending)', d.querySelector('#syncCard')?.style.display !== 'none');

  console.log('\n-- reconnect and sync --');
  ONLINE = true;
  w.dispatchEvent(new w.Event('online'));
  const synced = await OfflineRef.sync('2348031234567');
  await new Promise((r) => setTimeout(r, 200));
  check('answers synced to server', synced >= 1, synced + ' synced');
  check('queue emptied', OfflineRef.queue().length === 0, OfflineRef.queue().length + ' left');

  check('no runtime errors', errs.length === 0, errs[0] || '');

  const failed = results.filter((x) => !x).length;
  console.log(`\n${failed === 0 ? '✅ ' + results.length + ' OFFLINE CHECKS PASSED' : '❌ ' + failed + ' FAILED'}\n`);
  w.close();
  process.exit(failed ? 1 : 0);
})();
