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
const scoring = require('../lib/scoring');
const config = require('../config');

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
  const topic = req.query.topic ? String(req.query.topic) : null;
  /* ?exam=WAEC and ?novel=Wounds to Wings. Both were already sitting on every
   * row in the bank (exam_type, novel) and neither could be reached: the whole
   * 2,882-row WAEC English set and all 126 set-text questions were served
   * randomly among the JAMB ones, so a candidate revising for WAEC could not
   * ask for WAEC. Empty string means "no filter", not "filter on blank". */
  const exam = req.query.exam ? String(req.query.exam).trim() : null;
  const novel = req.query.novel ? String(req.query.novel).trim() : null;

  // Exam-safe by default: the answer is withheld unless explicitly asked for.
  // The website's practice screen opts in (?answer=true) so it can mark the
  // student's choice instantly without a second round-trip.
  const askedForAnswer = ['1', 'true', 'yes'].includes(String(req.query.answer || '').toLowerCase());

  /* ---- the paywall -------------------------------------------------
   * `?answer=true` used to be unconditional, which meant the entire bank
   * could be read for free by anyone who added it to the URL — no answer
   * recorded, no limit, no paywall. The limit lived only on /answer, and the
   * practice screen never called /answer at all.
   *
   * The key is now withheld unless the caller has an account that is within
   * its daily free allowance or holds Premium. Each question served this way
   * is recorded, so "5 free questions" is 5 questions, not 5 clicks.
   */
  let student = null;
  try {
    student = await resolveUser(req);
  } catch (_err) {
    student = null;
  }

  const premiumNow = Boolean(student && scoring.isPremium(student.user, scoring.lagosDate()));
  let withinAllowance = false;
  if (student && !premiumNow) {
    try {
      const store = await getStore();
      const answeredToday = await store.countUsageToday(student.user.phone, scoring.lagosDate());
      withinAllowance = answeredToday < config.freeQuestionsPerDay;
    } catch (_err) {
      withinAllowance = false;
    }
  }

  const wantsAnswer = askedForAnswer && (premiumNow || withinAllowance);

  // ?random=true  → plain random pick (used by the hero preview on the home page,
  //                 and anything that wants a question independent of a student)
  const wantRandom = ['1', 'true', 'yes'].includes(String(req.query.random || '').toLowerCase());

  let picked = { question: null, fresh: false, remaining: null };
  let seenCount = 0;

  if (wantRandom) {
    picked.question = questions.randomQuestion(subject, { year, topic, exam, novel });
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
    picked = questions.pickForStudent(subject, seenIds, { year, topic, exam, novel });
    if (!picked.question) picked.question = questions.randomQuestion(subject, { year, topic, exam, novel });
  }

  const q = picked.question;
  if (!q) throw new ApiError(404, `no questions available for ${subject} yet`);

  /* A question served *with its key* is a graded question from the student's
   * point of view, so it counts against the daily allowance. Counting here —
   * not on reveal — is what makes "5 a day" mean 5 and not 500: the browser
   * never gets to decide whether it happened. */
  if (wantsAnswer && student && !premiumNow) {
    try {
      const store = await getStore();
      await store.addUsage({
        phone: student.user.phone,
        kind: 'practice',
        question_id: q.id,
        used_on: scoring.lagosDate(),
      });
    } catch (err) {
      // never break practice because a counter would not write
      console.warn('[practice] could not record served question:', err.message);
    }
  }

  res.json({
    ok: true,
    /* Why the key is absent has to be explicit. A client that only knows
     * "there is no answer" cannot tell "you have used your five" apart from
     * "this question has no key in the bank", and would show the paywall to a
     * paid account the moment the database hiccups. Anonymous callers are a
     * separate case again: they were never entitled to a key, so they are not
     * "capped", they are "anonymous". */
    locked: !wantsAnswer && !premiumNow ? (student ? 'capped' : 'anonymous') : null,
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

/**
 * GET /exams?subject=English → which exam bodies actually exist, with counts.
 *
 * The bank has carried `exam_type` on every row since the first harvest, but
 * nothing ever read it, so 2,882 WAEC English questions and 270 NECO ones were
 * indistinguishable from JAMB in the UI. This endpoint is what lets the client
 * offer "WAEC" as a choice only where WAEC questions exist, instead of showing
 * an empty tab on the 23 subjects that are pure JAMB.
 */
router.get(
  '/exams',
  wrap(async (req, res) => {
    const subject = req.query.subject ? resolveSubject(req.query.subject) : null;
    const rows = questions.allServed(subject);

    const tally = {};
    for (const q of rows) {
      const key = q.exam_type || 'JAMB UTME';
      tally[key] = tally[key] || { exam: key, questions: 0, years: {} };
      tally[key].questions += 1;
      if (q.year) tally[key].years[q.year] = (tally[key].years[q.year] || 0) + 1;
    }

    const exams = Object.values(tally)
      .map((e) => ({
        exam: e.exam,
        questions: e.questions,
        years: Object.keys(e.years).map(Number).sort((a, b) => a - b),
      }))
      .sort((a, b) => b.questions - a.questions);

    res.json({ ok: true, subject, exams });
  })
);

/**
 * GET /novels?subject=English → the set texts carried in the bank.
 *
 * Same reasoning as /exams. One text is one study surface; the client lists the
 * ones we can actually serve rather than a hard-coded list that drifts.
 */
router.get(
  '/novels',
  wrap(async (req, res) => {
    const subject = req.query.subject ? resolveSubject(req.query.subject) : null;
    const rows = questions.allServed(subject);

    const tally = {};
    for (const q of rows) {
      if (!q.novel) continue;
      tally[q.novel] = tally[q.novel] || { title: q.novel, subject: q.subject, questions: 0, chapters: new Set() };
      tally[q.novel].questions += 1;
      const ch = /\[Ch\.\s*(\d+)/.exec(q.explanation || '');
      if (ch) tally[q.novel].chapters.add(Number(ch[1]));
    }

    const novels = Object.values(tally).map((n) => ({
      title: n.title,
      subject: n.subject,
      questions: n.questions,
      chapters: [...n.chapters].sort((a, b) => a - b),
    }));

    res.json({ ok: true, subject, novels });
  })
);

/**
 * GET /novels/:title/chapters → questions per chapter for one text.
 *
 * The chapter number lives in the explanation ("[Ch. 4, Reasons and Reality,
 * pp. 23–30]") because that is where a student needs to see it. This reads the
 * same string back out so the study guide can show a real count next to each
 * chapter instead of a hopeful one.
 */
router.get(
  '/novels/:title/chapters',
  wrap(async (req, res) => {
    const title = decodeURIComponent(req.params.title);
    const rows = questions.allServed().filter(
      (q) => String(q.novel || '').toLowerCase() === title.toLowerCase()
    );

    const tally = {};
    let unplaced = 0;
    for (const q of rows) {
      const m = /\[Ch\.\s*(\d+)/.exec(q.explanation || '');
      if (m) {
        const n = Number(m[1]);
        tally[n] = (tally[n] || 0) + 1;
      } else {
        unplaced += 1;
      }
    }

    const chapters = Object.keys(tally)
      .map(Number)
      .sort((a, b) => a - b)
      .map((n) => ({ chapter: n, questions: tally[n] }));

    res.json({ ok: true, title, total: rows.length, chapters, general: unplaced });
  })
);

/**
 * GET /topics?subject=Biology → every topic in the subject with a count.
 * This is what makes "Topic by Topic" possible: without it a candidate
 * revising photosynthesis reads 598 Biology questions to find the eleven.
 */
router.get(
  '/topics',
  wrap(async (req, res) => {
    const subject = resolveSubject(req.query.subject || 'Biology');
    const { topics, total } = questions.getTopics(subject);
    res.json({ ok: true, subject, total, topics });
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
