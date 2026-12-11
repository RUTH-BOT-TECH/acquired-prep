/**
 * Page smoke test — loads each real HTML page in jsdom with a stubbed fetch
 * that proxies to the live dev server, executes the page scripts, and reports
 * runtime errors + which key elements actually rendered.
 */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:3000';
const PUBLIC = path.join(__dirname, '..', '..', 'public');

const PAGES = [
  'index.html', 'login.html', 'signup.html', 'practice.html', 'dashboard.html',
  'mock.html', 'leaderboard.html', 'upgrade.html', 'settings.html',
];

// A logged-in student + all the fixtures the pages ask for.
const FIXTURES = {
  '/auth/me': {
    ok: true,
    user: { phone: '2348031234567', name: 'Chidi Eze', email: 'chidi@test.ng', score: 140, streak: 4,
            subjects: ['English', 'Mathematics', 'Physics', 'Chemistry'], premium: false,
            premiumUntil: null, createdAt: '2026-11-20T09:00:00Z' },
    progress: { answered: 62, correct: 47, accuracy: 76, answeredToday: 6, dailyLimit: 20,
                perSubject: [ { subject: 'Physics', answered: 20, correct: 16, accuracy: 80 },
                              { subject: 'Chemistry', answered: 22, correct: 13, accuracy: 59 },
                              { subject: 'English', answered: 20, correct: 18, accuracy: 90 } ],
                insights: { strongestSubject: 'English', weakestSubject: 'Chemistry' },
                last7Days: [ { date: '2026-12-01', answered: 8 }, { date: '2026-12-02', answered: 0 },
                             { date: '2026-12-03', answered: 12 }, { date: '2026-12-04', answered: 5 },
                             { date: '2026-12-05', answered: 14 }, { date: '2026-12-06', answered: 2 },
                             { date: '2026-12-07', answered: 6 } ] },
    rank: { position: 12, totalPlayers: 340 },
    exam: { daysLeft: 131, examDate: '2027-04-17' },
    subjectsAvailable: [],
  },
  '/subjects': {
    ok: true,
    totalQuestions: 2759,
    totalSubjects: 25,
    subjects: [
      { name: 'English', questions: 200, emoji: '📗' },
      { name: 'Mathematics', questions: 200, emoji: '📐' },
      { name: 'Physics', questions: 200, emoji: '⚛️' },
      { name: 'Chemistry', questions: 200, emoji: '🧪' },
      { name: 'Biology', questions: 200, emoji: '🧬' },
      { name: 'Literature in English', questions: 0, emoji: '📖' },
    ],
  },
  '/years?subject=Physics': { ok: true, years: [2025, 2024, 2023, 2022] },
  '/question?subject=Physics': {
    ok: true,
    question: {
      id: 'phys-1', subject: 'Physics', year: 2024,
      question: 'A body of mass $2\\,kg$ moves with velocity $\\frac{1}{3}\\,m/s$. Calculate its kinetic energy.',
      options: { A: '$\\frac{1}{9}\\,J$', B: '3 J', C: '$\\frac{2}{9}\\,J$', D: '6 J' },
      answer: 'A', explanation: 'KE = ½mv² = ½ × 2 × (1/3)² = 1/9 J.',
    },
  },
  '/daily-question?subject=Physics': {
    ok: true, subject: 'Physics',
    question: { id: 'phys-2', subject: 'Physics', year: 2023,
      question: 'Which quantity is a vector?', options: { A: 'Speed', B: 'Mass', C: 'Force', D: 'Energy' },
      answer: 'C', explanation: 'Force has both magnitude and direction.' },
  },
  '/user/progress?phone=2348031234567': {
    ok: true, perSubject: [ { subject: 'Physics', answered: 20, correct: 16, accuracy: 80 } ],
    insights: { strongestSubject: 'English', weakestSubject: 'Chemistry' },
    last7Days: [ { date: '2026-12-07', answered: 6 } ],
  },
  '/user/score?phone=2348031234567': {
    ok: true,
    user: { phone: '2348031234567', score: 140, streak: 4, premium: false },
    progress: { answeredToday: 6, dailyLimit: 20, dailyRemaining: 14 },
  },
  '/leaderboard?limit=50&phone=2348031234567': {
    ok: true,
    leaderboard: [
      { position: 1, medal: '🥇', name: 'Zainab Bello', phone: '•••••1111', score: 980, streak: 12, premium: true },
      { position: 2, medal: '🥈', name: 'Emeka Nwosu', phone: '•••••2222', score: 870, streak: 9, premium: false },
      { position: 3, medal: '🥉', name: 'Tolu Adeyemi', phone: '•••••3333', score: 812, streak: 6, premium: true },
      { position: 4, medal: null, name: 'Chidi Eze', phone: '•••••4567', score: 140, streak: 4, premium: false },
    ],
    you: { position: 4, totalPlayers: 340 },
  },
  '/mock/history?phone=2348031234567': {
    ok: true,
    mocks: [ { subject: 'English, Physics, Chemistry', total: 40, score: 248, percent: 62,
               finishedAt: '2026-12-01T10:00:00Z' } ],
  },
  '/mock/start': {
    ok: true, examId: 'mock-1', total: 3, durationSec: 360,
    subjects: ['English', 'Physics', 'Chemistry'],
    questions: [
      { id: 'm1', subject: 'Physics', year: 2024, question: 'SI unit of force?',
        options: { A: 'Newton', B: 'Joule', C: 'Watt', D: 'Pascal' } },
      { id: 'm2', subject: 'Chemistry', year: 2023, question: 'pH of a neutral solution at 25°C?',
        options: { A: '0', B: '7', C: '14', D: '1' } },
      { id: 'm3', subject: 'English', year: 2022, question: 'Choose the synonym of "brave".',
        options: { A: 'Cowardly', B: 'Valiant', C: 'Timid', D: 'Weak' } },
    ],
  },
  '/mock/submit': {
    ok: true, scaledScore: 268, correct: 2, total: 3, wrong: 1, percent: 67,
    grade: 'Great — above average', durationSec: 210,
    bySubject: [ { subject: 'Physics', correct: 1, total: 1, percent: 100 },
                 { subject: 'Chemistry', correct: 1, total: 1, percent: 100 },
                 { subject: 'English', correct: 0, total: 1, percent: 0 } ],
    review: [ { subject: 'English', year: 2022, question: 'Choose the synonym of "brave".',
                options: { A: 'Cowardly', B: 'Valiant', C: 'Timid', D: 'Weak' },
                correct_answer: 'B', your_answer: 'C', correct: false,
                explanation: 'Valiant means brave.' } ],
  },
  '/payment/initiate': { ok: false, error: 'payments not configured yet', status: 503 },
};


function matchFixture(urlPath) {
  const clean = urlPath.replace(/^https?:\/\/[^/]+/, '');
  if (FIXTURES[clean]) return FIXTURES[clean];
  const base = clean.split('?')[0];
  for (const k of Object.keys(FIXTURES)) {
    if (k.split('?')[0] === base) return FIXTURES[k];
  }
  return { ok: true };
}

async function runPage(file) {
  const errors = [];
  const warns = [];
  const html = fs.readFileSync(path.join(PUBLIC, file), 'utf8');

  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('  💥 ' + (e.detail?.stack?.split('\n')[0] || e.message)));
  vc.on('error', (...a) => errors.push('  ❌ console.error: ' + a.join(' ')));

  const dom = new JSDOM(html, {
    url: BASE + '/' + file.replace('.html', '').replace('index', ''),
    runScripts: 'outside-only',
    virtualConsole: vc,
    pretendToBeVisual: true,
  });
  const { window } = dom;

  // ---- network stub ----
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    const fx = matchFixture(u);
    const status = fx.status || 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => fx,
      headers: { get: () => 'application/json' },
    };
  };
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.alert = () => {};
  if (!window.matchMedia) {
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  }

  // ---- execute scripts in order ----
  const scripts = [...window.document.querySelectorAll('script[src], script:not([src])')];
  for (const s of scripts) {
    let code;
    if (s.src) {
      const p = s.src.replace(BASE, '');
      const filePath = path.join(PUBLIC, p);
      if (fs.existsSync(filePath)) code = fs.readFileSync(filePath, 'utf8');
      else { errors.push('  ⚠️  missing script ' + p); continue; }
    } else {
      code = s.textContent;
      if (!code.trim()) continue;
    }
    try {
      window.eval(code);
    } catch (e) {
      errors.push('  💥 ' + (e.stack || e.message).split('\n').slice(0, 2).join(' | '));
    }
  }

  // let async chains settle
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 120));

  // ---- what actually rendered? ----
  const body = window.document.body;
  const clone = body.cloneNode(true);
  clone.querySelectorAll('script, style').forEach((n) => n.remove());
  const text = (clone.textContent || '').replace(/\s+/g, ' ').trim();
  const stats = {
    textLen: text.length,
    nodes: body.querySelectorAll('*').length,
    spinners: body.querySelectorAll('.spinner').length,
    svgs: body.querySelectorAll('svg').length,
    loadingBlock: body.querySelectorAll('.loading-block, .empty-state').length,
    hasUndefined: /undefined|NaN|\[object Object\]/.test(text),
  };

  // detect leftover loading spinners on data pages
  const dataPages = ['dashboard.html', 'practice.html', 'leaderboard.html', 'upgrade.html', 'settings.html', 'mock.html'];
  if (dataPages.includes(file)) {
    const sp = [...body.querySelectorAll('.spinner')].filter((el) => el.closest('.loading-block'));
    if (sp.length && stats.textLen < 400) warns.push('  ⚠️  still loading (textLen=' + stats.textLen + ')');
  }
  if (stats.hasUndefined) warns.push('  ⚠️  visible "undefined"/"NaN"/[object Object] in output');

  return { file, errors, warns, stats, text };
}

(async () => {
  console.log('\n════════ PAGE RUNTIME SMOKE TEST ════════\n');
  let bad = 0;
  for (const f of PAGES) {
    const r = await runPage(f);
    const status = r.errors.length ? 'FAIL' : r.warns.length ? 'WARN' : 'PASS';
    if (r.errors.length) bad++;
    console.log(`${status.padEnd(5)} ${f.padEnd(18)} nodes=${String(r.stats.nodes).padEnd(4)} svg=${String(r.stats.svgs).padEnd(3)} text=${r.stats.textLen}`);
    [...r.errors, ...r.warns].forEach((e) => console.log(e));
    if (process.env.VERBOSE && r.textLen !== undefined) console.log('       ' + r.text.slice(0, 240));
  }
  console.log(`\n${bad === 0 ? '✓ all pages executed cleanly' : '✗ ' + bad + ' page(s) with runtime errors'}\n`);
  process.exit(bad ? 1 : 0);
})();
