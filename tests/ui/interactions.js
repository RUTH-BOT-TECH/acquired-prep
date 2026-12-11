/**
 * Functional click-through: drives the real practice page and mock page with
 * actual DOM events, asserting the student journey behaves correctly.
 */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const PUBLIC = path.join(__dirname, '..', '..', 'public');

let calls = [];
let state = { answered: 0, correct: 0, submitted: false };

const QUESTION = {
  id: 'q1', subject: 'Physics', year: 2024,
  question: 'A force of 10 N moves a body 3 m. Work done?',
  options: { A: '13 J', B: '30 J', C: '3.3 J', D: '0 J' }, answer: 'B',
  explanation: 'Work = force × distance = 10 × 3 = 30 J.',
};

function fixtureFor(p) {
  const base = p.split('?')[0];
  if (base === '/subjects') return { ok: true, totalQuestions: 3100, subjects: [
    { name: 'English', questions: 200, emoji: '📗' }, { name: 'Physics', questions: 200, emoji: '⚛️' }] };
  if (base === '/years') return { ok: true, years: [2025, 2024] };
  if (base === '/question') return { ok: true, question: QUESTION };
  if (base === '/user/score') return { ok: true,
    user: { phone: '2348031234567', score: 10, streak: 1, premium: false },
    progress: { answeredToday: state.answered, dailyLimit: 20, dailyRemaining: 20 - state.answered } };
  if (base === '/auth/me') return { ok: true,
    user: { phone: '2348031234567', name: 'Chidi Eze', score: 10, streak: 1,
      subjects: ['English', 'Physics'], premium: false, premiumUntil: null, createdAt: '2026-01-01T00:00:00Z' },
    progress: { answered: 1, correct: 1, accuracy: 100 }, rank: { position: 1, totalPlayers: 1 },
    exam: { daysLeft: 131 } };
  if (base === '/answer') return { ok: true, answered: true, correct: true,
    correct_answer: 'B', your_answer: 'B', explanation: QUESTION.explanation,
    scoring: { points: 10, totalScore: 10, streak: 1, dailyRemaining: 19, dailyLimit: 20 },
    motivation: 'Correct!' };
  if (base === '/mock/start') return { ok: true, examId: 'm1', total: 2, durationSec: 120,
    subjects: ['English', 'Physics'], questions: [
      { id: 'm1a', subject: 'Physics', year: 2024, question: 'SI unit of force?',
        options: { A: 'Newton', B: 'Joule', C: 'Watt', D: 'Pascal' } },
      { id: 'm1b', subject: 'English', year: 2023, question: 'Synonym of "brave"?',
        options: { A: 'Timid', B: 'Valiant', C: 'Weak', D: 'Shy' } }] };
  if (base === '/mock/submit') { state.submitted = true; return { ok: true, scaledScore: 280, correct: 2, total: 2,
    wrong: 0, percent: 100, grade: 'Excellent', durationSec: 60,
    bySubject: [ { subject: 'Physics', correct: 1, total: 1, percent: 100 } ],
    review: [ { subject: 'Physics', year: 2024, question: 'SI unit of force?',
      options: { A: 'Newton', B: 'Joule', C: 'Watt', D: 'Pascal' },
      correct_answer: 'A', your_answer: 'A', correct: true, explanation: 'Newton is the SI unit.' } ] }; }
  if (base === '/mock/history') return { ok: true, mocks: [] };
  return { ok: true };
}

async function boot(file) {
  const html = fs.readFileSync(PUBLIC + '/' + file, 'utf8');
  const vc = new VirtualConsole();
  const errs = [];
  vc.on('jsdomError', (e) => errs.push(e.message));
  const dom = new JSDOM(html, { url: 'http://localhost:3000/' + file.replace('.html', ''),
    runScripts: 'outside-only', virtualConsole: vc, pretendToBeVisual: true });
  const w = dom.window;
  w.fetch = async (url, opts = {}) => {
    const p = String(url).replace(/^https?:\/\/[^/]+/, '');
    calls.push((opts.method || 'GET') + ' ' + p);
    const fx = fixtureFor(p);
    return { ok: true, status: 200, json: async () => fx, headers: { get: () => 'application/json' } };
  };
  w.scrollTo = () => {}; w.confirm = () => true;
  if (!w.matchMedia) w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  for (const s of w.document.querySelectorAll('script[src], script:not([src])')) {
    let code;
    if (s.src) { const fp = PUBLIC + s.src.replace('http://localhost:3000', ''); if (fs.existsSync(fp)) code = fs.readFileSync(fp, 'utf8'); else continue; }
    else { code = s.textContent; if (!code.trim()) continue; }
    try { w.eval(code); } catch (e) { errs.push(e.message); }
  }
  await new Promise((r) => setTimeout(r, 700));
  return { w, errs };
}

const results = [];
const check = (label, cond) => { results.push([label, !!cond]); console.log(`${cond ? '  ✓' : '  ✗'} ${label}`); };

(async () => {
  console.log('\n═══ PRACTICE: click a subject → answer → see explanation ═══');
  {
    const { w, errs } = await boot('practice.html');
    const d = w.document;
    check('subject list rendered', d.querySelectorAll('.subj').length >= 2);
    const phys = [...d.querySelectorAll('.subj')].find((x) => x.dataset.name === 'Physics');
    phys.click();
    await new Promise((r) => setTimeout(r, 600));
    check('question text appears after click', d.querySelector('#qText')?.textContent.includes('force'));
    const opts = d.querySelectorAll('.option');
    check('4 options rendered', opts.length === 4);
    opts[1].click(); // B = correct
    await new Promise((r) => setTimeout(r, 600));
    check('correct option highlighted', d.querySelectorAll('.option.correct').length === 1);
    check('explanation shown', !d.querySelector('#explainBox').classList.contains('hidden'));
    check('explanation text matches', d.querySelector('#explainText')?.textContent.includes('30 J'));
    check('next button revealed', !d.querySelector('#nextBtn').classList.contains('hidden'));
    check('points pill updated', d.querySelector('#scorePill')?.textContent.includes('10'));
    check('answered via API', calls.some((c) => c.startsWith('POST /answer')));
    check('no runtime errors', errs.length === 0);
    w.close();
  }

  console.log('\n═══ MOCK: start → answer → submit → results ═══');
  {
    calls = [];
    const { w, errs } = await boot('mock.html');
    const d = w.document;
    check('setup screen rendered', Boolean(d.querySelector('#startBtn')));
    check('subject picker populated', d.querySelectorAll('.pick').length >= 2);
    d.querySelector('#startBtn').click();
    await new Promise((r) => setTimeout(r, 700));
    check('exam screen appeared', Boolean(d.querySelector('#timer')));
    check('question map rendered', d.querySelectorAll('.qdot').length === 2);
    check('timer counting', d.querySelector('#timer')?.textContent !== '');
    const opts = d.querySelectorAll('.option');
    check('options rendered in exam', opts.length === 4);
    opts[0].click();
    await new Promise((r) => setTimeout(r, 300));
    check('selection marked', d.querySelectorAll('.option.sel').length === 1);
    check('map marks answered', d.querySelectorAll('.qdot.answered').length === 1);
    d.querySelector('#nextBtn').click();
    await new Promise((r) => setTimeout(r, 400));
    check('advanced to Q2', d.querySelector('#qCounter')?.textContent.includes('2'));
    d.querySelectorAll('.option')[1].click();
    await new Promise((r) => setTimeout(r, 250));
    d.querySelector('#finishBtn').click();
    await new Promise((r) => setTimeout(r, 700));
    check('submitted to API', calls.some((c) => c.startsWith('POST /mock/submit')));
    check('results screen shows score', d.querySelector('.big-score')?.textContent.includes('280'));
    check('review rendered', d.querySelectorAll('.review-item').length === 1);
    check('no runtime errors', errs.length === 0);
    w.close();
  }

  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${failed === 0 ? '✅ ' + results.length + ' INTERACTION CHECKS PASSED' : '❌ ' + failed + ' FAILED'}\n`);
  process.exit(failed ? 1 : 0);
})();
