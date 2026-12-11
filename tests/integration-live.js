#!/usr/bin/env node
/**
 * End-to-end integration test against the LIVE server with REAL data.
 * Creates a student, answers questions, runs a mock, then validates that
 * every endpoint the UI pages call returns the exact shape they consume.
 */
const BASE = 'http://localhost:3000';
let cookie = '';
let fails = 0;

const ok = (label, cond, extra = '') => {
  if (!cond) fails++;
  console.log(`${cond ? '  ✓' : '  ✗'} ${label}${extra ? ' — ' + extra : ''}`);
};

async function req(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  let json;
  try { json = await res.json(); } catch { json = {}; }
  return { status: res.status, json };
}

(async () => {
  const phone = '080' + String(Date.now()).slice(-8);

  console.log('\n═══ SIGNUP + SESSION ═══');
  const su = await req('/auth/signup', { method: 'POST', body: {
    name: 'Integration Student', phone, email: `i${Date.now()}@test.ng`, password: 'secret123',
    subjects: ['English', 'Physics', 'Chemistry', 'Biology'],
  }});
  ok('signup 201', su.status === 201, 'phone ' + phone);
  ok('session cookie set', Boolean(cookie));
  ok('subjects saved (4 incl English)', su.json.user?.subjects?.length === 4, JSON.stringify(su.json.user?.subjects));
  ok('email returned', su.json.user?.email?.includes('@'));

  console.log('\n═══ /subjects (practice sidebar, signup picker, settings) ═══');
  const subs = await req('/subjects');
  ok('has subjects array', Array.isArray(subs.json.subjects));
  ok('has totalQuestions', typeof subs.json.totalQuestions === 'number', String(subs.json.totalQuestions));
  const anySubject = subs.json.subjects.find((s) => s.questions > 0 && s.name !== 'English');
  ok('question counts are numeric', subs.json.subjects.every((s) => typeof s.questions === 'number'));
  ok('all 25 subjects present', subs.json.subjects.length === 25, String(subs.json.subjects.length));
  ok('no subject is empty', subs.json.subjects.every((s) => s.questions > 0));
  ok('every subject has emoji', subs.json.subjects.every((s) => s.emoji));

  console.log('\n═══ /years + /question (practice page) ═══');
  const yrs = await req('/years?subject=' + encodeURIComponent(anySubject.name));
  ok('years array', Array.isArray(yrs.json.years) && yrs.json.years.length > 0, yrs.json.years?.join(','));
  const q = await req('/question?subject=' + encodeURIComponent(anySubject.name));
  const qq = q.json.question;
  ok('question text', typeof qq?.question === 'string' && qq.question.length > 10);
  ok('options A–D', ['A','B','C','D'].every((k) => typeof qq.options[k] === 'string'));
  ok('answer withheld from /question (anti-cheat)', qq.answer === undefined);
  ok('explanation withheld from /question', qq.explanation === undefined);
  ok('year present', Boolean(qq.year));
  ok('id present', Boolean(qq.id));

  console.log('\n═══ /answer (practice scoring) ═══');
  const ans = await req('/answer', { method: 'POST', body: { phone, question_id: qq.id, answer: 'A' } });
  ok('answer accepted', ans.json.ok === true);
  ok('correctness flagged', typeof ans.json.correct === 'boolean');
  ok('correct_answer revealed', ['A','B','C','D'].includes(ans.json.correct_answer));
  ok('scoring object', Boolean(ans.json.scoring), JSON.stringify(ans.json.scoring || {}).slice(0, 90));
  ok('explanation returned', typeof ans.json.explanation === 'string' && ans.json.explanation.length > 5);
  ok('motivation message', typeof ans.json.motivation === 'string');

  // answer a handful more so progress has content
  for (let i = 0; i < 6; i++) {
    const nq = await req('/question?subject=' + encodeURIComponent(anySubject.name));
    await req('/answer', { method: 'POST', body: { phone, question_id: nq.json.question.id, answer: ['A','B','C','D'][i % 4] } });
  }

  console.log('\n═══ /user/progress (dashboard bars + heatmap) ═══');
  const prog = await req('/user/progress?phone=' + phone);
  ok('summary.answered > 0', prog.json.summary?.answered > 0, String(prog.json.summary?.answered));
  ok('perSubject array', Array.isArray(prog.json.perSubject));
  ok('perSubject rows have accuracy', prog.json.perSubject.every((r) => typeof r.accuracy === 'number'));
  ok('last7Days has 7 entries', prog.json.last7Days?.length === 7);
  ok('last7Days rows have date+answered', prog.json.last7Days.every((d) => d.date && typeof d.answered === 'number'));

  console.log('\n═══ /user/score (practice daily limit) ═══');
  const score = await req('/user/score?phone=' + phone);
  ok('answeredToday', typeof score.json.progress?.answeredToday === 'number', String(score.json.progress?.answeredToday));
  ok('dailyLimit 20', score.json.progress?.dailyLimit === 20);
  ok('dailyRemaining', typeof score.json.progress?.dailyRemaining === 'number');

  console.log('\n═══ /daily-question (dashboard card) ═══');
  const daily = await req('/daily-question?subject=' + encodeURIComponent(anySubject.name));
  ok('subject', Boolean(daily.json.subject));
  ok('question object', Boolean(daily.json.question?.question));
  ok('options', daily.json.question?.options && Object.keys(daily.json.question.options).length === 4);

  console.log('\n═══ /leaderboard (leaderboard page) ═══');
  const lb = await req('/leaderboard?limit=50&phone=' + phone);
  ok('leaderboard array', Array.isArray(lb.json.leaderboard));
  ok('you.position present', lb.json.you?.position !== undefined, JSON.stringify(lb.json.you));
  ok('entries have position+name+score', lb.json.leaderboard.every((e) => e.position && e.name && typeof e.score === 'number'));

  console.log('\n═══ /mock/start + submit (mock page) ═══');
  const mock = await req('/mock/start', { method: 'POST', body: {
    phone, subjects: ['English', 'Physics', 'Chemistry', 'Biology'], count: 10, secondsPerQuestion: 60,
  }});
  ok('examId', Boolean(mock.json.examId));
  ok('total questions', mock.json.total > 0, String(mock.json.total));
  ok('durationSec', mock.json.durationSec > 0, String(mock.json.durationSec));
  ok('questions have options', mock.json.questions?.every((x) => x.options && Object.keys(x.options).length === 4));

  const answers = {};
  for (const mq of mock.json.questions.slice(0, 6)) answers[mq.id] = 'A';
  const sub = await req('/mock/submit', { method: 'POST', body: { examId: mock.json.examId, phone, answers } });
  ok('scaledScore 0–400', sub.json.scaledScore >= 0 && sub.json.scaledScore <= 400, String(sub.json.scaledScore));
  ok('percent + grade', typeof sub.json.percent === 'number' && Boolean(sub.json.grade));
  ok('bySubject breakdown', Array.isArray(sub.json.bySubject) && sub.json.bySubject.length > 0);
  ok('review items', Array.isArray(sub.json.review) && sub.json.review.length > 0);
  ok('review has explanation', sub.json.review.every((r) => typeof r.explanation === 'string'));

  console.log('\n═══ /auth/me (dashboard hero + header) ═══');
  const me = await req('/auth/me');
  ok('user.name', Boolean(me.json.user?.name));
  ok('user.streak number', typeof me.json.user?.streak === 'number');
  ok('progress.accuracy number', typeof me.json.progress?.accuracy === 'number');
  ok('rank object', me.json.rank && typeof me.json.rank === 'object');
  ok('exam.daysLeft', typeof me.json.exam?.daysLeft === 'number', String(me.json.exam?.daysLeft));

  console.log('\n═══ /payment/initiate (upgrade page, no keys) ═══');
  const pay = await req('/payment/initiate', { method: 'POST', body: { phone } });
  ok('503 pilot mode', pay.status === 503, 'status ' + pay.status);
  ok('manual_link present for fallback UI', Boolean(pay.json.manual_link) || Boolean(pay.json.note));

  console.log('\n═══ AUTH EDGE CASES ═══');
  const dupe = await req('/auth/signup', { method: 'POST', body: { name: 'Dupe', phone, password: 'secret123' } });
  ok('duplicate phone → 409', dupe.status === 409);
  const badpw = await req('/auth/login', { method: 'POST', body: { identifier: phone, password: 'wrong' } });
  ok('wrong password → 401', badpw.status === 401);
  const nologin = await fetch(BASE + '/auth/me');
  ok('/auth/me unauthenticated → 401', nologin.status === 401);

  console.log('\n═══ CLEANUP ═══');
  const del = await req('/auth/account', { method: 'DELETE' });
  ok('account deleted', del.json.ok === true);

  console.log(`\n${fails === 0 ? '✅ ALL INTEGRATION CHECKS PASSED' : '❌ ' + fails + ' CHECK(S) FAILED'}\n`);
  process.exit(fails ? 1 : 0);
})();
