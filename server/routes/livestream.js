'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { requireAuth } = require('./auth');
const { requireAdmin } = require('./admin');
const { getStore } = require('../store');
const livekit = require('../lib/livekit');
const scoring = require('../lib/scoring');
const mailer = require('../lib/mailer');
const notify = require('../lib/notify');

const router = express.Router();
const roomFor = (id) => `prep-live-${String(id).replace(/[^a-zA-Z0-9-]/g, '')}`;
const getLiveStream = async () => (await getStore()).getSetting('live_stream');
const setLiveStream = async (stream) => (await getStore()).setSetting('live_stream', stream);
const publicStream = (stream) => stream && stream.active ? {
  id: stream.id, title: stream.title, startedAt: stream.startedAt,
} : null;

router.get('/livestream/active', requireAuth, wrap(async (_req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ ok: true, stream: publicStream(await getLiveStream()) });
}));

router.post('/livestream/watch-token', requireAuth, wrap(async (req, res) => {
  if (!scoring.isPremium(req.user, scoring.lagosDate())) {
    return res.status(402).json({ ok: false, paywall: true, error: 'Livestreams are for Premium students — upgrade to watch.' });
  }
  const stream = await getLiveStream();
  if (!stream || !stream.active) throw new ApiError(404, 'There is no live class right now');
  if (!livekit.configured()) throw new ApiError(503, 'Livestream service is being set up — try again shortly');
  const { token, url } = livekit.signToken({
    identity: `watch-${req.user.phone}`, name: req.user.name || 'Student',
    room: roomFor(stream.id), canPublish: false,
  });
  res.json({ ok: true, token, url, stream: publicStream(stream) });
}));

router.get('/admin/livestream', requireAdmin, wrap(async (_req, res) => {
  res.json({ ok: true, configured: livekit.configured(), stream: publicStream(await getLiveStream()) });
}));

router.post('/admin/livestream/start', requireAdmin, wrap(async (req, res) => {
  if (!livekit.configured()) throw new ApiError(503, 'Livestream is unavailable until LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET are configured');
  const title = String((req.body || {}).title || '').trim().slice(0, 100);
  if (!title) throw new ApiError(400, 'Add a title for the live class');
  const previous = await getLiveStream();
  if (previous && previous.active) throw new ApiError(409, 'A livestream is already active');

  const stream = { id: crypto.randomBytes(9).toString('hex'), title, startedAt: new Date().toISOString(), active: true };
  await setLiveStream(stream);
  const room = roomFor(stream.id);
  const { token, url } = livekit.signToken({
    identity: `teacher-${stream.id}`, name: 'Teacher', room, canPublish: true,
  });

  const store = await getStore();
  const snapshot = await store.adminSnapshot();
  const students = (snapshot.users || []).filter((u) => !u.is_seed);
  const emailByPhone = new Map((snapshot.credentials || []).map((c) => [c.phone, c.email]));
  const community = require('../lib/communityDb');
  const communityDb = await community.getCommunityDb();
  const watchPath = '/#/live';
  const message = `Live class now: ${title}. Premium students can watch in the app.`;
  const channels = (req.body || {}).channels || {};
  const delivery = { inApp: students.length, emailSent: 0, smsSent: 0, emailSkipped: 0, smsSkipped: 0 };

  // In-app notice is always delivered. Email/SMS are optional, explicitly
  // selected by the admin, and use only stored student contact details.
  await Promise.all(students.map((student) => communityDb.createNotification({
    userPhone: student.phone, kind: 'livestream', message,
  })));
  if (channels.email || channels.sms) {
    const base = String(process.env.PUBLIC_BASE_URL || 'https://acquiredprep.com.ng').replace(/\/$/, '');
    const text = `${message}\n\nOpen the app: ${base}${watchPath}`;
    for (let i = 0; i < students.length; i += 12) {
      const batch = students.slice(i, i + 12);
      const results = await Promise.all(batch.map(async (student) => {
        let emailSent = false; let smsSent = false;
        if (channels.email) {
          const email = emailByPhone.get(student.phone);
          if (email) emailSent = (await mailer.send({
            to: email, subject: `Live class: ${title}`,
            text,
            html: `<p>${escapeHtml(message)}</p><p><a href="${escapeHtml(base + watchPath)}">Open ACQUIRED PREP</a></p>`,
          })).ok;
        }
        if (channels.sms) {
          try { await notify.sendSms(student.phone, text); smsSent = true; } catch (err) { console.warn('[livestream] SMS notice failed:', err.message); }
        }
        return { emailSent, smsSent };
      }));
      for (const r of results) {
        if (channels.email) r.emailSent ? delivery.emailSent++ : delivery.emailSkipped++;
        if (channels.sms) r.smsSent ? delivery.smsSent++ : delivery.smsSkipped++;
      }
    }
  }
  res.status(201).json({ ok: true, stream: publicStream(stream), token, url, room, delivery });
}));

router.post('/admin/livestream/stop', requireAdmin, wrap(async (_req, res) => {
  const stream = await getLiveStream();
  if (!stream || !stream.active) throw new ApiError(404, 'No active livestream');
  await setLiveStream({ ...stream, active: false, endedAt: new Date().toISOString() });
  if (livekit.configured()) {
    try { await livekit.deleteRoom(roomFor(stream.id)); }
    catch (err) { console.warn('[livestream] unable to close LiveKit room:', err.message); }
  }
  res.json({ ok: true, stream: null });
}));

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

module.exports = router;
