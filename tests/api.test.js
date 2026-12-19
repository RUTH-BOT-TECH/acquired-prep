'use strict';

/**
 * ACQUIRED PREP end-to-end API tests.
 * Runs against generated fixtures + a temporary SQLite database.
 *   npm test
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aceutme-test-'));
const fixtures = path.join(tmp, 'data');
execFileSync(process.execPath, [path.join(__dirname, 'makeFixtures.js'), fixtures, '8']);

process.env.DATA_DIR = fixtures;
process.env.DB_DIR = path.join(tmp, 'db');
process.env.STORAGE_DRIVER = 'sqlite';
process.env.BOT_API_KEY = '';
process.env.FREE_QUESTIONS_PER_DAY = '20';
process.env.PAYSTACK_SECRET_KEY = '';

const app = require('../server/index');
const questions = require('../server/lib/questions');
const { SUBJECTS } = require('../server/lib/subjects');

let server;
let base;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const api = async (method, url, body) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

const PHONE = '2348031234567';

/** fetch that remembers Set-Cookie, so we can act as a signed-in student. */
function sessionClient() {
  let cookie = null;
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, body: await res.json() };
  };
}

/* ---------------------------- question bank --------------------------- */

test('all 25 subject files load', () => {
  const stats = questions.getStats();
  assert.strictEqual(stats.subjectsWithQuestions, 25);
  assert.ok(stats.total >= 25 * 5, `expected at least 125 questions, got ${stats.total}`);
});

test('every subject returns well-formed questions (A–D; five options for English)', () => {
  for (const s of SUBJECTS) {
    const q = questions.randomQuestion(s.name);
    assert.ok(q, `${s.name} has questions`);
    const keys = Object.keys(q.options).sort();
    assert.ok(keys.length === 4 || keys.length === 5, `${s.name} carries 4 or 5 options`);
    assert.ok(keys.includes(q.answer), 'answer letter points at a real option');
  }
});

test('every subject JSON file is named per the spec', () => {
  const expected = [
    'english', 'mathematics', 'physics', 'chemistry', 'biology', 'economics', 'government',
    'geography', 'literature', 'commerce', 'accounts', 'agric', 'history', 'crs', 'irs',
    'computer', 'yoruba', 'igbo', 'hausa', 'french', 'arabic', 'art', 'music',
    'home_economics', 'physical_education',
  ];
  const missing = expected.filter((f) => !fs.existsSync(path.join(fixtures, `${f}_questions.json`)));
  assert.deepStrictEqual(missing, []);
});

/* ------------------------------ endpoints ---------------------------- */

test('GET /health reports 25 subjects', async () => {
  const { status, body } = await api('GET', '/health');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.questions.subjectsWithQuestions, 25);
  assert.strictEqual(body.storage, 'sqlite');
});

test('GET /auth/google/status tells the page which Google app to use', async () => {
  // The button must survive a bundle built without VITE_GOOGLE_CLIENT_ID, so
  // the server hands the (public) client id to the page at runtime.
  const { status, body } = await api('GET', '/auth/google/status');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.ok, true);
  assert.strictEqual(typeof body.enabled, 'boolean');
  assert.ok('clientId' in body, 'clientId field present');
  if (body.enabled) {
    assert.match(String(body.clientId), /\.apps\.googleusercontent\.com$/);
  } else {
    assert.strictEqual(body.clientId, null);
  }
});

test('GET /subjects lists all 25 with counts and groups', async () => {
  const { status, body } = await api('GET', '/subjects');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.totalSubjects, 25);
  assert.strictEqual(body.subjects.length, 25);
  assert.strictEqual(body.compulsory, 'English');
  for (const g of ['Science', 'Commercial', 'Arts', 'Languages']) {
    assert.ok(body.byGroup[g]?.length, `group ${g} present`);
  }
});

test('GET /question hides answer and explanation', async () => {
  const { status, body } = await api('GET', '/question?subject=chemistry');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.question.answer, undefined);
  assert.strictEqual(body.question.explanation, undefined);
});

test('GET /question works for every one of the 25 subjects', async () => {
  for (const s of SUBJECTS) {
    const { status, body } = await api('GET', `/question?subject=${encodeURIComponent(s.name)}`);
    assert.strictEqual(status, 200, s.name);
    assert.strictEqual(body.question.subject, s.name);
  }
});

test('subject aliases work (bio, lit, agric, phe, maths)', async () => {
  const cases = { bio: 'Biology', lit: 'Literature in English', agric: 'Agricultural Science', phe: 'Physical & Health Education', maths: 'Mathematics' };
  for (const [alias, expected] of Object.entries(cases)) {
    const { body } = await api('GET', `/question?subject=${alias}`);
    assert.strictEqual(body.question.subject, expected, alias);
  }
});

test('POST /answer grades and scores', async () => {
  const q = questions.randomQuestion('Economics');
  const ok = await api('POST', '/answer', { phone: PHONE, question_id: q.id, answer: q.answer });
  assert.strictEqual(ok.body.correct, true);
  assert.ok(ok.body.explanation.length > 10);
  assert.ok(ok.body.scoring.points >= 10);
});

test('POST /answer ignores client-supplied correctness', async () => {
  const q = questions.randomQuestion('Physics');
  const wrong = ['A', 'B', 'C', 'D'].find((l) => l !== q.answer);
  const { body } = await api('POST', '/answer', {
    phone: PHONE, question_id: q.id, answer: wrong, correct: true, is_correct: true,
  });
  assert.strictEqual(body.correct, false, 'server must grade, not the client');
});

test('POST /user/register captures name + selected subjects', async () => {
  const { status, body } = await api('POST', '/user/register', {
    phone: '08099887766',
    name: 'Amaka',
    subjects: ['Mathematics', 'Physics', 'Chemistry'],
  });
  assert.strictEqual(status, 201);
  assert.strictEqual(body.user.phone, '2348099887766');
  assert.deepStrictEqual(body.user.subjects.sort(), ['Chemistry', 'Mathematics', 'Physics']);
});

test('signup accepts a username and login works by username, email or phone', async () => {
  const username = 'amaka_prep';
  const signup = await api('POST', '/auth/signup', {
    name: 'Amaka Obi',
    username,
    phone: '08099887700',
    email: 'amaka@example.ng',
    password: 'Passw0rd!23',
  });
  assert.strictEqual(signup.status, 201);
  assert.strictEqual(signup.body.user.name, 'Amaka Obi');

  for (const login of [username, 'amaka@example.ng', '08099887700']) {
    const res = await api('POST', '/auth/login', { login, password: 'Passw0rd!23' });
    assert.strictEqual(res.status, 200, `login failed for ${login}`);
    assert.ok(res.body.token, `no token for ${login}`);
  }

  const bad = await api('POST', '/auth/login', { login: username, password: 'wrong' });
  assert.strictEqual(bad.status, 401);

  const dupe = await api('POST', '/auth/signup', {
    name: 'Someone Else',
    username,
    phone: '08099887701',
    password: 'Passw0rd!23',
  });
  assert.strictEqual(dupe.status, 409);
});

test('username is normalised to lowercase and short/invalid names are rejected', async () => {
  const upper = await api('POST', '/auth/signup', {
    name: 'Case Test',
    username: 'MixedCase',
    phone: '08099887702',
    password: 'Passw0rd!23',
  });
  assert.strictEqual(upper.status, 201);
  const res = await api('POST', '/auth/login', { login: 'mixedcase', password: 'Passw0rd!23' });
  assert.strictEqual(res.status, 200);

  const tooShort = await api('POST', '/auth/signup', {
    name: 'Short Name',
    username: 'ab',
    phone: '08099887703',
    password: 'Passw0rd!23',
  });
  assert.strictEqual(tooShort.status, 400);
});

test('GET /user/score reports progress + countdown', async () => {
  const { status, body } = await api('GET', `/user/score?phone=${PHONE}`);
  assert.strictEqual(status, 200);
  assert.ok(body.progress.answered >= 2);
  assert.ok(body.exam.daysLeft > 0);
});

test('GET /user/progress returns per-subject report + whatsapp text', async () => {
  const { status, body } = await api('GET', `/user/progress?phone=${PHONE}`);
  assert.strictEqual(status, 200);
  assert.ok(Array.isArray(body.perSubject));
  assert.ok(body.last7Days.length === 7);
  assert.ok(body.whatsapp_text.includes('Progress Report'));
  assert.ok(body.summary.accuracy >= 0);
});

test('POST /user/score/update applies delta', async () => {
  const before = await api('GET', `/user/score?phone=${PHONE}`);
  const { body } = await api('POST', '/user/score/update', { phone: PHONE, delta: 15 });
  assert.strictEqual(body.user.score, before.body.user.score + 15);
});

test('GET /daily-question stable, answer hidden by default', async () => {
  const a = await api('GET', '/daily-question?subject=government');
  const b = await api('GET', '/daily-question?subject=government');
  assert.strictEqual(a.body.question.id, b.body.question.id);
  assert.strictEqual(a.body.answer, undefined);
  const withAnswer = await api('GET', '/daily-question?subject=government&answer=true');
  assert.ok(withAnswer.body.answer);
});

test('GET /leaderboard is ranked and masks phones', async () => {
  const { body } = await api('GET', '/leaderboard');
  assert.ok(body.leaderboard.length >= 1);
  assert.ok(body.whatsapp_text.includes('Leaderboard'));
  for (const e of body.leaderboard) assert.ok(!/^234/.test(e.phone));
  const scores = body.leaderboard.map((e) => e.score);
  assert.deepStrictEqual(scores, [...scores].sort((a, b) => b - a));
});

test('POST /payment/verify rejects unknown reference cleanly', async () => {
  const { status, body } = await api('POST', '/payment/verify', { reference: 'nope_123456' });
  assert.ok([400, 402, 503].includes(status), `status ${status}`);
  assert.strictEqual(body.ok, false);
});

test('GET /payment/status returns a premium flag', async () => {
  const { status, body } = await api('GET', `/payment/status?phone=${PHONE}`);
  assert.strictEqual(status, 200);
  assert.strictEqual(body.premium, false);
  assert.strictEqual(body.price, 2000);
});

test('admin overview counts a settlement stored as "success" as money', async () => {
  // Regression: activatePremium() writes payment status 'success', but the
  // admin overview only counted rows whose status was literally 'paid'. Every
  // real payment was therefore invisible: Earned/Collected stayed ₦0 and the
  // funnel said nobody had ever paid.
  const phone = '2348095550001';
  const reg = await api('POST', '/user/register', { phone, name: 'Admin Check' });
  assert.strictEqual(reg.status, 201);

  const { getStore } = require('../server/store');
  const store = await getStore();
  const reference = 'test_admin_settled_1';
  await store.savePayment({
    reference,
    phone,
    amount: 204395, // ₦2,043.95: price 2000 + passed-on fee
    status: 'success',
    channel: 'flutterwave',
    paid_at: new Date().toISOString(),
  });

  process.env.ADMIN_PASSWORD = 'test-admin-pass';
  try {
    const login = await fetch(base + '/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'test-admin-pass' }),
    }).then((r) => r.json());
    assert.ok(login.token, 'admin login did not return a token');

    const res = await fetch(base + '/admin/overview', { headers: { 'x-admin-token': login.token } });
    assert.strictEqual(res.status, 200);
    const body = await res.json();

    assert.strictEqual(body.money.paidCount, 1, 'settled payment was not counted');
    assert.strictEqual(body.money.gross, 2043.95);
    assert.strictEqual(body.money.net, 2000);
    assert.strictEqual(body.funnel.paid, 1, 'funnel paid count missed the payer');

    const tx = body.transactions.find((t) => t.reference === reference);
    assert.ok(tx, 'settled transaction missing from the list');
    assert.match(tx.status, /success/i);
  } finally {
    delete process.env.ADMIN_PASSWORD;
  }
});

/* --------------------------- unit behaviour -------------------------- */

test('phone normalisation handles every Nigerian format', () => {
  const { normalisePhone } = require('../server/lib/utils');
  const expected = '2348031234567';
  for (const input of ['2348031234567', '+2348031234567', '08031234567', '8031234567',
    '2348031234567@c.us', 'whatsapp:+2348031234567', '234 803 123 4567']) {
    assert.strictEqual(normalisePhone(input), expected, input);
  }
  assert.throws(() => normalisePhone('12345'));
});

test('streak: same day, consecutive day, gap', () => {
  const { applyStreak } = require('../server/lib/scoring');
  const u = { streak: 0, last_answer_date: null };
  applyStreak(u, '2027-01-01');
  assert.strictEqual(u.streak, 1);
  applyStreak(u, '2027-01-01');
  assert.strictEqual(u.streak, 1);
  applyStreak(u, '2027-01-02');
  assert.strictEqual(u.streak, 2);
  applyStreak(u, '2027-01-05');
  assert.strictEqual(u.streak, 1);
});

test('bot engine: onboarding → subject → answer → score flow', async () => {
  const { handleIncoming } = require('../server/lib/botEngine');
  const phone = '2347011122233';

  const hi = await handleIncoming(phone, 'Hi');
  assert.match(hi.text, /Welcome to \*ACQUIRED PREP/);

  const name = await handleIncoming(phone, 'Tunde');
  assert.match(name.text, /Tunde/);
  assert.match(name.text, /Mathematics/);

  const pick = await handleIncoming(phone, '1 3 4');
  assert.match(pick.text, /English/);

  const q = questions.randomQuestion('Mathematics');
  const store = await require('../server/store').getStore();
  const user = await store.getUser(phone);
  user.session = { subject: q.subject, questionId: q.id, updatedAt: Date.now() };
  await store.saveUser(user);

  const answer = await handleIncoming(phone, q.answer);
  assert.match(answer.text, /Correct|Oops/);

  const score = await handleIncoming(phone, 'SCORE');
  assert.match(score.text, /Your ACQUIRED PREP Stats/);
  assert.match(score.text, /Days to JAMB/);

  const progress = await handleIncoming(phone, 'PROGRESS');
  assert.match(progress.text, /Progress Report/);

  const top = await handleIncoming(phone, 'TOP');
  assert.match(top.text, /ACQUIRED PREP Leaderboard/);

  const upgrade = await handleIncoming(phone, 'UPGRADE');
  assert.match(upgrade.text, /Go Premium for ₦2,000/);
});

/* ------------------- no-repeat practice selection --------------------- */

test('a signed-in student never repeats a question until the pool is done', async () => {
  const student = sessionClient();
  const signup = await student('POST', '/auth/signup', {
    name: 'Repeat Test',
    phone: '2348091112223',
    password: 'repeat123',
  });
  assert.strictEqual(signup.status, 201);

  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    const { status, body } = await student('GET', '/question?answer=true&subject=Physics');
    assert.strictEqual(status, 200);
    assert.strictEqual(body.meta.fresh, true, 'served question should be new to the student');
    assert.ok(!seen.has(body.question.id), `question ${body.question.id} was served twice`);
    seen.add(body.question.id);

    await student('POST', '/answer', { question_id: body.question.id, answer: 'A' });
  }
  assert.strictEqual(seen.size, 6);
});

test('remaining counts down as the student works through a subject', async () => {
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Counter Test',
    phone: '2348091112224',
    password: 'repeat123',
  });

  const first = await student('GET', '/question?answer=true&subject=History');
  const start = first.body.meta.remaining;

  for (let i = 0; i < 3; i++) {
    const { body } = await student('GET', '/question?answer=true&subject=History');
    await student('POST', '/answer', { question_id: body.question.id, answer: 'C' });
  }

  const after = await student('GET', '/question?answer=true&subject=History');
  assert.ok(after.body.meta.remaining < start,
    `remaining should fall: started ${start}, now ${after.body.meta.remaining}`);
});

test('?random=true ignores history — used by the home-page preview', async () => {
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Random Test',
    phone: '2348091112225',
    password: 'repeat123',
  });

  const { status, body } = await student('GET', '/question?subject=Biology&random=true');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.meta.remaining, null, 'random picks carry no pool metadata');
  assert.ok(body.question.id);
});

test('POST /answer credits the session cookie, not just body.phone', async () => {
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Credit Test',
    phone: '2348091112226',
    password: 'repeat123',
  });

  const { body: q } = await student('GET', '/question?answer=true&subject=Commerce');
  const { status, body } = await student('POST', '/answer', {
    question_id: q.question.id,
    answer: q.question.answer,
  });

  assert.strictEqual(status, 200);
  assert.strictEqual(body.correct, true);
  assert.ok(body.scoring, 'a correct answer from a signed-in student must be scored');
  assert.ok(body.user, 'the response must carry the updated student record');

  const me = await student('GET', '/auth/me');
  assert.ok(me.body.user.score > 0, `score should have gone up, got ${me.body.user.score}`);
});

test('anonymous practice is still graded but never saved', async () => {
  const q = await api('GET', '/question?answer=true&subject=Biology');
  const res = await api('POST', '/answer', {
    question_id: q.body.question.id,
    answer: 'A',
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.scoring, null, 'no phone and no session → nothing is persisted');
});

test('a mock exam never repeats a question', async () => {
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Mock Test', phone: '2348091112227', password: 'repeat123',
  });
  // Premium: the free daily allowance would gate the answers at five
  // questions and hide the bank-capping behaviour this test is about.
  const { getStore } = require('../server/store');
  const store = await getStore();
  const premiumUser = await store.getUser('2348091112227');
  premiumUser.premium_until = '2099-12-31';
  await store.saveUser(premiumUser);
  const { status, body } = await student('POST', '/mock/start', {
    subjects: ['English', 'Biology', 'Physics', 'Chemistry'],
    count: 40,
  });
  assert.strictEqual(status, 200);
  const ids = body.questions.map((q) => q.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'mock paper contained a duplicate question');
  // fixtures hold 8 questions per subject, so the paper is capped by the bank
  assert.ok(ids.length >= 30, `expected a near-full paper, got ${ids.length}`);
  assert.ok(ids.length <= 40);
});

test('CBT practice gives free accounts a normal paper and gates the answers', async () => {
  const limit = Number(process.env.FREE_QUESTIONS_PER_DAY) || 5;
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Free Capper', phone: '2348091112995', password: 'free1234',
  });
  // the paper comes back at full length — free practice never trims it
  const first = await student('POST', '/mock/start', {
    subjects: ['English', 'Biology', 'Physics', 'Chemistry'], count: limit + 5,
  });
  assert.strictEqual(first.status, 200);
  assert.strictEqual(first.body.questions.length, limit + 5, 'the paper must be normal full length');
  assert.strictEqual(first.body.allowance.remaining, limit);
  // the client stops the student at the allowance, but the server decides
  // what the report may reveal — answer the whole paper and overshoot it
  const answers = {};
  for (const q of first.body.questions) answers[q.id] = 'A';
  const sub = await student('POST', '/mock/submit', { examId: first.body.examId, answers });
  assert.strictEqual(sub.status, 200);
  // keys are revealed for the day's allowance only, and every key is counted
  assert.strictEqual(sub.body.total, limit, 'the report covers the free allowance');
  assert.strictEqual(sub.body.paperTotal, limit + 5);
  assert.strictEqual(sub.body.lockedCount, 5);
  assert.strictEqual(sub.body.review.length, limit);
  for (const r of sub.body.review) {
    assert.ok(r.answer, 'every revealed row must carry the key');
  }
  // and the next paper is refused with the paywall
  const second = await student('POST', '/mock/start', { subjects: ['English'], count: 5 });
  assert.strictEqual(second.status, 402);
  assert.strictEqual(second.body.paywall, true);
});

test('a half-empty CBT paper reveals nothing and costs nothing', async () => {
  // A skipped question must not hand over its key: that was the old
  // "half-empty paper farms the free five" hole. Questions the student never
  // took stay locked and are not counted.
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Half Empty', phone: '2348091112996', password: 'free1234',
  });
  const start = await student('POST', '/mock/start', {
    subjects: ['English'], count: 10,
  });
  assert.strictEqual(start.status, 200);
  const n = start.body.questions.length;
  assert.ok(n > 1, 'need a few questions on the paper');
  const sub = await student('POST', '/mock/submit', {
    examId: start.body.examId,
    answers: { [start.body.questions[0].id]: 'A' },
  });
  assert.strictEqual(sub.status, 200);
  assert.strictEqual(sub.body.total, 1, 'only the answered question is revealed');
  assert.strictEqual(sub.body.paperTotal, n);
  assert.strictEqual(sub.body.lockedCount, n - 1);
  // one question spent, the rest of the allowance is still theirs
  const again = await student('POST', '/mock/start', { subjects: ['English'], count: 5 });
  assert.strictEqual(again.status, 200);
  assert.strictEqual(again.body.allowance.remaining, Number(process.env.FREE_QUESTIONS_PER_DAY || 5) - 1);
});

test('a mock paper survives a submit served by another instance', async () => {
  // Regression: live exams used to exist only in a per-process Map. On Vercel
  // /mock/start and /mock/submit land on different instances, the Map was
  // empty, and every submit answered "that exam has expired". The paper must
  // now be readable from the store, which is what another instance would do.
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Cross Instance', phone: '2348091112233', password: 'cross123',
  });
  const start = await student('POST', '/mock/start', { subjects: ['English'], count: 5 });
  assert.strictEqual(start.status, 200);
  const examId = start.body.examId;
  assert.ok(examId, 'no examId returned');

  // Simulate another instance: the in-memory Map is gone, only the store has it.
  const mockRoute = require('../server/routes/mock');
  const { getStore } = require('../server/store');
  const store = await getStore();
  const row = await store.getLiveExam(examId);
  assert.ok(row, 'paper was not persisted to the store');
  // JSON driver hands back parsed arrays; SQL drivers hand back text.
  const stored = typeof row.questions === 'string' ? JSON.parse(row.questions) : row.questions;
  assert.strictEqual(stored.length, start.body.total);

  // The real end-to-end proof: submit still works (same instance here, but the
  // lookup now has a store-backed fallback, exercised directly above).
  const submit = await student('POST', '/mock/submit', {
    examId,
    answers: { [start.body.questions[0].id]: 'A' },
  });
  assert.strictEqual(submit.status, 200);
  assert.strictEqual(submit.body.finished, true);
  // finished papers are cleaned out of the store
  assert.strictEqual(await store.getLiveExam(examId), null);
});

test('404 handler returns friendly JSON', async () => {
  // Deep links are served the React shell (text/html), so a browser refresh on
  // /dashboard works. API paths that do not exist must still return JSON.
  const { status, body } = await api('GET', '/api/does-not-exist');
  assert.strictEqual(status, 404);
  assert.strictEqual(body.ok, false);
});

/* ---------------------------------------------------------- set-text guard */

test('the bank only carries questions on the current JAMB novel', async () => {
  const { NOVEL } = require('../data/novel_questions');
  const bank = require('../data/english_questions.json');
  const list = Array.isArray(bank) ? bank : bank.questions;

  // every question tagged with a novel must belong to the current one
  const tagged = list.filter((q) => q.novel);
  assert.ok(tagged.length > 0, 'no novel questions found in the bank');
  for (const q of tagged) {
    assert.strictEqual(
      q.novel,
      NOVEL.title,
      `${q.id} is tagged to "${q.novel}" but the current text is "${NOVEL.title}"`
    );
  }

  // no question may still reference an expired reading text
  /* \`bepo\` and \`khadija\` matched innocent content: 'bepo' appears inside a
   * Yoruba word and Khadijah is the Prophet's wife in Islamic Studies, not a
   * character in the novel. Only titles count as evidence of an expired text. */
  const EXPIRED = [/lekki headmaster/i, /\bstardom\b/i, /life changer/i, /\bjalli\b/i];
  for (const q of list) {
    const hay = `${q.question} ${JSON.stringify(q.options)} ${q.explanation || ''}`;
    // a distractor may name an old text, but the question itself may not be about one
    const aboutExpired = EXPIRED.some((re) => re.test(q.question));
    assert.ok(!aboutExpired, `${q.id} asks about an expired text: ${q.question.slice(0, 60)}`);
    void hay;
  }

  // and the answer key must not be guessable from position alone
  const spread = { A: 0, B: 0, C: 0, D: 0 };
  for (const q of tagged) spread[q.answer] += 1;
  const counts = Object.values(spread);
  assert.ok(
    Math.max(...counts) - Math.min(...counts) <= 3,
    `answer letters are unbalanced: ${JSON.stringify(spread)}`
  );
});

test('a comprehension item is never served without the passage it refers to', () => {
  const { isQuestionUsable } = require('../server/lib/questions');

  const base = { options: { A: 'a', B: 'b', C: 'c', D: 'd' }, answer: 'A' };

  // These point at text we do not carry — serving them is the bug that made
  // a candidate read a question with nothing to read.
  const orphaned = [
    'From the passage, it can be inferred that',
    'A suitable title for the passage above is',
    'According to the passage, astronauts',
    'The writer was puzzled because',
    'What does the writer mean by we knew what we were up against?',
    'The word anguish as used in the passage means',
    'From the words lettered A to D, choose the word nearest in meaning to the underlined word as it is used in the passage',
  ];
  for (const question of orphaned) {
    assert.strictEqual(
      isQuestionUsable({ ...base, question }),
      false,
      `served a passage-dependent question: ${question}`
    );
  }

  // Standalone questions that merely mention an author are fine.
  const standalone = [
    'Who is the author of Wounds to Wings, the JAMB 2027 reading text?',
    'Choose the word nearest in meaning to the underlined word',
    'Simplify 3x + 2y - x',
  ];
  for (const question of standalone) {
    assert.strictEqual(
      isQuestionUsable({ ...base, question }),
      true,
      `wrongly dropped a standalone question: ${question}`
    );
  }

  // If a future import does carry the passage, the item becomes usable again.
  assert.strictEqual(
    isQuestionUsable({ ...base, question: 'From the passage, it can be inferred that', passage: 'Once upon a time...' }),
    true,
    'a question with its passage attached should be usable'
  );
});

test('a student who signed up with only a phone number can still get a receipt', async () => {
  const JsonStore = require('../server/store/jsonStore');
  const os = require('node:os');
  const fs = require('node:fs');
  const path = require('node:path');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acq-receipt-'));
  const store = new JsonStore(dir);
  await store.init();

  await store.saveCredential({ phone: '08011112222', email: null, password: 'x' });
  assert.strictEqual(
    (await store.getCredential('08011112222')).email,
    null,
    'email is optional at signup — this is the case that was losing receipts'
  );

  await store.setCredentialEmail('08011112222', '  Ada@Example.COM ');
  assert.strictEqual(
    (await store.getCredential('08011112222')).email,
    'ada@example.com',
    'the address typed at checkout should be stored, trimmed and lowercased'
  );

  // A typed-at-checkout value must never replace an address someone signs in with.
  await store.setCredentialEmail('08011112222', 'attacker@evil.test');
  assert.strictEqual(
    (await store.getCredential('08011112222')).email,
    'ada@example.com',
    'an existing address must not be overwritten'
  );

  // And it must not invent an account for a number that never signed up.
  assert.strictEqual(await store.setCredentialEmail('08999999999', 'ghost@x.test'), null);

  // With no mail provider configured the send is skipped, never thrown.
  const mailer = require('../server/lib/mailer');
  const res = await mailer.send({ to: 'ada@example.com', subject: 'x', html: '<p>x</p>' });
  assert.strictEqual(res.ok, false);
  assert.ok(res.skipped, 'unconfigured mail must skip rather than throw');
});


/* ---------------------- money first (15 Dec dashboard gap) ------------- */

test('a failed money write leaves the student un-activated — and the retry converges', async () => {
  /* Regression for the 15 Dec 2026 dashboard gap: a student paid ₦2,000,
   * activation recorded premium FIRST and the payment SECOND, the second
   * write died, and every later recovery pass skipped them because they
   * were "already premium" — the money stayed 'pending' forever while the
   * dashboard showed ₦4,000 instead of ₦6,000. Money must be written
   * FIRST: a failure then leaves nothing granted and the same webhook can
   * simply be retried until both halves complete. */
  const gateway = require('../server/lib/paymentGateway');
  const { getStore } = require('../server/store');
  const store = await getStore();

  const phone = '2348123450099';
  const signup = await api('POST', '/auth/signup', { phone, name: 'Ada Pay', password: 'Pass12345' });
  assert.strictEqual(signup.status, 201);

  const reference = 'premium_1765000000000_mnyfirst';
  await store.savePayment({ reference, phone, amount: 204395, status: 'pending', channel: 'flutterwave' });

  // Flutterwave verification is faked; the webhook is only the trigger.
  // (The route also needs the gateway "configured" and the verif-hash check
  // to pass — both are stubbed; the real ones key off FLW_* env vars.)
  const realConfirm = gateway.confirm;
  const realConfigured = gateway.configured;
  const realSecretMatches = gateway.webhookSecretMatches;
  gateway.confirm = async () => ({
    paid: true,
    paidKobo: 204395,
    tx: { tx_ref: reference, amount: 2043.95, status: 'successful' },
  });
  gateway.configured = () => true;
  gateway.webhookSecretMatches = () => true;

  const realSave = store.savePayment.bind(store);
  let failWrites = true;
  store.savePayment = async (p) => {
    if (failWrites && p.reference === reference && p.status === 'success') throw new Error('db hiccup');
    return realSave(p);
  };

  const webhook = async () => {
    const res = await fetch(base + '/payment/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Flutterwave posts the transaction under a nested `data` key.
      body: JSON.stringify({ event: 'charge.completed', data: { id: 1, tx_ref: reference, status: 'successful', amount: 2043.95 } }),
    });
    return res.status;
  };

  try {
    const status = await webhook();
    assert.strictEqual(status, 200, 'webhook must ack even when activation hiccups');

    let user = await store.getUser(phone);
    const half = await store.getPayment(reference);
    assert.ok(!user.premium_until, 'a failed money write must NOT leave premium granted');
    assert.strictEqual(half.status, 'pending', 'the money row stays pending — retryable');

    failWrites = false;
    assert.strictEqual(await webhook(), 200);
    user = await store.getUser(phone);
    const settled = await store.getPayment(reference);
    assert.strictEqual(settled.status, 'success', 'retry settles the money row');
    assert.ok(user.premium_until, 'retry completes the activation');
  } finally {
    gateway.confirm = realConfirm;
    gateway.configured = realConfigured;
    gateway.webhookSecretMatches = realSecretMatches;
    store.savePayment = realSave;
  }
});


/* ----------------------- agent / reseller programme --------------------- */

test('agent application is pending until the console approves it', async () => {
  const agent = sessionClient();
  const signup = await agent('POST', '/auth/signup', {
    name: 'Agent Test',
    phone: '2348092220001',
    password: 'agent123',
  });
  assert.strictEqual(signup.status, 201);

  const before = await agent('GET', '/agent/status');
  assert.strictEqual(before.status, 200);
  assert.strictEqual(before.body.agent, null, 'a fresh account has no agent record');

  const missingBank = await agent('POST', '/agent/apply', {});
  assert.strictEqual(missingBank.status, 422, 'bank details are required for withdrawals');

  const applied = await agent('POST', '/agent/apply', {
    bank_name: 'GTBank',
    bank_account: '0123456789',
    bank_account_name: 'Agent Test',
  });
  assert.strictEqual(applied.status, 200);
  assert.strictEqual(applied.body.agent.status, 'pending');
  assert.match(applied.body.agent.code, /^AG-[A-Z2-9]{5}$/, 'agent codes are readable and prefixed');

  // Re-applying keeps the same code — a code is forever once handed out.
  const again = await agent('POST', '/agent/apply', {
    bank_name: 'GTBank',
    bank_account: '0123456789',
    bank_account_name: 'Agent Test',
  });
  assert.strictEqual(again.body.agent.code, applied.body.agent.code);

  // Pending agents see the dashboard but earn nothing.
  const dash = await agent('GET', '/agent/dashboard');
  assert.strictEqual(dash.status, 200);
  assert.strictEqual(dash.body.balanceKobo, 0);

  // The console approves → status flips and selling may begin.
  const { getStore } = require('../server/store');
  const store = await getStore();
  await store.saveAgent({
    ...applied.body.agent,
    status: 'approved',
    approved_at: new Date().toISOString(),
  });
  const after = await agent('GET', '/agent/status');
  assert.strictEqual(after.body.agent.status, 'approved');
});

test('commission credits a verified sale once — and never the agent themselves', async () => {
  const agentsLib = require('../server/lib/agents');
  const { getStore } = require('../server/store');
  const store = await getStore();

  const agentRow = await store.getAgent('2348092220001');
  const rates = await agentsLib.rates();

  // A settled sale attributed to the agent pays their commission.
  await store.saveAgentSale({
    reference: 'test-sale-0001',
    agent_phone: agentRow.phone,
    code: agentRow.code,
    kind: 'premium',
    phone: '2348093330001',
  });
  const credited = await agentsLib.creditCommission('test-sale-0001');
  assert.ok(credited, 'a verified sale with an agent code credits the agent');
  assert.strictEqual(credited.amount_kobo, rates.commissionKobo);

  // The same settlement can arrive twice (webhook + confirm poll). Once only.
  assert.strictEqual(await agentsLib.creditCommission('test-sale-0001'), null);

  // Self-referral earns nothing: the agent is not their own customer.
  await store.saveAgentSale({
    reference: 'test-sale-0002',
    agent_phone: agentRow.phone,
    code: agentRow.code,
    kind: 'premium',
    phone: agentRow.phone,
  });
  assert.strictEqual(await agentsLib.creditCommission('test-sale-0002'), null);

  // An applicant who is not approved earns nothing either.
  await store.saveAgent({
    phone: '2348092220002',
    code: 'AG-PEND1',
    status: 'pending',
    bank_name: 'GTBank',
    bank_account: '0999999999',
    bank_account_name: 'Pending Agent',
  });
  await store.saveAgentSale({
    reference: 'test-sale-0003',
    agent_phone: '2348092220002',
    code: 'AG-PEND1',
    kind: 'premium',
    phone: '2348093330002',
  });
  assert.strictEqual(await agentsLib.creditCommission('test-sale-0003'), null);

  const balance = await agentsLib.balanceKobo(agentRow.phone);
  assert.strictEqual(balance, rates.commissionKobo, 'exactly one commission is in the wallet');
});

test('agents claim nickname codes and the dashboard tracks their students', async () => {
  const { getStore } = require('../server/store');
  const store = await getStore();

  // A tutorial teacher applies WITH their nickname as the referral code.
  const teacher = sessionClient();
  const signup = await teacher('POST', '/auth/signup', {
    phone: '2348094440001',
    name: 'Mr Tunde',
    password: 'teach123',
  });
  assert.strictEqual(signup.status, 201);
  const applied = await teacher('POST', '/agent/apply', {
    bank_name: 'GTBank',
    bank_account: '0123456789',
    bank_account_name: 'Tunde Teacher',
    code: 'tunde',
  });
  assert.strictEqual(applied.status, 200);
  assert.strictEqual(applied.body.agent.code, 'TUNDE', 'nickname codes are uppercased and kept');

  // Reserved and malformed codes are refused.
  const reserved = await teacher('PUT', '/agent/code', { code: 'admin' });
  assert.strictEqual(reserved.status, 422);
  const malformed = await teacher('PUT', '/agent/code', { code: 'my code!' });
  assert.strictEqual(malformed.status, 422);

  // Another teacher cannot squat the same code.
  const rival = sessionClient();
  await rival('POST', '/auth/signup', {
    phone: '2348094440002',
    name: 'Mrs Bisi',
    password: 'teach123',
  });
  const squatted = await rival('POST', '/agent/apply', {
    bank_name: 'UBA',
    bank_account: '0987654321',
    bank_account_name: 'Bisi Teacher',
    code: 'TUNDE',
  });
  assert.strictEqual(squatted.status, 409);

  // Two students sign up with the teacher's code — dashboard sees them even
  // while the application is still pending.
  for (const phone of ['2348095550001', '2348095550002']) {
    const student = sessionClient();
    await student('POST', '/auth/signup', {
      phone,
      name: `Student ${phone.slice(-1)}`,
      password: 'stud1234',
      ref: 'TUNDE',
    });
  }
  const dash = await teacher('GET', '/agent/dashboard');
  assert.strictEqual(dash.status, 200);
  assert.strictEqual(dash.body.students.length, 2, 'both referred students are on the list');
  assert.strictEqual(dash.body.stats.studentsCount, 2);

  // Renaming is refused once students already carry the code.
  const rename = await teacher('PUT', '/agent/code', { code: 'tunde2' });
  assert.strictEqual(rename.status, 409);
});

test('sales made while an application was pending are credited on approval', async () => {
  const agentsLib = require('../server/lib/agents');
  const { getStore } = require('../server/store');
  const store = await getStore();

  const before = await agentsLib.balanceKobo('2348094440001');

  // A student of the pending teacher pays Premium.
  await store.saveAgentSale({
    reference: 'test-pending-0001',
    agent_phone: '2348094440001',
    code: 'TUNDE',
    kind: 'premium',
    phone: '2348095550001',
  });
  await store.savePayment({
    reference: 'test-pending-0001',
    phone: '2348095550001',
    amount_kobo: 200000,
    status: 'success',
  });

  // Settlement during review records the sale but cannot credit yet.
  assert.strictEqual(await agentsLib.creditCommission('test-pending-0001'), null);
  assert.strictEqual(await agentsLib.balanceKobo('2348094440001'), before);

  // The console approves → the backfill pays everything owed.
  const agent = await store.getAgent('2348094440001');
  await store.saveAgent({ ...agent, status: 'approved', approved_at: new Date().toISOString() });
  const credited = await agentsLib.backfillCommission('2348094440001');
  assert.strictEqual(credited, 1, 'the pending sale is credited on approval');
  const rates = await agentsLib.rates();
  assert.strictEqual(
    await agentsLib.balanceKobo('2348094440001'),
    before + rates.commissionKobo
  );

  // Idempotent — running the backfill again never pays twice.
  assert.strictEqual(await agentsLib.backfillCommission('2348094440001'), 0);
});

test('customer care: the bot answers what it knows and logs the rest', async () => {
  const anon = sessionClient();

  // A payment problem → recognised, answered instantly.
  const answered = await anon('POST', '/support/message', {
    phone: '2348096660001',
    name: 'Worried Student',
    message: 'I paid but my Premium is not showing',
  });
  assert.strictEqual(answered.status, 200);
  assert.strictEqual(answered.body.answered, true, 'payment problems are recognised');
  assert.ok(answered.body.reply);

  // A connection failure gets immediate troubleshooting and is still escalated.
  const connection = await anon('POST', '/support/message', {
    phone: '2348096660003',
    message: 'The customer care says connection failed and I cannot send anything',
  });
  assert.strictEqual(connection.status, 200);
  assert.strictEqual(connection.body.answered, false, 'connection failures need human follow-up');
  assert.strictEqual(connection.body.category, 'technical');
  assert.match(connection.body.reference, /^SUP-[A-Z0-9]+$/);
  assert.match(connection.body.reply, /connection failure/i);

  // Anything else → logged with a reference for the team.
  const unknown = await anon('POST', '/support/message', {
    phone: '2348096660002',
    message: 'The colour of my profile picture looks different on my friend\'s phone',
  });
  assert.strictEqual(unknown.status, 200);
  assert.strictEqual(unknown.body.answered, false);
  assert.match(unknown.body.reference, /^SUP-[A-Z0-9]+$/, 'every complaint gets a reference');

  const { getStore } = require('../server/store');
  const store = await getStore();
  const ticket = await store.getSupportTicket(unknown.body.reference);
  assert.ok(ticket, 'the complaint is logged');
  assert.strictEqual(ticket.status, 'open', 'unanswered complaints wait for the team');

  // A complaint without a phone cannot be answered back — refused politely.
  const bad = await anon('POST', '/support/message', { phone: '', message: 'help me' });
  assert.strictEqual(bad.status, 422);
});

test('withdrawals leave the wallet immediately and return when rejected', async () => {
  const agentsLib = require('../server/lib/agents');
  const { getStore } = require('../server/store');
  const store = await getStore();

  const agent = sessionClient();
  await agent('POST', '/auth/login', { login: '2348092220001', password: 'agent123' });

  const rates = await agentsLib.rates();
  // Top the wallet up to ₦2,000 of commissions.
  await store.addAgentLedger({
    phone: '2348092220001',
    kind: 'commission',
    amount_kobo: rates.commissionKobo * 4,
    ref: 'test-topup-1',
    note: 'test top-up',
  });

  // Below the minimum payout: refused.
  const tooSmall = await agent('POST', '/agent/withdraw', {
    amount_kobo: Math.max(1, rates.minPayoutKobo - 1),
  });
  assert.strictEqual(tooSmall.status, 422);

  // More than the wallet: refused.
  const tooBig = await agent('POST', '/agent/withdraw', {
    amount_kobo: rates.commissionKobo * 99,
  });
  assert.strictEqual(tooBig.status, 422);

  const before = await agent('GET', '/agent/dashboard');
  const ok = await agent('POST', '/agent/withdraw', { amount_kobo: rates.minPayoutKobo });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.body.payout.status, 'pending');
  assert.strictEqual(
    ok.body.balanceKobo,
    before.body.balanceKobo - rates.minPayoutKobo,
    'the wallet pays out the moment the request is made'
  );

  // Two rapid requests cannot spend the same naira twice: what is already
  // promised to a pending payout is not available to a second one.
  const double = await agent('POST', '/agent/withdraw', {
    amount_kobo: before.body.balanceKobo,
  });
  assert.strictEqual(double.status, 422, 'money promised to a pending payout cannot be spent again');

  // Rejected → the money walks back into the wallet.
  await agentsLib.decidePayout(ok.body.payout.id, 'rejected', 'test rejection');
  const restored = await agent('GET', '/agent/dashboard');
  assert.strictEqual(restored.body.balanceKobo, before.body.balanceKobo);

  // Paid → it stays out.
  const ok2 = await agent('POST', '/agent/withdraw', { amount_kobo: rates.minPayoutKobo });
  await agentsLib.decidePayout(ok2.body.payout.id, 'paid');
  const paid = await agent('GET', '/agent/dashboard');
  assert.strictEqual(paid.body.balanceKobo, before.body.balanceKobo - rates.minPayoutKobo);
});

test('voucher codes are minted on payment and redeem Premium exactly once', async () => {
  const agentsLib = require('../server/lib/agents');
  const { getStore } = require('../server/store');
  const store = await getStore();

  // A voucher ORDER (the agent bought stock). Minting is idempotent.
  await store.saveAgentSale({
    reference: 'test-vouchers-0001',
    agent_phone: '2348092220001',
    code: 'AG-TEST1',
    kind: 'vouchers',
    detail: JSON.stringify({ count: 2, priceKobo: 160000 }),
    phone: '2348092220001',
  });
  const minted = await agentsLib.mintVouchers('test-vouchers-0001');
  assert.strictEqual(minted.length, 2);
  const remint = await agentsLib.mintVouchers('test-vouchers-0001');
  assert.strictEqual(remint.length, 2, 'polling the order must not mint a second batch');
  assert.deepStrictEqual(
    remint.map((v) => v.code).sort(),
    minted.map((v) => v.code).sort()
  );

  // A premium attribution must NEVER mint codes — kinds stay separate.
  assert.deepStrictEqual(await agentsLib.mintVouchers('test-sale-0001'), []);

  // The student's side: one code, one year of Premium.
  const student = sessionClient();
  await student('POST', '/auth/signup', {
    name: 'Voucher Student',
    phone: '2348093330010',
    password: 'student1',
  });
  const redeemed = await student('POST', '/agent/voucher/redeem', { code: minted[0].code });
  assert.strictEqual(redeemed.status, 200);
  assert.ok(redeemed.body.premiumUntil, 'redemption returns the new premium_until');

  const profile = await student('GET', '/user/profile?phone=2348093330010');
  assert.strictEqual(profile.body.user.premium, true, 'the voucher must actually activate Premium');

  // Second use of the same code is refused.
  const other = sessionClient();
  await other('POST', '/auth/signup', {
    name: 'Second Try',
    phone: '2348093330011',
    password: 'student1',
  });
  const twice = await other('POST', '/agent/voucher/redeem', { code: minted[0].code });
  assert.strictEqual(twice.status, 409);

  // And a code that never existed is a plain 404.
  const ghost = await other('POST', '/agent/voucher/redeem', { code: 'V-NOPE123' });
  assert.strictEqual(ghost.status, 404);
});

test('agent rates are admin-configurable and kobo-clean', async () => {
  const agentsLib = require('../server/lib/agents');
  const before = await agentsLib.rates();

  await agentsLib.saveRates({ commissionKobo: 50000 });
  const after = await agentsLib.rates();
  assert.strictEqual(after.commissionKobo, 50000, 'the console can change the commission');
  assert.strictEqual(after.minPayoutKobo, before.minPayoutKobo, 'only the edited rate moves');

  await agentsLib.saveRates({ commissionKobo: before.commissionKobo });
  assert.strictEqual((await agentsLib.rates()).commissionKobo, before.commissionKobo);
});

test('agent endpoints refuse unsigned callers', async () => {
  assert.strictEqual((await api('GET', '/agent/dashboard')).status, 401);
  assert.strictEqual((await api('POST', '/agent/apply', {})).status, 401);
  assert.strictEqual((await api('POST', '/agent/voucher/redeem', { code: 'V-X' })).status, 401);
  // The console refuses too — 503 when ADMIN_PASSWORD is unset on the
  // deployment, 401 when it is set and the caller has no token.
  const admin = await api('GET', '/admin/agents');
  assert.ok([401, 503].includes(admin.status), `expected refusal, got ${admin.status}`);
});

/* ------------------- referral attribution at signup ------------------- */

test('a ref link sticks to the account at signup and pays commission later', async () => {
  const { getStore } = require('../server/store');
  const agentsLib = require('../server/lib/agents');
  const store = await getStore();

  // AG-TEST1 belongs to the approved agent from the application test.
  const agentRow = await store.getAgent('2348092220001');
  assert.ok(agentRow && agentRow.status === 'approved');

  const student = sessionClient();
  const signup = await student('POST', '/auth/signup', {
    name: 'Referral Student',
    phone: '2348093330020',
    password: 'student1',
    ref: agentRow.code,
  });
  assert.strictEqual(signup.status, 201);

  const stored = await store.getUser('2348093330020');
  assert.strictEqual(stored.agent_ref, agentRow.code, 'the code must stick to the account');

  // Later purchase — no code on the payment itself. The account ref decides.
  await store.savePayment({
    reference: 'test-sale-ref-1',
    phone: '2348093330020',
    amount: 200000,
    status: 'success',
    channel: 'flutterwave',
    paid_at: new Date().toISOString(),
  });
  const rates = await agentsLib.rates();
  const credited = await agentsLib.creditCommission('test-sale-ref-1');
  assert.ok(credited, 'commission follows the signup ref even with no code at checkout');
  assert.strictEqual(credited.amount_kobo, rates.commissionKobo);
  assert.strictEqual(await agentsLib.creditCommission('test-sale-ref-1'), null, 'still once only');

  // A bogus or unapproved code is ignored quietly — signup must not fail.
  const other = sessionClient();
  const ghost = await other('POST', '/auth/signup', {
    name: 'Ghost Ref',
    phone: '2348093330021',
    password: 'student1',
    ref: 'AG-NOPE9',
  });
  assert.strictEqual(ghost.status, 201);
  assert.strictEqual((await store.getUser('2348093330021')).agent_ref, null);

  const pending = await other('POST', '/auth/signup', {
    name: 'Pending Ref',
    phone: '2348093330022',
    password: 'student1',
    ref: 'AG-PEND1',
  });
  assert.strictEqual(pending.status, 201);
  assert.strictEqual(
    (await store.getUser('2348093330022')).agent_ref,
    'AG-PEND1',
    "a pending agent's code sticks too — approval backfills their commission"
  );

  // No ref at all is the normal path — nothing sticks, nothing is required.
  const plain = sessionClient();
  await plain('POST', '/auth/signup', {
    name: 'Plain Student',
    phone: '2348093330023',
    password: 'student1',
  });
  assert.strictEqual((await store.getUser('2348093330023')).agent_ref, null);
});

test('Literature set texts: WAEC/NECO and JAMB prose novels are discoverable and practisable', async () => {
  const rows = await sessionClient()('GET', '/novels?subject=Literature%20in%20English');
  assert.strictEqual(rows.status, 200);
  const expected = [
    'So the Path Does Not Die',
    'Redemption Road',
    'To Kill a Mockingbird',
    'Path of Lucas: The Journey He Endured',
  ];
  for (const title of expected) {
    const entry = rows.body.novels.find((n) => n.title === title);
    assert.ok(entry, `${title} should be listed in the Literature set-text bank`);
    assert.ok(entry.questions >= 12, `${title} needs a usable practice set`);
  }
  const sample = await sessionClient()(
    'GET',
    `/question?subject=${encodeURIComponent('Literature in English')}&novel=${encodeURIComponent('To Kill a Mockingbird')}&random=true&answer=true`
  );
  assert.strictEqual(sample.status, 200);
  assert.strictEqual(sample.body.question.novel, 'To Kill a Mockingbird');

  const english = await sessionClient()('GET', '/novels?subject=English');
  assert.ok(english.body.novels.some((n) => n.title === 'Wounds to Wings'), 'JAMB’s current English text remains available');
});

/* ----------------------------- study rooms ---------------------------- */

test('study rooms: the question board is read-able but posting is Premium', async () => {
  const phone = '2348091115001';
  const student = sessionClient();
  const reg = await student('POST', '/auth/signup', { name: 'Free Reader', phone, password: 'Passw0rd!23' });
  assert.strictEqual(reg.status, 201);

  const list = await student('GET', '/community/questions');
  assert.strictEqual(list.status, 200, 'free students must be able to READ the board');
  assert.ok(Array.isArray(list.body.questions));

  const post = await student('POST', '/community/questions', {
    subject: 'general',
    body: 'Why is the sky blue during the day?',
  });
  assert.strictEqual(post.status, 402, 'posting must be Premium-only');
  assert.strictEqual(post.body.paywall, true);
});

test('study rooms: premium students ask, comment and get notified', async () => {
  const askerPhone = '2348091115002';
  const helperPhone = '2348091115003';
  const asker = sessionClient();
  const helper = sessionClient();
  await asker('POST', '/auth/signup', { name: 'Asker One', phone: askerPhone, password: 'Passw0rd!23' });
  await helper('POST', '/auth/signup', { name: 'Helper Two', phone: helperPhone, password: 'Passw0rd!23' });
  const { getStore } = require('../server/store');
  const store = await getStore();
  for (const phone of [askerPhone, helperPhone]) {
    const u = await store.getUser(phone);
    u.premium_until = '2099-12-31';
    await store.saveUser(u);
  }

  const post = await asker('POST', '/community/questions', {
    subject: 'english-language',
    body: 'I do not understand this comprehension passage on page 12.',
  });
  assert.strictEqual(post.status, 201);
  const qid = post.body.question.id;

  const comment = await helper('POST', `/community/questions/${qid}/comments`, {
    body: 'Break the passage into paragraphs, then summarise each one in a sentence.',
  });
  assert.strictEqual(comment.status, 201);

  const notes = await asker('GET', '/community/notifications');
  assert.strictEqual(notes.status, 200);
  assert.ok(
    notes.body.notifications.some((n) => n.question_id === qid),
    'the asker must be notified when someone answers'
  );

  // only the asker can mark it helped
  const denied = await helper('POST', `/community/questions/${qid}/helped`, { comment_id: comment.body.comment.id });
  assert.strictEqual(denied.status, 403);
  const helped = await asker('POST', `/community/questions/${qid}/helped`, { comment_id: comment.body.comment.id });
  assert.strictEqual(helped.status, 200);
  assert.strictEqual(helped.body.question.helped, 1);

  const feed = await asker('GET', '/community/questions?subject=english-language');
  assert.ok(feed.body.questions.some((q) => q.id === qid && Number(q.comment_count) === 1));
});

test('study rooms: students can delete their own question and its comments only', async () => {
  const askerPhone = '2348091115091';
  const otherPhone = '2348091115092';
  const asker = sessionClient();
  const other = sessionClient();
  await asker('POST', '/auth/signup', { name: 'Delete Owner', phone: askerPhone, password: 'Passw0rd!23' });
  await other('POST', '/auth/signup', { name: 'Not Owner', phone: otherPhone, password: 'Passw0rd!23' });
  const { getStore } = require('../server/store');
  const store = await getStore();
  for (const phone of [askerPhone, otherPhone]) {
    const u = await store.getUser(phone);
    u.premium_until = '2099-12-31';
    await store.saveUser(u);
  }
  const posted = await asker('POST', '/community/questions', { subject: 'general', body: 'Please explain this question for my test.' });
  assert.strictEqual(posted.status, 201);
  const qid = posted.body.question.id;
  const comment = await other('POST', `/community/questions/${qid}/comments`, { body: 'Here is an explanation.' });
  assert.strictEqual(comment.status, 201);

  const denied = await other('DELETE', `/community/questions/${qid}`);
  assert.strictEqual(denied.status, 403, 'another student cannot delete it');
  const deleted = await asker('DELETE', `/community/questions/${qid}`);
  assert.strictEqual(deleted.status, 200);
  const missing = await asker('GET', `/community/questions/${qid}`);
  assert.strictEqual(missing.status, 404);
  const listed = await asker('GET', '/community/questions?subject=general');
  assert.ok(!listed.body.questions.some((q) => q.id === qid));
});

test('study rooms: question images must be small real pictures', async () => {
  const phone = '2348091115004';
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Pic Poster', phone, password: 'Passw0rd!23' });
  const { getStore } = require('../server/store');
  const store = await getStore();
  const u = await store.getUser(phone);
  u.premium_until = '2099-12-31';
  await store.saveUser(u);

  const bad = await student('POST', '/community/questions', {
    subject: 'general',
    body: 'Look at this question please',
    image: 'data:text/html;base64,PGI+YmFk',
  });
  assert.strictEqual(bad.status, 400);

  const ok = await student('POST', '/community/questions', {
    subject: 'general',
    body: 'Look at this question please',
    image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  });
  assert.strictEqual(ok.status, 201);
  assert.ok(ok.body.question.image.startsWith('data:image/png'));
});

test('study rooms: reports reach the admins', async () => {
  const phone = '2348091115005';
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Reporter', phone, password: 'Passw0rd!23' });

  const missing = await student('POST', '/community/report', { kind: 'question' });
  assert.strictEqual(missing.status, 400);
  const sent = await student('POST', '/community/report', {
    kind: 'comment',
    target_id: '42',
    reason: 'abusive language',
  });
  assert.strictEqual(sent.status, 201);
});

test('study rooms: one voice room per subject plus the general hall', async () => {
  const phone = '2348091115006';
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Room Lister', phone, password: 'Passw0rd!23' });

  const res = await student('GET', '/rooms');
  assert.strictEqual(res.status, 200);
  const slugs = res.body.rooms.map((r) => r.slug);
  assert.ok(slugs.includes('general'), 'the general study hall must exist');
  assert.ok(slugs.includes('english-language'), 'every subject gets a room');
  assert.strictEqual(slugs.length, 26, '25 subjects + the general hall');
  assert.ok(res.body.rooms.every((r) => typeof r.name === 'string' && r.name.length > 0));
});

test('study rooms: voice tokens are Premium-only and carry LiveKit grants', async () => {
  process.env.LIVEKIT_URL = 'wss://test.livekit.example';
  process.env.LIVEKIT_API_KEY = 'test-key';
  process.env.LIVEKIT_API_SECRET = 'test-secret';
  const phone = '2348091115007';
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Voice User', phone, password: 'Passw0rd!23' });

  const gated = await student('POST', '/rooms/general/token');
  assert.strictEqual(gated.status, 402, 'voice must be Premium-only');
  assert.strictEqual(gated.body.paywall, true);

  const { getStore } = require('../server/store');
  const store = await getStore();
  const u = await store.getUser(phone);
  u.premium_until = '2099-12-31';
  await store.saveUser(u);

  const ok = await student('POST', '/rooms/general/token');
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.body.url, 'https://test.livekit.example');
  assert.strictEqual(ok.body.identity, `u${phone}`);
  assert.strictEqual(ok.body.room, 'prep-general');
  const payload = JSON.parse(Buffer.from(ok.body.token.split('.')[1], 'base64url').toString('utf8'));
  assert.strictEqual(payload.iss, 'test-key');
  assert.strictEqual(payload.sub, `u${phone}`);
  assert.strictEqual(payload.video.roomJoin, true);
  assert.strictEqual(payload.video.room, 'prep-general');
  assert.strictEqual(payload.video.canPublish, true);
  assert.strictEqual(payload.video.roomAdmin, false, 'students must never get room admin');
  delete process.env.LIVEKIT_URL;
  delete process.env.LIVEKIT_API_KEY;
  delete process.env.LIVEKIT_API_SECRET;
});

test('livestream: admin broadcasts, everyone is notified, and only Premium gets a subscribe-only token', async () => {
  process.env.LIVEKIT_URL = 'wss://test.livekit.example';
  process.env.LIVEKIT_API_KEY = 'test-key';
  process.env.LIVEKIT_API_SECRET = 'test-secret';
  process.env.ADMIN_PASSWORD = 'test-admin-pass';
  const phone = '2348091115099';
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Live Class User', phone, password: 'Passw0rd!23' });
  try {
    const login = await api('POST', '/admin/login', { password: 'test-admin-pass' });
    assert.ok(login.body.token);
    const started = await fetch(base + '/admin/livestream/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': login.body.token },
      body: JSON.stringify({ title: 'Chemistry review' }),
    });
    assert.strictEqual(started.status, 201);
    const broadcast = await started.json();
    assert.strictEqual(broadcast.stream.title, 'Chemistry review');
    assert.ok(broadcast.delivery.inApp >= 1);
    const hostClaims = JSON.parse(Buffer.from(broadcast.token.split('.')[1], 'base64url').toString('utf8')).video;
    assert.strictEqual(hostClaims.canPublish, true);

    const notice = await student('GET', '/community/notifications');
    assert.ok(notice.body.notifications.some((n) => n.kind === 'livestream' && /Chemistry review/.test(n.message)));
    const free = await student('POST', '/livestream/watch-token');
    assert.strictEqual(free.status, 402);
    assert.strictEqual(free.body.paywall, true);

    const { getStore } = require('../server/store');
    const store = await getStore();
    const user = await store.getUser(phone);
    user.premium_until = '2099-12-31';
    await store.saveUser(user);
    const watcher = await student('POST', '/livestream/watch-token');
    assert.strictEqual(watcher.status, 200);
    const watcherClaims = JSON.parse(Buffer.from(watcher.body.token.split('.')[1], 'base64url').toString('utf8')).video;
    assert.strictEqual(watcherClaims.canPublish, false);
    assert.strictEqual(watcherClaims.canSubscribe, true);
    await store.setSetting('live_stream', null);
  } finally {
    delete process.env.ADMIN_PASSWORD;
    delete process.env.LIVEKIT_URL;
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
  }
});

test('study rooms: admins ban students out of rooms', async () => {
  process.env.LIVEKIT_URL = 'wss://test.livekit.example';
  process.env.LIVEKIT_API_KEY = 'test-key';
  process.env.LIVEKIT_API_SECRET = 'test-secret';
  const phone = '2348091115008';
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Noisy Student', phone, password: 'Passw0rd!23' });
  const { getStore } = require('../server/store');
  const store = await getStore();
  const u = await store.getUser(phone);
  u.premium_until = '2099-12-31';
  await store.saveUser(u);

  process.env.ADMIN_PASSWORD = 'test-admin-pass';
  try {
    const login = await api('POST', '/admin/login', { password: 'test-admin-pass' });
    assert.ok(login.body.token);
    const ban = await fetch(base + '/rooms/general/ban', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': login.body.token },
      body: JSON.stringify({ phone, reason: 'abuse' }),
    }).then((r) => r.json());
    assert.strictEqual(ban.ok, true);

    const blocked = await student('POST', '/rooms/general/token');
    assert.strictEqual(blocked.status, 403, 'a banned student must not receive a token');
  } finally {
    delete process.env.ADMIN_PASSWORD;
  }
  delete process.env.LIVEKIT_URL;
  delete process.env.LIVEKIT_API_KEY;
  delete process.env.LIVEKIT_API_SECRET;
});

test('study rooms: room chat posts and reads back', async () => {
  const phone = '2348091115009';
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Chatter', phone, password: 'Passw0rd!23' });
  const { getStore } = require('../server/store');
  const store = await getStore();
  const u = await store.getUser(phone);
  u.premium_until = '2099-12-31';
  await store.saveUser(u);

  const posted = await student('POST', '/rooms/general/chat', { body: 'Hello everyone 👋' });
  assert.strictEqual(posted.status, 201);
  const history = await student('GET', '/rooms/general/chat');
  assert.strictEqual(history.status, 200);
  assert.ok(history.body.messages.some((m) => m.body === 'Hello everyone 👋'));

  const tooLong = await student('POST', '/rooms/general/chat', { body: 'x'.repeat(501) });
  assert.strictEqual(tooLong.status, 400);

  const noRoom = await student('GET', '/rooms/not-a-subject/chat');
  assert.strictEqual(noRoom.status, 404);
});

/* ------------------------ exam time + novel mix ----------------------- */

test('set-text (novel) questions are part of the English bank', () => {
  const stats = questions.getStats().bySubject['English'];
  assert.ok(stats > 8, `English bank must carry the novel rows too, got ${stats}`);
  const novelQ = questions.randomQuestion('English', { novel: 'Wounds to Wings' });
  assert.ok(novelQ, 'the set text must have servable questions');
  assert.strictEqual(novelQ.novel, 'Wounds to Wings');
});

test('CBT papers honour the chosen exam time (myschool-style modes)', async () => {
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Clock Watcher', phone: '2348091115010', password: 'Passw0rd!23' });

  const practice = await student('POST', '/mock/start', { subjects: ['English'], count: 10, durationMin: 35 });
  assert.strictEqual(practice.status, 200);
  assert.strictEqual(practice.body.durationSec, 35 * 60, 'practice sits 35 minutes, not 2 min x question');

  const mock = await student('POST', '/mock/start', { subjects: ['English'], count: 10, durationMin: 120 });
  assert.strictEqual(mock.body.durationSec, 120 * 60, 'the full mock sits 120 minutes');

  const legacy = await student('POST', '/mock/start', { subjects: ['English'], count: 10 });
  assert.strictEqual(legacy.body.durationSec, 10 * 120, 'without a mode the old 2 min/question applies');
});

test('English papers carry novel questions and can exclude them', async () => {
  const student = sessionClient();
  await student('POST', '/auth/signup', { name: 'Novel Reader', phone: '2348091115011', password: 'Passw0rd!23' });

  const withNovel = await student('POST', '/mock/start', {
    subjects: ['English'], count: 20, includeNovel: true, durationMin: 35,
  });
  assert.strictEqual(withNovel.status, 200);
  assert.ok(withNovel.body.questions.some((q) => q.novel), 'the set text must appear in an English paper');

  const without = await student('POST', '/mock/start', {
    subjects: ['English'], count: 20, includeNovel: false,
  });
  assert.ok(!without.body.questions.some((q) => q.novel), 'includeNovel:false must exclude set-text questions');

  const noPassage = await student('POST', '/mock/start', {
    subjects: ['English'], count: 20, includeComprehension: false,
  });
  assert.ok(!noPassage.body.questions.some((q) => q.passage), 'includeComprehension:false must exclude passages');
});

/* --------------------- payment recovery hardening -------------------- */

test('a settled payment can never be knocked back to pending', async () => {
  const { getStore } = require('../server/store');
  const store = await getStore();
  const ref = 'premium_guard_test_001';
  await store.savePayment({
    reference: ref, phone: '2348091115012', amount: 204395,
    status: 'success', channel: 'flutterwave', paid_at: '2026-12-16T08:15:36.849Z',
  });
  // a stale checkout re-save tries to resurrect the row as pending
  await store.savePayment({
    reference: ref, phone: '2348091115012', amount: 204395,
    status: 'pending', channel: 'flutterwave',
  });
  const row = await store.getPayment(ref);
  assert.strictEqual(row.status, 'success', 'the dashboard must not lose settled money');
  assert.ok(row.paid_at, 'the paid timestamp survives');
});

test('/payment/status chases a paid attempt even when later retries bury it', async () => {
  const gateway = require('../server/lib/paymentGateway');
  const original = gateway.confirm;
  gateway.confirm = async ({ txRef }) => ({ paid: txRef === 'premium_buried_paid', paidKobo: 204395, tx: {} });
  try {
    const phone = '2348091115013';
    const student = sessionClient();
    await student('POST', '/auth/signup', { name: 'Retry Victim', phone, password: 'Passw0rd!23' });
    const { getStore } = require('../server/store');
    const store = await getStore();
    await store.savePayment({
      reference: 'premium_buried_paid', phone, amount: 204395,
      status: 'pending', channel: 'flutterwave', created_at: '2026-12-15T20:13:00.000Z',
    });
    await store.savePayment({
      reference: 'premium_buried_dud', phone, amount: 204395,
      status: 'pending', channel: 'flutterwave', created_at: '2026-12-15T20:56:00.000Z',
    });

    const res = await student('GET', `/payment/status?phone=${phone}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.premium, true, 'the paid attempt must win over newer duds');
    const paidRow = await store.getPayment('premium_buried_paid');
    assert.strictEqual(paidRow.status, 'success');
  } finally {
    gateway.confirm = original;
  }
});

test('admin can sync payments with Flutterwave on demand', async () => {
  const gateway = require('../server/lib/paymentGateway');
  const originalConfirm = gateway.confirm;
  const originalConfigured = gateway.configured;
  gateway.configured = () => true;
  gateway.confirm = async ({ txRef }) => ({ paid: txRef === 'premium_sync_paid', paidKobo: 204395, tx: {} });
  process.env.ADMIN_PASSWORD = 'test-admin-pass';
  try {
    const phone = '2348091115014';
    const { getStore } = require('../server/store');
    const store = await getStore();
    await store.savePayment({ reference: 'premium_sync_paid', phone, amount: 204395, status: 'pending', channel: 'flutterwave' });
    await store.savePayment({ reference: 'premium_sync_dud', phone, amount: 204395, status: 'pending', channel: 'flutterwave' });

    const login = await api('POST', '/admin/login', { password: 'test-admin-pass' });
    const res = await fetch(base + '/admin/verify-payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-token': login.body.token },
      body: JSON.stringify({}),
    }).then((r) => r.json());
    assert.strictEqual(res.ok, true);
    assert.ok(res.settled >= 1, 'the paid row must settle');
    const row = await store.getPayment('premium_sync_paid');
    assert.strictEqual(row.status, 'success');
    const dud = await store.getPayment('premium_sync_dud');
    assert.notStrictEqual(dud.status, 'success', 'an unpaid row must stay unsettled');
  } finally {
    gateway.confirm = originalConfirm;
    gateway.configured = originalConfigured;
    delete process.env.ADMIN_PASSWORD;
  }
});

test('auth/me hands the session token back so a wiped client can self-heal', async () => {
  const student = sessionClient();
  const signup = await student('POST', '/auth/signup', {
    name: 'Self Heal',
    phone: '2348091112244',
    password: 'heal1234',
  });
  assert.strictEqual(signup.status, 201);
  const login = await student('POST', '/auth/login', {
    login: '2348091112244',
    password: 'heal1234',
  });
  assert.strictEqual(login.status, 200);
  const issued = login.body.token;
  assert.ok(typeof issued === 'string' && issued.length > 10, 'login must issue a token');

  // Cookie-only call, exactly like a browser that lost localStorage but kept
  // the 30-day session cookie: it must get the token back to re-seed storage.
  const me = await student('GET', '/auth/me');
  assert.strictEqual(me.status, 200);
  assert.strictEqual(me.body.token, issued, '/auth/me must return the proven token');
});

test('cron backup refuses callers without the secret', async () => {
  const res = await api('GET', '/cron/backup');
  assert.ok(
    res.status === 401 || res.status === 503,
    `expected 401 or 503 for an unauthenticated cron call, got ${res.status}`
  );
});
