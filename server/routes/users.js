'use strict';

/**
 * POST /user/register            → create/lookup a student
 * GET  /user/score?phone=...     → score, streak, accuracy, rank
 * POST /user/score/update        → explicit score delta (used by the bot's
 *                                  `SCORE` command and by admin tooling)
 * POST /user/subjects            → save the subjects a student picked
 * GET  /user/profile?phone=...   → full record (safe fields only)
 * GET  /user/progress?phone=...  → full per-subject progress report
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { resolveUser } = require('./auth');
const { getStore } = require('../store');
const scoring = require('../lib/scoring');
const config = require('../config');
const {
  normalisePhone,
  cleanName,
  normaliseSubjects,
} = require('../lib/utils');

const router = express.Router();

const publicUser = (u, today = scoring.lagosDate()) => ({
  phone: u.phone,
  name: u.name,
  score: Number(u.score || 0),
  streak: scoring.isStreakAlive(u, today) ? Number(u.streak || 0) : 0,
  longestStreak: Number(u.longest_streak || 0),
  subjects: u.subjects || [],
  premium: scoring.isPremium(u, today),
  premiumUntil: u.premium_until || null,
  createdAt: u.created_at,
});

router.post(
  '/user/register',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = normalisePhone(body.phone || body.whatsapp || body.number);
    const name = cleanName(body.name);
    const subjects = normaliseSubjects(body.subjects);

    const store = await getStore();
    let user = await store.getUser(phone);
    let isNew = false;

    if (!user) {
      isNew = true;
      user = {
        phone,
        name,
        score: 0,
        streak: 0,
        longest_streak: 0,
        last_answer_date: null,
        subjects,
        premium_until: null,
        is_banned: false,
        created_at: new Date().toISOString(),
      };
    } else {
      if (name) user.name = name;
      if (subjects.length) user.subjects = normaliseSubjects([...(user.subjects || []), ...subjects]);
    }

    user = await store.saveUser(user);
    const today = scoring.lagosDate();

    res.status(isNew ? 201 : 200).json({
      ok: true,
      isNew,
      message: isNew
        ? `Welcome to ACQUIRED PREP${name ? ', ' + name : ''}! 🎓`
        : `Welcome back${user.name ? ', ' + user.name : ''}!`,
      user: publicUser(user, today),
      exam: scoring.examCountdown(today),
      subjectsAvailable: config.subjectList,
      dailyLimit: config.freeQuestionsPerDay,
    });
  })
);

router.get(
  '/user/score',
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
    if (!phone) throw new ApiError(400, 'sign in, or pass ?phone=');
    const store = await getStore();
    const user = await store.getUser(phone);
    if (!user) throw new ApiError(404, 'student not found — register first');

    const today = scoring.lagosDate();
    const stats = await store.statsFor(phone);
    const { rank, totalPlayers } = await store.rankOf(phone);
    const answeredToday = await store.countAnswersToday(phone, today);

    res.json({
      ok: true,
      user: publicUser(user, today),
      progress: {
        answered: stats.answered,
        correct: stats.correct,
        wrong: stats.wrong,
        accuracy: stats.accuracy,
        bySubject: stats.bySubject,
        answeredToday,
        dailyLimit: config.freeQuestionsPerDay,
        dailyRemaining: Math.max(config.freeQuestionsPerDay - answeredToday, 0),
      },
      rank: { position: rank, totalPlayers },
      exam: scoring.examCountdown(today),
    });
  })
);

router.post(
  '/user/score/update',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = normalisePhone(body.phone);
    const delta = Number(body.delta ?? body.points ?? body.score);
    if (!Number.isFinite(delta)) {
      throw new ApiError(400, 'send { phone, delta } — e.g. { "delta": 10 } or { "delta": -5 }');
    }
    if (Math.abs(delta) > 10_000) throw new ApiError(400, 'delta is unrealistically large');

    const store = await getStore();
    const user = await store.getUser(phone);
    if (!user) throw new ApiError(404, 'student not found — register first');

    user.score = Math.max(0, Number(user.score || 0) + Math.trunc(delta));
    const saved = await store.saveUser(user);

    res.json({
      ok: true,
      message: `Score ${delta >= 0 ? '+' : ''}${Math.trunc(delta)} → ${saved.score}`,
      user: publicUser(saved),
    });
  })
);

router.post(
  '/user/subjects',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = normalisePhone(body.phone);
    const subjects = normaliseSubjects(body.subjects);
    if (!subjects.length) throw new ApiError(400, 'send { phone, subjects: ["biology", ...] }');

    const store = await getStore();
    const user = await store.getUser(phone);
    if (!user) throw new ApiError(404, 'student not found — register first');

    user.subjects = subjects;
    const saved = await store.saveUser(user);

    res.json({ ok: true, subjects: saved.subjects, user: publicUser(saved) });
  })
);

router.get(
  '/user/profile',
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
    if (!phone) throw new ApiError(400, 'sign in, or pass ?phone=');
    const store = await getStore();
    const user = await store.getUser(phone);
    if (!user) throw new ApiError(404, 'student not found');
    const today = scoring.lagosDate();
    const stats = await store.statsFor(phone);
    res.json({ ok: true, user: publicUser(user, today), progress: stats });
  })
);

/**
 * GET /user/progress?phone=234...
 * Full per-subject progress report — powers the bot's PROGRESS command and the
 * premium "detailed progress report" promise.
 */
router.get(
  '/user/progress',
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
    if (!phone) throw new ApiError(400, 'sign in, or pass ?phone=');
    const store = await getStore();
    const user = await store.getUser(phone);
    if (!user) throw new ApiError(404, 'student not found — register first');

    const today = scoring.lagosDate();
    const stats = await store.statsFor(phone);
    const { rank, totalPlayers } = await store.rankOf(phone);
    const answers = await store.userAnswers(phone);

    const perSubject = Object.entries(stats.bySubject)
      .map(([subject, s]) => ({
        subject,
        answered: s.answered,
        correct: s.correct,
        wrong: s.answered - s.correct,
        accuracy: s.answered ? Math.round((s.correct / s.answered) * 100) : 0,
        verdict:
          !s.answered ? 'not started'
          : s.correct / s.answered >= 0.75 ? 'strong'
          : s.correct / s.answered >= 0.5 ? 'improving'
          : 'needs work',
      }))
      .sort((a, b) => b.answered - a.answered);

    const byDay = {};
    for (const a of answers) {
      byDay[a.answered_on] = byDay[a.answered_on] || { answered: 0, correct: 0 };
      byDay[a.answered_on].answered++;
      if (a.correct) byDay[a.answered_on].correct++;
    }
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = scoring.addDays(today, -i);
      last7.push({ date: d, ...(byDay[d] || { answered: 0, correct: 0 }) });
    }

    const graded = perSubject.filter((s) => s.answered >= 3);
    const weakest = graded.slice().sort((a, b) => a.accuracy - b.accuracy)[0] || null;
    const strongest = graded.slice().sort((a, b) => b.accuracy - a.accuracy)[0] || null;
    const exam = scoring.examCountdown(today);

    const lines = [
      '📈 *Your ACQUIRED PREP Progress Report*',
      '━━━━━━━━━━━━━━━',
      `👤 ${user.name || 'Student'}`,
      `✅ Correct: ${stats.correct}   ❌ Wrong: ${stats.wrong}`,
      `🎯 Accuracy: ${stats.accuracy}%`,
      `🔥 Streak: ${scoring.isStreakAlive(user, today) ? user.streak : 0} days`,
      '━━━━━━━━━━━━━━━',
    ];
    if (perSubject.length) {
      lines.push('*By subject:*');
      for (const s of perSubject) {
        const filled = Math.round(s.accuracy / 20);
        lines.push(`${s.subject}: ${'█'.repeat(filled)}${'░'.repeat(5 - filled)} ${s.accuracy}% (${s.answered} done)`);
      }
      lines.push('━━━━━━━━━━━━━━━');
    }
    if (rank) lines.push(`🏅 Rank: #${rank} of ${totalPlayers}`);
    lines.push(`⏳ JAMB 2027: ${exam.daysLeft} days left`);
    lines.push("Keep pushing! You've got this! 🚀");

    res.json({
      ok: true,
      user: publicUser(user, today),
      summary: {
        answered: stats.answered,
        correct: stats.correct,
        wrong: stats.wrong,
        accuracy: stats.accuracy,
        subjectsPracticed: perSubject.length,
        rank,
        totalPlayers,
      },
      perSubject,
      last7Days: last7,
      insights: {
        strongestSubject: strongest ? strongest.subject : null,
        weakestSubject: weakest ? weakest.subject : null,
        advice: weakest
          ? `Focus more on ${weakest.subject} — you are scoring ${weakest.accuracy}% there.`
          : 'Answer at least 3 questions in a subject to unlock insights.',
      },
      exam,
      whatsapp_text: lines.join('\n'),
    });
  })
);

/** Bot convenience: look a student up by the name they typed at onboarding. */
router.get(
  '/user/find',
  wrap(async (req, res) => {
    const name = cleanName(req.query.name);
    if (!name) throw new ApiError(400, 'name is required');
    const store = await getStore();
    const user = await store.findUserByName(name);
    if (!user) throw new ApiError(404, 'no student with that name');
    res.json({ ok: true, user: publicUser(user) });
  })
);

module.exports = router;
