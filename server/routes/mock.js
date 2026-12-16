'use strict';

/**
 * Mock CBT exam — how real JAMB UTME works:
 *   • English (compulsory) + 3 other subjects
 *   • 4 options per question, no going back in the real exam (we allow it — kinder)
 *   • timed (default 2 minutes per question)
 *   • one submission at the end, then a full breakdown
 *
 * POST /mock/start  { phone?, subject? , count? }  → { examId, questions[], deadline }
 * POST /mock/submit { examId, answers: { [questionId]: "A" } } → score + review
 * GET  /mock/history?phone=...                    → past mocks
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const config = require('../config');
const { getStore } = require('../store');
const questions = require('../lib/questions');
const scoring = require('../lib/scoring');
const { normalisePhone, cleanLetter, questionPayload } = require('../lib/utils');
const { resolveUser } = require('./auth');

const router = express.Router();

/* In-flight exams.
 *
 * The Map is only a cache. The authoritative copy lives in the database
 * (live_exams), because on Vercel the submit is regularly served by a
 * different function instance than the start: the Map is empty there and a
 * candidate who just finished the paper was told "that exam has expired" the
 * moment they pressed submit. See store.saveLiveExam()/getLiveExam(). */
const liveExams = new Map();
const EXAM_TTL_MS = 3 * 60 * 60 * 1000;

/** Normalise a live_exams row from any store driver back to the exam shape. */
function examFromRow(row) {
  if (!row) return null;
  const parse = (v) => {
    if (typeof v !== 'string') return v || [];
    try { return JSON.parse(v); } catch { return []; }
  };
  return {
    id: row.id,
    questions: parse(row.questions),
    createdAt: Number(row.created_at_ms),
    deadline: Number(row.deadline_ms),
    durationSec: Number(row.duration_sec),
    phone: row.phone || null,
    subjects: parse(row.subjects),
  };
}

/**
 * Draw `n` distinct questions from a pool, never reusing one.
 * A real paper never repeats an item, so neither do we.
 */
function drawFrom(pool, n, used) {
  const picked = [];
  let guard = 0;
  while (picked.length < n && picked.length < pool.length && guard++ < n * 30) {
    const q = pool[Math.floor(Math.random() * pool.length)];
    if (!q || used.has(q.id)) continue;
    used.add(q.id);
    picked.push(q);
  }
  return picked;
}

function pickMix(pool, count) {
  const picked = [];
  const used = new Set();
  // spread across years so a mock feels like a real paper
  const byYear = {};
  for (const q of pool) (byYear[q.year || 'unknown'] = byYear[q.year || 'unknown'] || []).push(q);
  const years = Object.keys(byYear).sort((a, b) => Number(b) - Number(a));

  let i = 0;
  while (picked.length < count && picked.length < pool.length) {
    const year = years[i % years.length];
    const bucket = byYear[year];
    const candidate = bucket[Math.floor(Math.random() * bucket.length)];
    if (candidate && !used.has(candidate.id)) {
      used.add(candidate.id);
      picked.push(candidate);
    }
    i++;
    if (i > count * 40) break; // safety valve
  }
  return picked;
}

router.post(
  '/mock/start',
  wrap(async (req, res) => {
    const body = req.body || {};
    // A browser session already knows who this is; the bot still sends phone.
    let sessionPhone = null;
    try {
      const found = await resolveUser(req);
      if (found) sessionPhone = found.user.phone;
    } catch { /* anonymous is fine */ }
    const subjects = Array.isArray(body.subjects) && body.subjects.length
      ? body.subjects.map((s) => questions.normaliseSubject(s)).filter(Boolean)
      : body.subject
      ? [questions.normaliseSubject(body.subject)].filter(Boolean)
      : ['English'];

    const total = Math.min(Math.max(Number(body.count) || 40, 5), 120);

    /* ---- the paywall: the same daily allowance as the practice bank -----
     * CBT practice used to start for anyone, unlimited — the "5 free
     * questions a day" limit lived only in past-questions practice, so a
     * non-paying account could sit CBT mocks all day. The paper itself is
     * never trimmed: a free student sits the normal full-length paper
     * ("Question 5 of 40", not "1 of 4"), and the allowance gates the
     * ANSWERS. Every question whose key the report reveals costs one unit,
     * exactly as the practice bank charges one unit per question it serves
     * with its answer. Anonymous visitors get the same five-question
     * allowance, counted per network address.
     */
    const store = await getStore();
    const today = scoring.lagosDate();

    let user = null;
    const phoneGuess = sessionPhone || safePhone(body.phone);
    if (phoneGuess) {
      try { user = await store.getUser(phoneGuess); } catch { user = null; }
    }
    const premiumNow = Boolean(user && scoring.isPremium(user, today));
    let remaining = null;
    if (!premiumNow) {
      const key = user ? user.phone : `anon:${req.get('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || 'unknown'}`;
      let usedToday = 0;
      try { usedToday = await store.countUsageToday(key, today); } catch { usedToday = 0; }
      remaining = Math.max(0, config.freeQuestionsPerDay - usedToday);
      if (remaining <= 0) {
        return res.status(402).json({
          ok: false,
          paywall: true,
          error: "You've used today's free questions.",
          message: user
            ? `Free accounts get ${config.freeQuestionsPerDay} questions a day. Upgrade to Premium for unlimited practice.`
            : `Sign in free for ${config.freeQuestionsPerDay} practice questions a day, or upgrade to Premium for unlimited.`,
          dailyLimit: config.freeQuestionsPerDay,
          dailyRemaining: 0,
          premium: false,
          price: {
            amount: config.premiumPriceKobo / 100,
            label: `₦${Math.round(config.premiumPriceKobo / 100).toLocaleString()} / year`,
            url: '/#/premium',
          },
        });
      }
    }
    const size = total;

    /* ---- what the paper may contain ---------------------------------
     * Real Use of English carries set-text (novel) questions and
     * comprehension passages, and myschool's simulator lets candidates switch
     * each on and off before the paper starts. Same here — both default ON,
     * so "practice English" produces a real paper mix instead of pure
     * grammar, which is exactly why the novel questions "never showed". */
    const includeNovel = body.includeNovel !== false;
    const includeComprehension = body.includeComprehension !== false;
    const usable = (subject) => {
      let pool = questions.getPool(subject);
      if (!includeNovel) pool = pool.filter((q) => !q.novel);
      if (!includeComprehension) pool = pool.filter((q) => !q.passage);
      return pool;
    };

    const perSubject = Math.max(1, Math.floor(size / subjects.length));

    const chosen = [];
    const used = new Set();
    for (const subject of subjects) {
      const pool = usable(subject);
      if (!pool.length) throw new ApiError(404, `${subject} has no questions yet`);
      const want = Math.min(perSubject, pool.length);
      if (subject === 'English' && includeNovel) {
        /* The real paper devotes about a fifth of Use of English to the set
         * text. Draw that share FIRST so the novel can never be crowded out
         * by a random draw from a 7,500-row grammar bank. */
        const novelPool = pool.filter((q) => q.novel);
        const novelWant = Math.min(novelPool.length, Math.max(1, Math.round(want * 0.2)));
        let got = 0;
        for (const q of drawFrom(novelPool, novelWant, used)) {
          chosen.push(q);
          got++;
        }
        for (const q of drawFrom(pool, want - got, used)) {
          chosen.push(q);
        }
      } else {
        for (const q of drawFrom(pool, want, used)) {
          chosen.push(q);
        }
      }
    }
    // top up to the requested size, cycling through every subject so a short
    // bank in one subject never stalls the paper. The top-up draw shares the
    // `used` set with the first pass, so a draw that lands on a question
    // already in the paper is retried rather than dropped.
    for (const subject of subjects) {
      if (chosen.length >= size) break;
      for (const q of drawFrom(usable(subject), size - chosen.length, used)) {
        chosen.push(q);
      }
    }

    const examId = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const secondsPerQuestion = Number(body.secondsPerQuestion) || 120;
    /* Exam time is the paper's clock, not a per-question allowance: practice
     * sits 35 minutes, the full mock sits 120 — like the real hall. */
    const durationMin = Number(body.durationMin);
    const durationSec = Number.isFinite(durationMin) && durationMin > 0
      ? Math.round(Math.min(durationMin, 240) * 60)
      : chosen.length * secondsPerQuestion;
    const deadline = Date.now() + durationSec * 1000;

    const examRecord = {
      id: examId,
      questions: chosen,
      createdAt: Date.now(),
      deadline,
      durationSec,
      phone: body.phone ? safePhone(body.phone) : sessionPhone,
      subjects,
    };
    liveExams.set(examId, examRecord);

    // Keep the authoritative copy in the database so a submit served by a
    // different instance can still find the paper. Failure here must not
    // block the exam: the Map still works for same-instance submits.
    try {
      const store = await getStore();
      if (typeof store.saveLiveExam === 'function') await store.saveLiveExam(examRecord);
      if (typeof store.purgeLiveExams === 'function') {
        await store.purgeLiveExams(Date.now() - EXAM_TTL_MS).catch(() => {});
      }
    } catch (err) {
      console.warn('[mock] could not persist live exam:', err.message);
    }

    // keep the map from leaking memory
    for (const [k, v] of liveExams) if (Date.now() - v.createdAt > EXAM_TTL_MS) liveExams.delete(k);

    res.json({
      ok: true,
      examId,
      total: chosen.length,
      /* How many questions this student may still answer with keys today.
         `remaining: null` means unlimited (Premium). The client uses this to
         bring the paywall at the same moment the practice bank does — the
         instant their free run is finished. */
      allowance: {
        limit: config.freeQuestionsPerDay,
        remaining,
        premium: premiumNow,
      },
      subjects,
      durationSec,
      deadline,
      secondsPerQuestion,
      questions: chosen.map((q) => questionPayload(q)),
      instructions: [
        `You have ${Math.round(durationSec / 60)} minutes for ${chosen.length} questions.`,
        'Answer all questions — there is no penalty for guessing.',
        'Tap your chosen option (A–D, or A–E on five-option English items), then Next. You can review before submitting.',
      ],
    });
  })
);

function safePhone(v) {
  try { return normalisePhone(v); } catch { return null; }
}

router.post(
  '/mock/submit',
  wrap(async (req, res) => {
    const body = req.body || {};
    const examId = String(body.examId || '');
    let exam = liveExams.get(examId);
    if (!exam) {
      // The submit landed on another instance (or after a cold start): the
      // paper is in the database, not in this process's Map.
      try {
        const store = await getStore();
        if (typeof store.getLiveExam === 'function') {
          exam = examFromRow(await store.getLiveExam(examId));
        }
      } catch (err) {
        console.warn('[mock] live exam lookup failed:', err.message);
      }
    }
    if (!exam) throw new ApiError(404, 'that exam has expired — start a new mock');
    // Beyond the hard TTL the paper is gone, not just missing from this process.
    if (exam.createdAt && Date.now() - exam.createdAt > EXAM_TTL_MS) {
      throw new ApiError(404, 'that exam has expired — start a new mock');
    }

    const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};

    /* Who is handing this in, and how many answer keys may this report
     * reveal? The rule is the practice bank's rule: every question delivered
     * WITH its key costs one unit of the day's five, counted server-side —
     * the browser never gets to decide. A free report therefore covers only
     * the questions the student answered within their allowance; everything
     * else stays locked instead of leaking through the review. */
    let phone = exam.phone;
    if (!phone && body.phone) phone = safePhone(body.phone);
    if (!phone) {
      try {
        const found = await resolveUser(req);
        if (found) phone = found.user.phone;
      } catch { /* anonymous */ }
    }
    const store = await getStore();
    const today = scoring.lagosDate();
    const usageKey = phone || `anon:${req.get('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || 'unknown'}`;
    let submitter = null;
    if (phone) {
      try { submitter = await store.getUser(phone); } catch { submitter = null; }
    }
    const premiumNow = Boolean(submitter && scoring.isPremium(submitter, today));
    let revealBudget = Infinity;
    if (!premiumNow) {
      let usedBefore = 0;
      try { usedBefore = await store.countUsageToday(usageKey, today); } catch { usedBefore = 0; }
      revealBudget = Math.max(0, config.freeQuestionsPerDay - usedBefore);
    }

    let correct = 0;
    const review = [];

    /* An item whose passage never reached us cannot be answered, so it must not
     * be marked. Both kinds below are excluded from the denominator AND from
     * the review score — previously every one counted as a wrong answer while
     * the CBT screen was telling the candidate "this item is not scored against
     * you", which was simply untrue. */
    const unanswerable = (q) =>
      (!q.passage && questions.isPassageDependent(q.question)) ||
      (!q.passage && !q.image && /\bgap labelled\b/i.test(String(q.question || '')));
    let scoredTotal = 0;

    for (const q of exam.questions) {
      const given = cleanLetter(answers[q.id]);
      /* Free reports carry only the questions the student actually took —
       * an unanswered row would hand over its key without spending anything,
       * the "half-empty paper farms the free five" hole. Answers sent beyond
       * the allowance (a hand-rolled client) get nothing back either.
       * Premium marks the whole paper, as ever. */
      if (!premiumNow) {
        if (!given) continue;
        if (revealBudget <= 0) continue;
        revealBudget -= 1;
      }
      const isCorrect = given === q.answer;
      const counted = !unanswerable(q);
      if (counted) scoredTotal++;
      if (isCorrect && counted) correct++;
      review.push({
        id: q.id,
        subject: q.subject,
        year: q.year,
        topic: q.topic || null,
        question: q.question,
        options: q.options,
        image: q.image || null,
        your_answer: given,
        correct_answer: q.answer,
        correct_option_text: q.options[q.answer],
        correct: counted && isCorrect,
        counted,
        explanation: q.explanation,
      });
    }

    // The report covers what was actually revealed: for a free student that
    // is their answered-within-allowance questions; for Premium it is the
    // whole paper. `paperTotal` keeps the full paper size visible either way.
    const total = review.length;
    const paperTotal = exam.questions.length;
    // `scoredTotal` excludes items with no passage to read. Guard against a
    // paper where every item was excluded.
    const marked = scoredTotal || total;
    const percent = marked ? Math.round((correct / marked) * 100) : 0;
    const durationS = Math.min(
      Math.round((Date.now() - (exam.deadline - exam.durationSec * 1000)) / 1000),
      exam.durationSec
    );

    // JAMB-style scaled score out of 400 (4 subjects × 100)
    const scaled = marked ? Math.round((correct / marked) * 400) : 0;

    const bySubject = {};
    for (const r of review) {
      bySubject[r.subject] = bySubject[r.subject] || { total: 0, correct: 0 };
      bySubject[r.subject].total++;
      if (r.correct) bySubject[r.subject].correct++;
    }

    // persist
    let examRow = null;
    if (phone) {
      const user = submitter;
      if (user) {
        examRow = await store.createMockExam({ phone, subject: exam.subjects.join(', '), total });
        await store.finishMockExam(examRow.id, {
          correct, score: scaled, durationS,
          // keep the answer sheet so the student can review an old paper
          review: review.map((r) => ({
            id: r.id, question: r.question, options: r.options,
            answer: r.correct_answer, given: r.your_answer || null,
            explanation: r.explanation || '', subject: r.subject,
            year: r.year || null, image: r.image || null,
          })),
        });
        // A mock is real practice: each item the student answered is recorded
        // against the question bank, so subject strength, accuracy and the
        // "never repeat a question" memory all move with mock performance too.
        if (typeof store.addAnswer === 'function') {
          for (const r of review) {
            if (!r.your_answer) continue; // skipped questions teach us nothing
            try {
              await store.addAnswer({
                phone,
                subject: r.subject,
                question_id: r.id,
                year: r.year || null,
                user_answer: r.your_answer,
                correct: Boolean(r.correct),
                points: r.correct ? 2 : 0,
                answered_on: scoring.lagosDate(),
              });
            } catch { /* one bad row must not lose the whole paper */ }
          }
        }

        // mocks also earn points: 2 per correct answer
        user.score = Number(user.score || 0) + correct * 2;
        scoring.applyStreak(user, scoring.lagosDate());
        await store.saveUser(user);
      }
    }

    /* Anonymous papers leave no `answers` rows, so their revealed questions
     * are counted through `usage_events` instead. Only what the report
     * actually revealed counts — same rule as the signed-in flow, where the
     * addAnswer rows above did the counting. A half-empty paper reveals (and
     * costs) nothing beyond the questions the student took. */
    if (!submitter) {
      for (const r of review) {
        try {
          await store.addUsage({ phone: usageKey, kind: 'cbt', question_id: r.id, used_on: scoring.lagosDate() });
        } catch { /* a counter row must never lose the paper */ }
      }
    }

    liveExams.delete(examId);
    try {
      const store = await getStore();
      if (typeof store.deleteLiveExam === 'function') await store.deleteLiveExam(examId);
    } catch { /* housekeeping only — the result is already graded */ }

    res.json({
      ok: true,
      examId,
      // the stored paper — this is the id "review an old paper" needs
      paperId: examRow ? examRow.id : null,
      finished: true,
      total,
      // the full paper — the report may cover fewer questions (free accounts)
      paperTotal,
      lockedCount: Math.max(paperTotal - total, 0),
      // `excluded` never counted toward the score, so it is not wrong either.
      excluded: total - (scoredTotal || total),
      scoredTotal: scoredTotal || total,
      correct,
      wrong: Math.max((scoredTotal || total) - correct, 0),
      percent,
      scaledScore: scaled,
      scaledOutOf: 400,
      // web client field names
      score: scaled,
      jambScore: scaled,
      skipped: review.filter((r) => !r.your_answer).length,
      /* Topic breakdown. A subject score of 7/10 tells a candidate nothing
       * actionable; "Genetics 1/4" tells them what to revise tonight. Only
       * topics with at least one marked question are reported, and "General"
       * is excluded because it is the absence of a topic, not one. */
      byTopic: (() => {
        const t = {};
        for (const r of review) {
          if (r.counted === false) continue;
          if (!r.topic || r.topic === 'General') continue;
          const key = `${r.subject} · ${r.topic}`;
          t[key] = t[key] || { subject: r.subject, topic: r.topic, total: 0, correct: 0 };
          t[key].total++;
          if (r.correct) t[key].correct++;
        }
        return Object.values(t)
          .map((v) => ({ ...v, percent: Math.round((v.correct / v.total) * 100) }))
          .sort((a, b) => a.percent - b.percent || b.total - a.total);
      })(),
      breakdown: Object.entries(bySubject).map(([subject, v]) => ({
        subject,
        total: v.total,
        correct: v.correct,
        percent: Math.round((v.correct / v.total) * 100),
      })),
      review: review.map((r) => ({
        id: r.id,
        question: r.question,
        options: r.options,
        image: r.image || null,
        answer: r.correct_answer,
        given: r.your_answer || null,
        explanation: r.explanation,
        subject: r.subject,
        year: r.year || null,
        topic: r.topic || null,
        correct: r.correct,
        // false = the item could not be answered and did not affect the score
        counted: r.counted,
      })),
      durationSec: durationS,
      bySubject: Object.entries(bySubject).map(([subject, v]) => ({
        subject, total: v.total, correct: v.correct,
        percent: Math.round((v.correct / v.total) * 100),
      })),
      grade:
        percent >= 80 ? 'Excellent 🏆' :
        percent >= 65 ? 'Very good 🎯' :
        percent >= 50 ? 'Fair — keep pushing 💪' :
        'Needs work — review the explanations 📚',
      // (the web-shaped `review` above is the one clients consume)
      saved: Boolean(examRow),
    });
  })
);

router.get(
  '/mock/history',
  wrap(async (req, res) => {
    let phone;
    try {
      phone = req.query.phone ? normalisePhone(req.query.phone) : null;
    } catch { phone = null; }
    if (!phone) {
      try {
        const found = await resolveUser(req);
        if (found) phone = found.user.phone;
      } catch { /* anonymous */ }
    }
    if (!phone) {
      return res.json({ ok: true, mocks: [] });
    }
    const store = await getStore();
    const rows = await store.mockExamsFor(phone, 20);
    res.json({
      ok: true,
      mocks: rows.map((r) => ({
        id: r.id,
        subject: r.subject,
        total: r.total,
        correct: r.correct,
        score: r.score,
        percent: r.total ? Math.round((r.correct / r.total) * 100) : 0,
        durationSec: r.duration_s,
        startedAt: r.started_at,
        finishedAt: r.finished_at,
      })),
    });
  })
);

router.get(
  '/mock/:id',
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ ok: false, error: 'Bad paper id' });

    let phone = null;
    try {
      const found = await resolveUser(req);
      if (found) phone = found.user.phone;
    } catch { /* anonymous */ }
    if (!phone) return res.status(401).json({ ok: false, error: 'Sign in to open a paper' });

    const store = await getStore();
    const row = await store.getMockExam(id);
    if (!row) return res.status(404).json({ ok: false, error: 'Paper not found' });
    if (row.phone !== phone) {
      return res.status(403).json({ ok: false, error: 'That paper belongs to another candidate' });
    }

    let review = [];
    try {
      review = row.review_json ? JSON.parse(row.review_json) : [];
    } catch { review = []; }

    res.json({
      ok: true,
      exam: {
        id: row.id,
        subject: row.subject,
        total: row.total,
        correct: row.correct,
        score: row.score,
        percent: row.total ? Math.round((row.correct / row.total) * 100) : 0,
        durationSec: row.duration_s,
        startedAt: row.started_at,
        finishedAt: row.finished_at,
      },
      review,
    });
  })
);


module.exports = router;
