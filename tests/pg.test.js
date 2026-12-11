'use strict';

/**
 * Postgres driver parity test.
 *
 * Runs the real PgStore against pg-mem (an in-memory Postgres that actually
 * executes the SQL) and exercises every method the app calls. This exists
 * because the Supabase deployment path is only worth anything if the driver
 * implements the same surface as SQLite — a missing method there means a
 * 500 for a real student.
 */
const test = require('node:test');
const assert = require('node:assert');

let PgStore;
let pool;
let store;

function bindPgMem() {
  const { newDb, DataType } = require('pg-mem');
  const db = newDb({ autoCreateForeignKeyIndices: true });

  // pg-mem implements very few native functions; register the ones our SQL uses
  db.public.registerFunction({
    name: 'trim',
    args: [DataType.text],
    returns: DataType.text,
    implementation: (x) => (x == null ? null : String(x).trim()),
  });

  const adapter = db.adapters.createPg();

  // Intercept require('pg') so pgStore picks up the in-memory pool.
  const Module = require('node:module');
  const orig = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'pg') return adapter;
    return orig.call(this, request, parent, isMain);
  };

  PgStore = require('../server/store/pgStore');
  store = new PgStore('postgres://mem/mem');
  return store.init();
}

test.before(async () => {
  await bindPgMem();
});

test('schema is created', async () => {
  // NOTE: re-running SCHEMA through pg-mem trips its AST validation, so we
  // assert the tables exist rather than calling init() twice.
  const { rows } = await store.pool.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
  );
  const names = rows.map((r) => r.table_name);
  for (const t of ['users', 'answers', 'daily_questions', 'payments', 'credentials', 'sessions', 'mock_exams']) {
    assert.ok(names.includes(t), `missing table ${t}`);
  }
});

test('users: save, fetch, update, lookup by name', async () => {
  const phone = '2348030000001';
  await store.saveUser({
    phone, name: 'Ada Obi', score: 0, streak: 0, longest_streak: 0,
    last_answer_date: null, subjects: ['English', 'Physics'],
    premium_until: null, is_banned: false, created_at: new Date().toISOString(),
  });

  let u = await store.getUser(phone);
  assert.equal(u.name, 'Ada Obi');
  assert.deepEqual(u.subjects, ['English', 'Physics']);
  assert.equal(u.score, 0);

  // upsert (same phone) must update, not duplicate
  await store.saveUser({ ...u, name: 'Ada N. Obi', score: 120, streak: 3 });
  u = await store.getUser(phone);
  assert.equal(u.name, 'Ada N. Obi');
  assert.equal(u.score, 120);
  assert.equal(u.streak, 3);

  const byName = await store.findUserByName('ada n. obi');
  assert.equal(byName.phone, phone);

  const all = await store.allUsers();
  assert.ok(all.length >= 1);
});

test('credentials: save, fetch by phone and by email, uniqueness', async () => {
  const phone = '2348030000001';
  await store.saveCredential({ phone, email: 'ada@test.ng', password: 'hash1' });

  const c = await store.getCredential(phone);
  assert.equal(c.email, 'ada@test.ng');
  assert.equal(c.password, 'hash1');

  const byEmail = await store.getCredentialByLogin('ADA@test.ng');
  assert.equal(byEmail.phone, phone);

  const byPhone = await store.getCredentialByLogin(phone);
  assert.equal(byPhone.phone, phone);

  assert.equal(await store.emailTaken('ada@test.ng'), true);
  assert.equal(await store.emailTaken('nobody@test.ng'), false);
  assert.equal(await store.emailTaken(null), false);

  // updating password keeps the existing email when none supplied
  await store.saveCredential({ phone, email: null, password: 'hash2' });
  const c2 = await store.getCredential(phone);
  assert.equal(c2.password, 'hash2');
  assert.equal(c2.email, 'ada@test.ng');
});

test('sessions: create, read, expire, delete, purge', async () => {
  const phone = '2348030000001';
  const future = new Date(Date.now() + 86400000).toISOString();
  await store.createSession('tok-valid', phone, future);

  const s = await store.getSession('tok-valid');
  assert.equal(s.phone, phone);

  // expired session must read as absent AND be cleaned up
  const past = new Date(Date.now() - 60000).toISOString();
  await store.createSession('tok-old', phone, past);
  assert.equal(await store.getSession('tok-old'), null);

  assert.equal(await store.getSession('nope'), null);
  assert.equal(await store.getSession(''), null);

  await store.deleteSession('tok-valid');
  assert.equal(await store.getSession('tok-valid'), null);

  await store.purgeExpiredSessions();
  assert.ok(true);
});

test('answers: add, count for today, stats, recent ids', async () => {
  const phone = '2348030000001';
  const today = '2026-12-08';

  await store.addAnswer({ phone, subject: 'Physics', question_id: 'q1', year: '2024',
    user_answer: 'A', correct: true, points: 10, answered_on: today });
  await store.addAnswer({ phone, subject: 'Physics', question_id: 'q2', year: '2024',
    user_answer: 'B', correct: false, points: 0, answered_on: today });
  await store.addAnswer({ phone, subject: 'Biology', question_id: 'q3', year: '2023',
    user_answer: 'C', correct: true, points: 10, answered_on: '2026-12-07' });

  assert.equal(await store.countAnswersToday(phone, today), 2);

  const stats = await store.statsFor(phone);
  assert.equal(stats.answered, 3);
  assert.equal(stats.correct, 2);
  assert.equal(stats.wrong, 1);
  assert.equal(stats.bySubject.Physics.answered, 2);
  assert.equal(stats.bySubject.Biology.correct, 1);

  const ids = await store.recentQuestionIds(phone, 10);
  assert.deepEqual(ids.sort(), ['q1', 'q2', 'q3']);

  const rows = await store.userAnswers(phone);
  assert.equal(rows.length, 3);
});

test('mock exams: create, finish, history', async () => {
  const phone = '2348030000001';
  const created = await store.createMockExam({ phone, subject: 'Physics, Biology', total: 40 });
  assert.ok(created.id);

  const fetched = await store.getMockExam(created.id);
  assert.equal(fetched.total, 40);
  assert.equal(fetched.finished_at, null);

  const done = await store.finishMockExam(created.id, { correct: 28, score: 280, durationS: 1800 });
  assert.equal(done.correct, 28);
  assert.equal(done.score, 280);
  assert.ok(done.finished_at);

  await store.createMockExam({ phone, subject: 'English', total: 20 });
  const history = await store.mockExamsFor(phone, 10);
  assert.equal(history.length, 2);
  // newest first
  assert.equal(history[0].subject, 'English');
});

test('daily picks: set once, read back, do not overwrite', async () => {
  const day = '2026-12-08';
  await store.setDaily('Physics', day, 'pick-1');
  let pick = await store.getDaily('Physics', day);
  assert.equal(pick.question_id, 'pick-1');

  // a second call for the same day must not replace the pick
  await store.setDaily('Physics', day, 'pick-2');
  pick = await store.getDaily('Physics', day);
  assert.equal(pick.question_id, 'pick-1');

  assert.equal(await store.getDaily('Physics', '2026-12-09'), null);
});

test('payments: save pending, mark paid', async () => {
  await store.savePayment({ reference: 'ref-1', phone: '2348030000001', amount: 100000, status: 'pending' });
  let p = await store.getPayment('ref-1');
  assert.equal(p.status, 'pending');

  await store.savePayment({ reference: 'ref-1', phone: '2348030000001', amount: 100000,
    status: 'success', channel: 'card', paid_at: new Date().toISOString() });
  p = await store.getPayment('ref-1');
  assert.equal(p.status, 'success');
});

test('leaderboard + rank', async () => {
  await store.saveUser({ phone: '2348030000002', name: 'Bola High', score: 900, streak: 9,
    subjects: ['English'], is_banned: false, created_at: new Date().toISOString() });
  await store.saveUser({ phone: '2348030000003', name: 'Banned User', score: 5000, streak: 1,
    subjects: ['English'], is_banned: true, created_at: new Date().toISOString() });

  const top = await store.leaderboard(10);
  assert.ok(top.length >= 2);
  assert.equal(top[0].name, 'Bola High');           // banned user excluded
  assert.ok(top.every((u) => u.name !== 'Banned User'));

  const rank = await store.rankOf('2348030000001');
  assert.equal(rank.rank, 2);                        // behind Bola only
  assert.ok(rank.totalPlayers >= 2);
});

test('deleteUser removes every trace', async () => {
  const phone = '2348030000002';
  const ok = await store.deleteUser(phone);
  assert.equal(ok, true);

  assert.equal(await store.getUser(phone), null);
  assert.equal(await store.getCredential(phone), null);
  assert.equal(await store.getSession('tok-valid'), null);
  assert.equal((await store.mockExamsFor(phone)).length, 0);
  assert.equal((await store.userAnswers(phone)).length, 0);
});

test('username: saved, looked up on login, and rejected when taken', async () => {
  await store.saveCredential({
    phone: '2348030000009',
    email: 'user9@example.ng',
    username: 'Study_Pal9',
    password: 'hash',
  });

  const byName = await store.getCredentialByLogin('study_pal9');
  assert.ok(byName, 'login by username should find the credential');
  assert.equal(byName.username, 'Study_Pal9');

  assert.equal(await store.usernameTaken('STUDY_PAL9'), true);
  assert.equal(await store.usernameTaken('nobody_here'), false);

  // saving again without a username must not wipe the existing one
  await store.saveCredential({ phone: '2348030000009', email: 'user9@example.ng', password: 'hash2' });
  const again = await store.getCredential('2348030000009');
  assert.equal(again.username, 'Study_Pal9');
  assert.equal(again.password, 'hash2');
});
