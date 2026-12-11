'use strict';

/**
 * GET /leaderboard            → top 10 students by score
 * GET /leaderboard?limit=20&phone=234...  → with the caller's own rank
 */
const express = require('express');
const { wrap } = require('../middleware/error');
const { getStore } = require('../store');
const scoring = require('../lib/scoring');
const { normalisePhone } = require('../lib/utils');

const router = express.Router();

const maskPhone = (phone) => `•••••${String(phone).slice(-4)}`;

router.get(
  '/leaderboard',
  wrap(async (req, res, next) => {
    // a browser navigating here wants the page, not JSON
    const accept = req.get('accept') || '';
    if (accept.includes('text/html') && !req.query.format) return next();
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 3), 50);
    const store = await getStore();
    const top = await store.leaderboard(limit);
    const today = scoring.lagosDate();

    const entries = top.map((u, i) => ({
      position: i + 1,
      medal: i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null,
      name: u.name || 'Anonymous Student',
      phone: maskPhone(u.phone),
      score: Number(u.score || 0),
      streak: scoring.isStreakAlive(u, today) ? Number(u.streak || 0) : 0,
      premium: scoring.isPremium(u, today),
      subjects: Array.isArray(u.subjects) ? u.subjects : [],
    }));

    let me = null;
    if (req.query.phone) {
      try {
        const phone = normalisePhone(req.query.phone);
        const { rank, totalPlayers } = await store.rankOf(phone);
        me = { position: rank, totalPlayers };
      } catch { /* ignore bad phone */ }
    }

    // WhatsApp-ready text block
    const lines = ['🏆 *ACQUIRED PREP Leaderboard — Top ' + limit + '*', ''];
    if (entries.length === 0) {
      lines.push('Nobody has scored yet. Be the first! 🚀');
    } else {
      for (const e of entries) {
        const medal = e.medal ? `${e.medal} ` : `${e.position}. `;
        lines.push(`${medal}${e.name} — ${e.score} pts${e.streak > 1 ? ` 🔥${e.streak}` : ''}`);
      }
    }
    if (me?.position) {
      lines.push('', `You are #${me.position} of ${me.totalPlayers}. Keep climbing! 📈`);
    }

    res.json({
      ok: true,
      leaderboard: entries,
      you: me,
      whatsapp_text: lines.join('\n'),
    });
  })
);

module.exports = router;
