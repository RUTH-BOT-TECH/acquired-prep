'use strict';

/**
 * POST /answer → answer a question (single source of truth for scoring).
 *
 * Body:
 * {
 *   "phone": "2348031234567",         // optional — without it, nothing is scored
 *   "question_id": "bio-00287",       // or send "subject" for a random question
 *   "subject": "biology",             // optional
 *   "answer": "B",                    // A|B|C|D  (or "option_a" / "1")
 *   "year": "2019"                    // optional
 * }
 *
 * The client NEVER needs to send the correct answer — we look it up server-side.
 * This closes the classic "change the answer in the request" cheat.
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const questions = require('../lib/questions');
const scoring = require('../lib/scoring');
const config = require('../config');
const {
  normalisePhone,
  cleanLetter,
  normaliseSubjects,
} = require('../lib/utils');
const { resolveUser } = require('./auth');

const router = express.Router();

function parseLetter(body) {
  const raw =
    body.answer ?? body.option ?? body.choice ?? body.selected_option ?? body.user_answer;
  if (raw === undefined || raw === null) return null;
  const direct = cleanLetter(raw);
  if (direct) return direct;
  const s = String(raw).trim();
  const m = s.match(/^(?:option[\s_-]*)?([a-d])(?:[).:\s-].*)?$/i);
  if (m) return m[1].toUpperCase();
  if (/^[1-4]$/.test(s)) return ['A', 'B', 'C', 'D'][Number(s) - 1];
  return null;
}

const PRAISE = [
  'You dey try! 🔥',
  "Sharp sharp! That's the JAMB spirit.",
  'Correct! Keep that energy.',
  'Na so! You are cooking 💪',
  'Well done — one more down.',
];

router.post(
  '/answer',
  wrap(async (req, res) => {
    const body = req.body || {};

    // ---- find the question -------------------------------------------
    let question = body.question_id ? questions.getById(String(body.question_id)) : null;
    if (!question) {
      const subject = questions.normaliseSubject(body.subject || 'Biology');
      if (!subject) throw new ApiError(400, 'provide a valid question_id or subject');
      question = questions.randomQuestion(subject, { year: body.year ? String(body.year) : null });
      if (!question) throw new ApiError(404, `no questions for ${subject}`);
    }

    const letter = parseLetter(body);
    const questionOut = {
      id: question.id,
      subject: question.subject,
      year: question.year,
      question: question.question,
      options: question.options,
    };

    // If there was no answer in the request → just hand the question back
    if (!letter) {
      return res.json({
        ok: true,
        answered: false,
        question: questionOut,
        message: 'No answer supplied — here is the question again.',
      });
    }

    // ---- grade --------------------------------------------------------
    const correct = letter === question.answer;
    const store = await getStore();
    const today = scoring.lagosDate();

    // Who is answering?
    //   1. an explicit body.phone  (the WhatsApp bot's flow)
    //   2. the session cookie      (a student on the website — this is the
    //                              normal case, and it was previously ignored)
    //   3. nobody                  (anonymous practice: graded, nothing saved)
    let phone = null;
    try {
      phone = body.phone ? normalisePhone(body.phone) : null;
    } catch {
      phone = null;
    }
    if (!phone) {
      try {
        const found = await resolveUser(req);
        if (found) phone = found.user.phone;
      } catch {
        // fall through to anonymous
      }
    }

    let user = phone ? await store.getUser(phone) : null;

    // auto-register unknown numbers: a student mid-quiz should never be blocked
    if (phone && !user) {
      user = {
        phone,
        name: null,
        score: 0,
        streak: 0,
        longest_streak: 0,
        last_answer_date: null,
        subjects: [question.subject],
        premium_until: null,
        is_banned: false,
        created_at: new Date().toISOString(),
      };
      user = await store.saveUser(user);
    }
    if (user?.is_banned) throw new ApiError(403, 'this account has been suspended');

    /* ---- the paywall -------------------------------------------------
     * A free account gets config.freeQuestionsPerDay graded answers a day.
     * When that runs out the request stops here, with 402 and the price, so
     * the client can send the student straight to the payment page.
     *
     * Previously this was only a *scoring* gate: past the limit the request
     * still returned `correct`, `correct_answer` and the explanation, and
     * simply did not add points. That meant anyone could keep practising all
     * day for free and only lose their leaderboard score — the limit was
     * decoration. The question is now withheld, not just the points.
     */
    if (user && (await isOverDailyLimit(store, user, today))) {
      const premium = scoring.isPremium(user, today);
      if (!premium) {
        return res.status(402).json({
          ok: false,
          paywall: true,
          error: "You've used today's free questions.",
          message: `Free accounts get ${config.freeQuestionsPerDay} questions a day. Upgrade to Premium for unlimited practice.`,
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

    let scoringResult = null;

    if (user && !(await isOverDailyLimit(store, user, today))) {
      scoring.applyStreak(user, today);

      const points = scoring.pointsForAnswer({ correct, streak: user.streak });
      user.score = Number(user.score || 0) + points;
      if (!user.subjects) user.subjects = [];
      if (!user.subjects.includes(question.subject)) {
        user.subjects = normaliseSubjects([...user.subjects, question.subject]);
      }
      user = await store.saveUser(user);

      await store.addAnswer({
        phone: user.phone,
        subject: question.subject,
        question_id: question.id,
        year: question.year,
        user_answer: letter,
        correct,
        points,
        answered_on: today,
      });

      scoringResult = {
        points,
        totalScore: user.score,
        streak: user.streak,
      };
    }

    const dailyLeft = user
      ? config.freeQuestionsPerDay - (await store.countUsageToday(user.phone, today))
      : null;

    res.json({
      ok: true,
      answered: true,
      correct,
      correct_answer: question.answer,
      correct_option_text: question.options[question.answer],
      your_answer: letter,
      explanation:
        question.explanation ||
        `The correct answer is *${question.answer} — ${question.options[question.answer]}*.`,
      question: questionOut,
      scoring: scoringResult
        ? {
            ...scoringResult,
            dailyRemaining: dailyLeft,
            dailyLimit: config.freeQuestionsPerDay,
          }
        : user
        ? { limited: true, dailyRemaining: Math.max(dailyLeft, 0), message: 'Daily free limit reached — upgrade to ACQUIRED PREP Premium for unlimited practice.' }
        : null,
      motivation: correct
        ? PRAISE[Math.floor(Math.random() * PRAISE.length)]
        : 'No wahala — mistakes are how you learn. Read the explanation and try the next one.',
      user: user
        ? {
            name: user.name,
            score: user.score,
            streak: user.streak,
            premium: scoring.isPremium(user, today),
          }
        : null,
    });
  })
);

async function isOverDailyLimit(store, user, today) {
  if (scoring.isPremium(user, today)) return false;
  const answeredToday = await store.countUsageToday(user.phone, today);
  return answeredToday >= config.freeQuestionsPerDay;
}

module.exports = router;
