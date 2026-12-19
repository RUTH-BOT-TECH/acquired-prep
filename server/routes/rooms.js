'use strict';

/**
 * Study Rooms — voice rooms.
 *
 * GET  /rooms                       → the room list (live occupancy when possible)
 * POST /rooms/:slug/token           → LiveKit join token (Premium, not banned)
 * GET  /rooms/:slug/chat            → room text chat history
 * POST /rooms/:slug/chat            → say something in the room chat
 * POST /rooms/:slug/ban             → admin: ban a student from this room
 * POST /rooms/:slug/unban           → admin: lift the ban
 * POST /rooms/:slug/remove          → admin: kick someone out right now
 *
 * Voice is powered by LiveKit (LIVEKIT_URL / LIVEKIT_API_KEY /
 * LIVEKIT_API_SECRET). When LiveKit is not configured the board and chat
 * still work; joining a room explains the situation instead of breaking.
 * Safety: Premium-only, per-room bans are enforced at token issuance, and
 * admins can drop participants live via the RoomService API.
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { requireAuth } = require('./auth');
const { requireAdmin } = require('./admin');
const { getCommunityDb } = require('../lib/communityDb');
const livekit = require('../lib/livekit');
const scoring = require('../lib/scoring');
const { SUBJECTS } = require('../lib/subjects');

const router = express.Router();

// One voice room per subject + a general study hall. The LiveKit room name is
// namespaced so it can never collide with anything else on the account.
const ROOMS = [
  { slug: 'general', name: 'General study hall', emoji: '💬', group: 'All subjects' },
  ...SUBJECTS.map((s) => ({ slug: s.slug, name: s.name, emoji: s.emoji, group: s.group })),
];
const ROOM_BY_SLUG = new Map(ROOMS.map((r) => [r.slug, r]));
const liveRoomName = (slug) => `prep-${slug}`;

function roomOr404(slug) {
  const room = ROOM_BY_SLUG.get(String(slug || ''));
  if (!room) throw new ApiError(404, 'no such room');
  return room;
}

/** 402 with the house paywall shape (top-level `paywall: true`), false when blocked. */
function premiumGate(req, res) {
  if (!scoring.isPremium(req.user, scoring.lagosDate())) {
    res.status(402).json({
      ok: false,
      paywall: true,
      error: 'Voice rooms are for Premium students — upgrade to join.',
    });
    return false;
  }
  return true;
}

router.get(
  '/rooms',
  requireAuth,
  wrap(async (_req, res) => {
    let live = [];
    if (livekit.configured()) {
      try {
        live = await livekit.listRooms();
      } catch (err) {
        console.warn('[rooms] LiveKit occupancy unavailable:', err.message);
        live = []; // occupancy is a bonus, never a hard dependency
      }
    }
    // A room that exists in ListRooms is never empty. Use the reported count
    // when present; otherwise count heads directly so the list can never say
    // "0 in the room" while people are actually talking.
    const counts = new Map();
    for (const r of live) {
      let n = Number(r.numParticipants || 0);
      if (!n) {
        try {
          n = (await livekit.listParticipants(r.name)).length;
        } catch (err) {
          console.warn('[rooms] participant count failed for', r.name, err.message);
          n = 0;
        }
      }
      counts.set(r.name, n);
    }
    res.json({
      ok: true,
      voiceReady: livekit.configured(),
      rooms: ROOMS.map((r) => ({
        ...r,
        live: counts.get(liveRoomName(r.slug)) || 0,
      })),
    });
  })
);

router.post(
  '/rooms/:slug/token',
  requireAuth,
  wrap(async (req, res) => {
    const room = roomOr404(req.params.slug);
    if (!premiumGate(req, res)) return;
    const db = await getCommunityDb();
    if (await db.isBanned(liveRoomName(room.slug), req.user.phone)) {
      throw new ApiError(403, 'You are banned from this room');
    }
    if (!livekit.configured()) {
      throw new ApiError(503, 'Voice rooms are being set up — try again shortly');
    }
    const identity = `u${req.user.phone}`;
    const { token, url } = livekit.signToken({
      identity,
      name: req.user.name || 'Student',
      room: liveRoomName(room.slug),
      canPublish: true,
    });
    res.json({ ok: true, token, url, identity, name: req.user.name || 'Student', room: liveRoomName(room.slug) });
  })
);

router.get(
  '/rooms/:slug/chat',
  requireAuth,
  wrap(async (req, res) => {
    const room = roomOr404(req.params.slug);
    if (!premiumGate(req, res)) return;
    const db = await getCommunityDb();
    const messages = await db.listRoomMessages(liveRoomName(room.slug), {
      afterId: req.query.after,
      limit: req.query.limit,
    });
    res.json({ ok: true, messages });
  })
);

router.post(
  '/rooms/:slug/chat',
  requireAuth,
  wrap(async (req, res) => {
    const room = roomOr404(req.params.slug);
    if (!premiumGate(req, res)) return;
    const db = await getCommunityDb();
    if (await db.isBanned(liveRoomName(room.slug), req.user.phone)) {
      throw new ApiError(403, 'You are banned from this room');
    }
    const body = String((req.body || {}).body || '').trim();
    if (!body) throw new ApiError(400, 'Write a message first');
    if (body.length > 500) throw new ApiError(400, 'Keep room messages under 500 characters');
    const message = await db.createRoomMessage({
      room: liveRoomName(room.slug),
      userPhone: req.user.phone,
      userName: req.user.name || '',
      body,
    });
    res.status(201).json({ ok: true, message });
  })
);

router.post(
  '/rooms/:slug/ban',
  requireAdmin,
  wrap(async (req, res) => {
    const room = roomOr404(req.params.slug);
    const phone = String((req.body || {}).phone || '').trim();
    if (!phone) throw new ApiError(400, 'phone is required');
    const db = await getCommunityDb();
    await db.banUser(liveRoomName(room.slug), phone, String((req.body || {}).reason || '').slice(0, 300));
    if (livekit.configured()) {
      try {
        await livekit.removeParticipant(liveRoomName(room.slug), `u${phone}`);
      } catch {
        /* not in the room right now — the ban still holds at token time */
      }
    }
    res.json({ ok: true });
  })
);

router.post(
  '/rooms/:slug/unban',
  requireAdmin,
  wrap(async (req, res) => {
    const room = roomOr404(req.params.slug);
    const phone = String((req.body || {}).phone || '').trim();
    if (!phone) throw new ApiError(400, 'phone is required');
    const db = await getCommunityDb();
    await db.unbanUser(liveRoomName(room.slug), phone);
    res.json({ ok: true });
  })
);

router.post(
  '/rooms/:slug/remove',
  requireAdmin,
  wrap(async (req, res) => {
    const room = roomOr404(req.params.slug);
    const phone = String((req.body || {}).phone || '').trim();
    if (!phone) throw new ApiError(400, 'phone is required');
    if (!livekit.configured()) throw new ApiError(503, 'Voice rooms are not configured');
    await livekit.removeParticipant(liveRoomName(room.slug), `u${phone}`);
    res.json({ ok: true });
  })
);

module.exports = router;
