'use strict';

/**
 * GET /question            → random question (answer withheld)
 * GET /question?subject=biology&year=2019
 * GET /subjects           → all 25 UTME subjects with question counts
 * GET /years?subject=...  → available years
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const questions = require('../lib/questions');
const { getStore } = require('../store');
const { questionPayload, formatQuestionText } = require('../lib/utils');
const { resolveUser } = require('./auth');

/**
 * How much history we consult when avoiding repeats. 2,000 answers is more than
 * any student will answer in a year of daily practice, and the query is a cheap
 * indexed read.
 */
const SEEN_LIMIT = 2000;

const router = express.Router();

function resolveSubject(raw) {
  const subject = questions.normaliseSubject(raw);
  if (!subject) {
    throw new ApiError(400, 'unknown subject — use GET /subjects for the full list of 25 subjects');
  }
  return subject;
}

const questionHandler = wrap(async (req, res) => {
  const subject = resolveSubject(req.query.subject || 'Biology');
  const year = req.query.year ? String(req.query.year) : null;

  // Exam-safe by default: the answer is withheld unless explicitly asked for.
  // The website's practice screen opts in (?answer=true) so it can mark the
  // student's choice instantly without a second round-trip.
  const wantsAnswer = ['1', 'true', 'yes'].includes(String(req.query.answer || '').toLowerCase());

  // ?random=true  → plain random pick (used by the hero preview on the home page,
  //                 and anything that wants a question independent of a student)
  const wantRandom = ['1', 'true', 'yes'].includes(String(req.query.random || '').toLowerCase());

  let picked = { question: null, fresh: false, remaining: null };
  let seenCount = 0;

  if (wantRandom) {
    picked.question = questions.randomQuestion(subject, { year });
  } else {
    // A signed-in student never sees the same question twice until they have
    // worked through the whole subject — the same behaviour as a paper past-
    // questions booklet read from cover to cover.
    let seenIds = [];
    try {
      const found = await resolveUser(req);
      if (found) {
        const store = await getStore();
        // asked=? lets an offline client tell us what it has already served locally
        const asked = String(req.query.seen || '')
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
          .slice(0, SEEN_LIMIT);
        seenIds = (await store.recentQuestionIds(found.user.phone, SEEN_LIMIT)).concat(asked);
        seenCount = seenIds.length;
      } else {
        const asked = String(req.query.seen || '').split(',').map((v) => v.trim()).filter(Boolean);
        if (asked.length) seenIds = asked;
      }
    } catch (_err) {
      // Never let history lookup break practice — fall through to a plain pick.
      seenIds = [];
    }
    picked = questions.pickForStudent(subject, seenIds, { year });
    if (!picked.question) picked.question = questions.randomQuestion(subject, { year });
  }

  const q = picked.question;
  if (!q) throw new ApiError(404, `no questions available for ${subject} yet`);

  res.json({
    ok: true,
    question: questionPayload(q, wantsAnswer
      ? { answer: q.answer, explanation: q.explanation || '' }
      : {}),
    meta: {
      fresh: picked.fresh,          // never answered by this student before
      remaining: picked.remaining,  // unseen left in this pool (null when random)
      seen: seenCount,              // how many past answers we checked against
    },
    ...(req.query.format === 'text' ? { whatsapp_text: formatQuestionText(q) } : {}),
  });
});

router.get('/question', questionHandler);
router.get('/questions', questionHandler); // alias

/**
 * GET /subjects
 * The full 25-subject catalogue, grouped, with live question counts.
 */
router.get(
  '/subjects',
  wrap(async (_req, res) => {
    const stats = questions.getStats();
    const all = questions.getAllSubjects();

    const groups = {};
    for (const s of all) {
      groups[s.group] = groups[s.group] || [];
      groups[s.group].push({
        name: s.name,
        emoji: s.emoji,
        questions: s.questions,
        newestYear: stats.years[s.name]?.newest || null,
        file: s.file,
      });
    }

    res.json({
      ok: true,
      totalSubjects: all.length,
      totalQuestions: stats.total,
      compulsory: 'English',
      subjects: all.map((s) => ({
        name: s.name,
        group: s.group,
        emoji: s.emoji,
        questions: s.questions,
        newestYear: stats.years[s.name]?.newest || null,
        file: s.file,
      })),
      byGroup: groups,
    });
  })
);

router.get(
  '/years',
  wrap(async (req, res) => {
    const subject = req.query.subject ? resolveSubject(req.query.subject) : null;
    if (subject) return res.json({ ok: true, subject, years: questions.getYears(subject) });
    res.json({
      ok: true,
      years: Object.fromEntries(questions.getSubjects().map((s) => [s, questions.getYears(s)])),
    });
  })
);

module.exports = router;
