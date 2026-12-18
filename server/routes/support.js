'use strict';

/**
 * Customer care, API side.
 *
 *   POST /support/message          — public: a student logs a complaint (the
 *                                    bot answers what it can; everything is
 *                                    saved as a ticket either way).
 *   GET  /support/tickets          — admin: the complaint queue.
 *   POST /support/tickets/:id/resolve — admin: mark a complaint rectified.
 *
 * The message route is PUBLIC on purpose: a student who cannot log in must
 * still be able to complain. Phone number is required so we can reply.
 */

const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { requireAdmin } = require('./admin');
const { getStore } = require('../store');
const support = require('../lib/support');

const router = express.Router();

router.post(
  '/support/message',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = String(body.phone || '').trim();
    const message = String(body.message || '').trim();
    if (!phone || phone.length < 7) {
      throw new ApiError(422, 'enter your phone number so we can reach you');
    }
    if (!message || message.length < 3) {
      throw new ApiError(422, 'write your complaint or question first');
    }
    if (message.length > 2000) {
      throw new ApiError(422, 'that message is too long — keep it under 2,000 characters');
    }
    const result = await support.logMessage({
      phone,
      name: body.name ? String(body.name).trim() : null,
      message,
    });
    res.json({
      ok: true,
      reply: result.reply,
      answered: result.answered,
      reference: result.ticket.id,
      category: result.category,
    });
  })
);

router.get(
  '/support/tickets',
  requireAdmin,
  wrap(async (req, res) => {
    const store = await getStore();
    const status = req.query.status ? String(req.query.status) : null;
    const tickets = await store.listSupportTickets(300, status);
    res.json({ ok: true, tickets });
  })
);

router.post(
  '/support/tickets/:id/resolve',
  requireAdmin,
  wrap(async (req, res) => {
    const store = await getStore();
    const id = String(req.params.id || '');
    const ticket = await store.getSupportTicket(id);
    if (!ticket) throw new ApiError(404, 'complaint not found');
    const updated = await store.saveSupportTicket({
      ...ticket,
      status: 'resolved',
      resolved_at: new Date().toISOString(),
      note: (req.body && req.body.note ? String(req.body.note) : ticket.note) || null,
    });
    res.json({ ok: true, ticket: updated });
  })
);

module.exports = router;
