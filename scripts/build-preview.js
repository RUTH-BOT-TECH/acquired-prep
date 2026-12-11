/**
 * Static visual render: runs each page with stubbed APIs, then writes a
 * self-contained HTML snapshot (CSS inlined) that can be opened/previewed.
 * No external network needed — this is the exact DOM the browser would build.
 */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');
const PUBLIC = path.join(__dirname, '..', 'public');
const OUT = path.join(__dirname, '..', 'preview');

const FIXTURES = {
  '/auth/me': { ok: true,
    user: { phone: '2348031234567', name: 'Chidi Eze', email: 'chidi@test.ng', score: 340, streak: 7,
      subjects: ['English', 'Physics', 'Chemistry', 'Biology'], premium: false, premiumUntil: null,
      createdAt: '2026-10-04T09:00:00Z', longestStreak: 11 },
    progress: { answered: 84, correct: 61, accuracy: 73, answeredToday: 9, dailyLimit: 20 },
    rank: { position: 8, totalPlayers: 216 }, exam: { daysLeft: 131, examDate: '2027-04-17' } },
  '/subjects': { ok: true, totalQuestions: 3100, totalSubjects: 25, subjects: [
    { name: 'English', questions: 200, emoji: '📗' }, { name: 'Mathematics', questions: 200, emoji: '📐' },
    { name: 'Physics', questions: 200, emoji: '⚛️' }, { name: 'Chemistry', questions: 200, emoji: '🧪' },
    { name: 'Biology', questions: 200, emoji: '🧬' }, { name: 'Economics', questions: 200, emoji: '💹' },
    { name: 'Government', questions: 200, emoji: '🏛️' }, { name: 'Geography', questions: 200, emoji: '🌍' },
    { name: 'Literature in English', questions: 200, emoji: '📖' }, { name: 'Commerce', questions: 200, emoji: '🛒' },
    { name: 'Accounts', questions: 200, emoji: '🧾' }, { name: 'Agricultural Science', questions: 200, emoji: '🌾' },
    { name: 'History', questions: 200, emoji: '🏺' }, { name: 'CRS', questions: 200, emoji: '✝️' },
    { name: 'IRS', questions: 0, emoji: '☪️' }, { name: 'Computer Studies', questions: 200, emoji: '💻' },
    { name: 'Yoruba', questions: 0, emoji: '🇳🇬' }, { name: 'Igbo', questions: 0, emoji: '🇳🇬' },
    { name: 'Hausa', questions: 0, emoji: '🇳🇬' }, { name: 'French', questions: 0, emoji: '🇫🇷' },
    { name: 'Arabic', questions: 0, emoji: '🕌' }, { name: 'Fine Art', questions: 0, emoji: '🎨' },
    { name: 'Music', questions: 0, emoji: '🎵' }, { name: 'Home Economics', questions: 0, emoji: '🏠' },
    { name: 'Physical Education', questions: 200, emoji: '🏃' } ] },
  '/health': { ok: true, examDate: '2027-04-17', questions: { total: 3100, subjectsWithQuestions: 16 } },
  '/years?subject=Physics': { ok: true, years: [2025, 2024, 2023, 2022, 2021] },
  '/question?subject=Physics': { ok: true, question: {
    id: 'phys-1', subject: 'Physics', year: 2024,
    question: 'A body of mass 2 kg moves with a velocity of 1/3 m/s. Calculate its kinetic energy.',
    options: { A: '1/9 J', B: '3 J', C: '2/9 J', D: '6 J' }, answer: 'A',
    explanation: 'KE = ½mv². Substituting: ½ × 2 × (1/3)² = ½ × 2 × 1/9 = 1/9 J.' } },
  '/daily-question?subject=Physics': { ok: true, subject: 'Physics', question: {
    id: 'phys-2', subject: 'Physics', year: 2023,
    question: 'Which of the following quantities is a vector?',
    options: { A: 'Speed', B: 'Mass', C: 'Force', D: 'Energy' }, answer: 'C',
    explanation: 'Force has both magnitude and direction, so it is a vector.' } },
  '/user/progress?phone=2348031234567': { ok: true,
    summary: { answered: 84, correct: 61, accuracy: 73, answeredToday: 9 },
    perSubject: [ { subject: 'English', answered: 24, correct: 21, accuracy: 88 },
      { subject: 'Physics', answered: 22, correct: 17, accuracy: 77 },
      { subject: 'Biology', answered: 20, correct: 13, accuracy: 65 },
      { subject: 'Chemistry', answered: 18, correct: 10, accuracy: 56 } ],
    last7Days: [ { date: '2026-12-01', answered: 8 }, { date: '2026-12-02', answered: 12 },
      { date: '2026-12-03', answered: 0 }, { date: '2026-12-04', answered: 15 },
      { date: '2026-12-05', answered: 6 }, { date: '2026-12-06', answered: 18 },
      { date: '2026-12-07', answered: 9 } ] },
  '/user/score?phone=2348031234567': { ok: true,
    user: { phone: '2348031234567', score: 340, streak: 7, premium: false },
    progress: { answeredToday: 9, dailyLimit: 20, dailyRemaining: 11 } },
  '/leaderboard?limit=50&phone=2348031234567': { ok: true, leaderboard: [
    { position: 1, medal: '🥇', name: 'Zainab Bello', score: 1980, streak: 32, premium: true },
    { position: 2, medal: '🥈', name: 'Emeka Nwosu', score: 1840, streak: 21, premium: true },
    { position: 3, medal: '🥉', name: 'Tolulope Adeyemi', score: 1712, streak: 18, premium: false },
    { position: 4, medal: null, name: 'Fatima Yusuf', score: 1588, streak: 14, premium: true },
    { position: 5, medal: null, name: 'Obinna Okafor', score: 1402, streak: 11, premium: false },
    { position: 6, medal: null, name: 'Aisha Mohammed', score: 1120, streak: 8, premium: false },
    { position: 7, medal: null, name: 'David Eze', score: 890, streak: 6, premium: false },
    { position: 8, medal: null, name: 'Chidi Eze', score: 340, streak: 7, premium: false } ],
    you: { position: 8, totalPlayers: 216 } },
  '/mock/history?phone=2348031234567': { ok: true, mocks: [
    { subject: 'English, Physics, Chemistry, Biology', total: 40, score: 248, percent: 62, finishedAt: '2026-12-01T10:00:00Z' },
    { subject: 'English, Mathematics, Physics, Chemistry', total: 40, score: 212, percent: 53, finishedAt: '2026-11-24T16:30:00Z' } ] },
};

async function render(file, { theme = 'light', imgSrc = null } = {}) {
  const html = fs.readFileSync(path.join(PUBLIC, file), 'utf8');
  const css = fs.readFileSync(path.join(PUBLIC, 'css/app.css'), 'utf8');
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(e.message));

  const dom = new JSDOM(html, {
    url: 'http://localhost:3000/' + file.replace('.html', '').replace('index', ''),
    runScripts: 'outside-only', virtualConsole: vc, pretendToBeVisual: true,
  });
  const w = dom.window;

  // deterministic: no system-preference surprises inside the snapshot
  w.localStorage.setItem('aceutme.theme', theme);
  w.document.documentElement.setAttribute('data-theme', theme);

  w.fetch = async (url) => {
    const c = String(url).replace(/^https?:\/\/[^/]+/, '');
    const base = c.split('?')[0];
    let fx = FIXTURES[c] || FIXTURES[base] || { ok: true };
    // match by path when query differs
    if (!FIXTURES[c]) {
      for (const k of Object.keys(FIXTURES)) if (k.split('?')[0] === base) { fx = FIXTURES[k]; break; }
    }
    return { ok: true, status: 200, json: async () => fx, headers: { get: () => 'application/json' } };
  };
  w.scrollTo = () => {};
  w.confirm = () => true;
  w.prompt = () => 'DELETE';
  if (!w.matchMedia) w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });

  for (const s of w.document.querySelectorAll('script[src], script:not([src])')) {
    let code;
    if (s.src) {
      const p = s.src.replace('http://localhost:3000', '');
      const fp = path.join(PUBLIC, p);
      if (fs.existsSync(fp)) code = fs.readFileSync(fp, 'utf8'); else continue;
    } else { code = s.textContent; if (!code.trim()) continue; }
    try { w.eval(code); } catch (e) { errors.push(e.message); }
  }
  for (let i = 0; i < 14; i++) await new Promise((r) => setTimeout(r, 100));
  // app.js boots from localStorage, so re-assert the theme for this snapshot
  w.localStorage.setItem('aceutme.theme', theme);
  if (w.Ace) w.Ace.applyTheme(theme);
  w.document.documentElement.setAttribute('data-theme', theme);

  // swap the CDN diagram for an inline SVG so the snapshot is self-contained
  if (imgSrc) {
    w.document.querySelectorAll('.q-figure img, img[src*="myschool"]').forEach((img) => {
      img.src = imgSrc; img.removeAttribute('loading');
    });
  }

  const bodyHTML = w.document.body.innerHTML;
  const head = `
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>${css}</style>`;
  const snap = `<!DOCTYPE html><html lang="en"${theme === 'dark' ? ' data-theme="dark"' : ''}>
<head>${head}</head><body class="snapshot">${bodyHTML}</body></html>`;

  w.close();
  return { snap, errors };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });

  const pages = [
    ['index.html', 'index'], ['login.html', 'login'], ['signup.html', 'signup'],
    ['practice.html', 'practice'], ['dashboard.html', 'dashboard'], ['mock.html', 'mock'],
    ['leaderboard.html', 'leaderboard'], ['upgrade.html', 'upgrade'], ['settings.html', 'settings'],
  ];

  const gallery = [];
  for (const [file, name] of pages) {
    const light = await render(file, { theme: 'light' });
    const dark = await render(file, { theme: 'dark' });
    fs.writeFileSync(path.join(OUT, name + '-light.html'), light.snap);
    fs.writeFileSync(path.join(OUT, name + '-dark.html'), dark.snap);
    console.log(`${(light.errors.length || dark.errors.length) ? '✗' : '✓'} ${name.padEnd(12)} light ${light.snap.length}b dark ${dark.snap.length}b` +
      (light.errors.length ? ' ERR:' + light.errors[0] : ''));
    gallery.push({ name, file });
  }

  // index page that frames every snapshot
  const cards = gallery.map((g) => `
    <section>
      <h2>${g.name}</h2>
      <div class="pair">
        <figure><figcaption>Light</figcaption>
          <iframe src="${g.name}-light.html" loading="lazy"></iframe></figure>
        <figure><figcaption>Dark</figcaption>
          <iframe src="${g.name}-dark.html" loading="lazy"></iframe></figure>
      </div>
    </section>`).join('');

  fs.writeFileSync(path.join(OUT, 'index.html'), `<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><title>AceUTME — design preview</title>
<style>
  body { margin:0; background:#0b1512; color:#e8f0ec; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; padding:28px; }
  h1 { margin:0 0 6px; font-size:26px; letter-spacing:-.02em; }
  p.sub { color:#8fb3a3; margin:0 0 28px; font-size:14px; }
  section { margin-bottom:36px; }
  h2 { font-size:14px; text-transform:uppercase; letter-spacing:.1em; color:#7bd4a5; margin:0 0 10px; }
  .pair { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
  @media (max-width:1000px){ .pair{grid-template-columns:1fr;} }
  figure { margin:0; }
  figcaption { font-size:11px; text-transform:uppercase; letter-spacing:.08em; color:#7d9c90; margin-bottom:6px; }
  iframe { width:100%; height:640px; border:1px solid #1d332b; border-radius:14px; background:#fff; }
</style></head><body>
<h1>AceUTME — design preview</h1>
<p class="sub">Every page rendered from real component code with representative data, in both themes.</p>
${cards}
</body></html>`);

  console.log('\nwrote preview/index.html +', gallery.length * 2, 'snapshots');
})();
