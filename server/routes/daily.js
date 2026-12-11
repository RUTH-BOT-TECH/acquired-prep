'use strict';

/**
 * GET  /daily-question?subject=biology       → question of the day (public)
 * GET  /daily-question?subject=biology&answer=true&phone=234...  → with answer + explanation
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const questions = require('../lib/questions');
const scoring = require('../lib/scoring');
const { normalisePhone, questionPayload, formatQuestionText } = require('../lib/utils');
const config = require('../config');

const router = express.Router();

async function buildDaily(rawSubject, date) {
  const subject = questions.normaliseSubject(rawSubject);
  if (!subject) throw new ApiError(400, 'unknown subject');

  const store = await getStore();
  let pick = await store.getDaily(subject, date);
  if (!pick) {
    const q = questions.dailyQuestion(subject, date);
    if (!q) throw new ApiError(404, `no questions for ${subject}`);
    pick = await store.setDaily(subject, date, q.id);
  }
  const question = questions.getById(pick.question_id) || questions.dailyQuestion(subject, date);
  return { subject, question, date };
}

router.get(
  '/daily-question',
  wrap(async (req, res) => {
    const date = scoring.lagosDate();
    const { subject, question } = await buildDaily(req.query.subject || 'Biology', date);

    const wantsAnswer =
      ['1', 'true', 'yes'].includes(String(req.query.answer || '').toLowerCase()) ||
      Boolean(req.query.phone);

    const body = {
      ok: true,
      date,
      subject,
      question: questionPayload(question),
    };

    if (wantsAnswer) {
      body.answer = question.answer;
      body.correct_option_text = question.options[question.answer];
      body.explanation = question.explanation;
    }

    if (req.query.format === 'text') {
      body.whatsapp_text =
        `*Question of the Day — ${subject}* (${date})\n\n` + formatQuestionText(question);
    }

    if (req.query.phone) {
      try {
        const store = await getStore();
        const phone = normalisePhone(req.query.phone);
        const user = await store.getUser(phone);
        body.greeting = user?.name ? `Good morning ${user.name}!` : 'Good morning!';
        body.exam = scoring.examCountdown();
      } catch {
        /* a bad phone should never block the daily question */
      }
    }

    res.json(body);
  })
);

/** All four subjects in one call — handy for the 6am broadcast job. */
router.get(
  '/daily-questions',
  wrap(async (_req, res) => {
    const date = scoring.lagosDate();
    const out = {};
    for (const subject of questions.getSubjects()) {
      const { question } = await buildDaily(subject, date);
      out[subject] = questionPayload(question);
    }
    res.json({ ok: true, date, exam: scoring.examCountdown(), questions: out });
  })
);

router.get(
  '/daily-questions/all',
  wrap(async (_req, res) => {
    const date = scoring.lagosDate();
    const full = {};
    for (const subject of questions.getSubjects()) {
      const { question } = await buildDaily(subject, date);
      full[subject] = {
        ...questionPayload(question),
        answer: question.answer,
        correct_option_text: question.options[question.answer],
        explanation: question.explanation,
      };
    }
    res.json({ ok: true, date, premium: true, price: `₦${config.premiumPriceKobo / 100}`, questions: full });
  })
);

module.exports = router;
