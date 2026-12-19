'use strict';

/**
 * Study Rooms — question board.
 *
 * POST /community/questions               → ask a question (Premium)
 * GET  /community/questions               → the feed (any signed-in student)
 * GET  /community/questions/:id           → one question with its comments
 * POST /community/questions/:id/comments  → answer/discuss (Premium)
 * POST /community/questions/:id/helped    → the asker marks the solved comment
 * POST /community/report                  → report a question/comment
 * GET  /community/notifications           → "someone answered you"
 * POST /community/notifications/read      → mark them read
 *
 * Policy (decided with the owner): the board is READ-ABLE by every signed-in
 * student so free users see what they are missing, but posting and commenting
 * are Premium-only. Question images ride along as data URLs (same approach as
 * passport photos), capped at ~3 MB.
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { requireAuth, resolveUser } = require('./auth');
const { getCommunityDb } = require('../lib/communityDb');
const scoring = require('../lib/scoring');
const { SUBJECTS } = require('../lib/subjects');

const router = express.Router();

const SUBJECT_SLUGS = new Set(SUBJECTS.map((s) => s.slug).concat(['general']));
const IMAGE_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;

/** 402 with the house paywall shape (top-level `paywall: true`), false when blocked. */
function premiumGate(req, res) {
  const today = scoring.lagosDate();
  if (!scoring.isPremium(req.user, today)) {
    res.status(402).json({
      ok: false,
      paywall: true,
      error: 'This is for Premium students — upgrade to ask and answer questions.',
    });
    return false;
  }
  return true;
}

function cleanBody(v, max, min = 1) {
  const s = String(v || '').trim();
  if (s.length < min) throw new ApiError(400, 'Please write something first');
  if (s.length > max) throw new ApiError(400, `That is too long — keep it under ${max} characters`);
  return s;
}

router.get(
  '/community/questions',
  requireAuth,
  wrap(async (req, res) => {
    const db = await getCommunityDb();
    const subject = String(req.query.subject || '').trim();
    if (subject && !SUBJECT_SLUGS.has(subject)) throw new ApiError(400, 'unknown subject');
    const questions = await db.listQuestions({
      subject,
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.json({ ok: true, questions });
  })
);

router.post(
  '/community/questions',
  requireAuth,
  wrap(async (req, res) => {
    if (!premiumGate(req, res)) return;
    const body = req.body || {};
    const subject = String(body.subject || '').trim();
    if (!SUBJECT_SLUGS.has(subject)) throw new ApiError(400, 'Pick a subject for your question');
    const text = cleanBody(body.body, 2000, 5);
    let image = null;
    if (body.image) {
      const img = String(body.image);
      if (!IMAGE_RE.test(img) || img.length > 4_000_000) {
        throw new ApiError(400, 'The image must be a PNG, JPG or WEBP under 3 MB');
      }
      image = img;
    }
    const db = await getCommunityDb();
    const question = await db.createQuestion({
      userPhone: req.user.phone,
      userName: req.user.name || '',
      subject,
      body: text,
      image,
    });
    res.status(201).json({ ok: true, question });
  })
);

router.get(
  '/community/questions/:id',
  requireAuth,
  wrap(async (req, res) => {
    const db = await getCommunityDb();
    const question = await db.getQuestion(req.params.id);
    if (!question) throw new ApiError(404, 'That question no longer exists');
    const comments = await db.listComments(question.id);
    res.json({ ok: true, question, comments });
  })
);

router.post(
  '/community/questions/:id/comments',
  requireAuth,
  wrap(async (req, res) => {
    if (!premiumGate(req, res)) return;
    const db = await getCommunityDb();
    const question = await db.getQuestion(req.params.id);
    if (!question) throw new ApiError(404, 'That question no longer exists');
    const text = cleanBody((req.body || {}).body, 1000);
    const comment = await db.addComment({
      questionId: question.id,
      userPhone: req.user.phone,
      userName: req.user.name || '',
      body: text,
    });
    if (question.user_phone !== req.user.phone) {
      await db.createNotification({
        userPhone: question.user_phone,
        kind: 'answer',
        questionId: question.id,
        message: `${req.user.name || 'Someone'} commented on your ${question.subject.replace(/-/g, ' ')} question`,
      });
    }
    res.status(201).json({ ok: true, comment });
  })
);

router.post(
  '/community/questions/:id/helped',
  requireAuth,
  wrap(async (req, res) => {
    const db = await getCommunityDb();
    const question = await db.getQuestion(req.params.id);
    if (!question) throw new ApiError(404, 'That question no longer exists');
    if (question.user_phone !== req.user.phone) {
      throw new ApiError(403, 'Only the person who asked can mark it as helped');
    }
    const commentId = Number((req.body || {}).comment_id || 0);
    if (!commentId) throw new ApiError(400, 'comment_id is required');
    await db.markHelped(question.id, commentId);
    const comments = await db.listComments(question.id);
    res.json({ ok: true, question: await db.getQuestion(question.id), comments });
  })
);

router.post(
  '/community/report',
  requireAuth,
  wrap(async (req, res) => {
    const body = req.body || {};
    const kind = String(body.kind || '').trim();
    if (!['question', 'comment', 'user'].includes(kind)) throw new ApiError(400, 'kind must be question, comment or user');
    const targetId = String(body.target_id || '').trim().slice(0, 64);
    if (!targetId) throw new ApiError(400, 'target_id is required');
    const db = await getCommunityDb();
    await db.createReport({
      kind,
      targetId,
      reporterPhone: req.user.phone,
      reason: String(body.reason || '').trim().slice(0, 500),
    });
    res.status(201).json({ ok: true });
  })
);

router.get(
  '/community/notifications',
  requireAuth,
  wrap(async (req, res) => {
    const db = await getCommunityDb();
    const notifications = await db.listNotifications(req.user.phone, req.query.limit);
    res.json({ ok: true, notifications });
  })
);

router.post(
  '/community/notifications/read',
  requireAuth,
  wrap(async (req, res) => {
    const db = await getCommunityDb();
    await db.markNotificationsRead(req.user.phone);
    res.json({ ok: true });
  })
);

/**
 * DELETE /community/questions/:id — a student can remove their own question
 * (with its comments). Nobody else's. The board is theirs to clean up.
 */
router.delete(
  '/community/questions/:id',
  requireAuth,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(404, 'question not found');
    const db = await getCommunityDb();
    const q = await db.getQuestion(id);
    if (!q) throw new ApiError(404, 'question not found');
    if (q.user_phone !== req.user.phone) {
      throw new ApiError(403, 'you can only delete your own questions');
    }
    await db.deleteQuestion(q.id);
    res.json({ ok: true });
  })
);

module.exports = router;
