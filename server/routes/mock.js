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
const { getStore } = require('../store');
const questions = require('../lib/questions');
const scoring = require('../lib/scoring');
const { normalisePhone, cleanLetter, questionPayload } = require('../lib/utils');
const { resolveUser } = require('./auth');

const router = express.Router();

// in-flight exams live in memory (fast) but the result is persisted at submit
const liveExams = new Map();
const EXAM_TTL_MS = 3 * 60 * 60 * 1000;

/**
 * Draw `n` distinct questions spread across exam years.
 * A real paper never repeats an item, so neither do we.
 */
function drawDistinct(subject, n) {
  const picked = [];
  const used = new Set();
  let guard = 0;
  while (picked.length < n && guard++ < n * 30) {
    const q = questions.randomQuestion(subject);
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
    const perSubject = Math.max(1, Math.floor(total / subjects.length));

    const chosen = [];
    const used = new Set();
    for (const subject of subjects) {
      const available = questions.getStats().bySubject[subject] || 0;
      if (!available) throw new ApiError(404, `${subject} has no questions yet`);
      for (const q of drawDistinct(subject, Math.min(perSubject, available))) {
        if (used.has(q.id)) continue;
        used.add(q.id);
        chosen.push(q);
      }
    }
    // top up to the requested size, cycling through every subject so a short
    // bank in one subject never stalls the paper
    for (const subject of subjects) {
      if (chosen.length >= total) break;
      for (const q of drawDistinct(subject, total - chosen.length)) {
        if (used.has(q.id)) continue;
        used.add(q.id);
        chosen.push(q);
      }
    }

    const examId = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const secondsPerQuestion = Number(body.secondsPerQuestion) || 120;
    const durationSec = chosen.length * secondsPerQuestion;
    const deadline = Date.now() + durationSec * 1000;

    liveExams.set(examId, {
      id: examId,
      questions: chosen,
      createdAt: Date.now(),
      deadline,
      durationSec,
      phone: body.phone ? safePhone(body.phone) : sessionPhone,
      subjects,
    });

    // keep the map from leaking memory
    for (const [k, v] of liveExams) if (Date.now() - v.createdAt > EXAM_TTL_MS) liveExams.delete(k);

    res.json({
      ok: true,
      examId,
      total: chosen.length,
      subjects,
      durationSec,
      deadline,
      secondsPerQuestion,
      questions: chosen.map((q) => questionPayload(q)),
      instructions: [
        `You have ${Math.round(durationSec / 60)} minutes for ${chosen.length} questions.`,
        'Answer all questions — there is no penalty for guessing.',
        'Tap A, B, C or D, then Next. You can review before submitting.',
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
    const exam = liveExams.get(examId);
    if (!exam) throw new ApiError(404, 'that exam has expired — start a new mock');

    const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
    let correct = 0;
    const review = [];

    for (const q of exam.questions) {
      const given = cleanLetter(answers[q.id]);
      const isCorrect = given === q.answer;
      if (isCorrect) correct++;
      review.push({
        id: q.id,
        subject: q.subject,
        year: q.year,
        question: q.question,
        options: q.options,
        image: q.image || null,
        your_answer: given,
        correct_answer: q.answer,
        correct_option_text: q.options[q.answer],
        correct: isCorrect,
        explanation: q.explanation,
      });
    }

    const total = exam.questions.length;
    const percent = Math.round((correct / total) * 100);
    const durationS = Math.min(
      Math.round((Date.now() - (exam.deadline - exam.durationSec * 1000)) / 1000),
      exam.durationSec
    );

    // JAMB-style scaled score out of 400 (4 subjects × 100)
    const scaled = Math.round((correct / total) * 400);

    const bySubject = {};
    for (const r of review) {
      bySubject[r.subject] = bySubject[r.subject] || { total: 0, correct: 0 };
      bySubject[r.subject].total++;
      if (r.correct) bySubject[r.subject].correct++;
    }

    // persist
    let phone = exam.phone;
    if (!phone && body.phone) phone = safePhone(body.phone);
    if (!phone) {
      try {
        const found = await resolveUser(req);
        if (found) phone = found.user.phone;
      } catch { /* anonymous */ }
    }
    const store = await getStore();
    let examRow = null;
    if (phone) {
      const user = await store.getUser(phone);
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

    liveExams.delete(examId);

    res.json({
      ok: true,
      examId,
      // the stored paper — this is the id "review an old paper" needs
      paperId: examRow ? examRow.id : null,
      finished: true,
      total,
      correct,
      wrong: total - correct,
      percent,
      scaledScore: scaled,
      scaledOutOf: 400,
      // web client field names
      score: scaled,
      jambScore: scaled,
      skipped: review.filter((r) => !r.your_answer).length,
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
        correct: r.correct,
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
