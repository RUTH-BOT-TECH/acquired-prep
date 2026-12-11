'use strict';

/**
 * WhatsApp Cloud API integration (optional but production-ready).
 *
 * GET  /webhook/whatsapp   → Meta verification handshake (hub.challenge)
 * POST /webhook/whatsapp   → incoming messages
 *
 * Point your WhatsApp Cloud API webhook at  https://<your-domain>/webhook/whatsapp
 * and set WHATSAPP_VERIFY_TOKEN. Every reply the bot sends goes through the
 * same engine a Twilio/360dialog/Botpress integration would use.
 */
const express = require('express');
const config = require('../config');
const { handleIncoming, sendText } = require('../lib/botEngine');

const router = express.Router();

// ---- verification handshake -----------------------------------------
router.get('/webhook/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === config.whatsappVerifyToken) {
    console.log('[whatsapp] webhook verified');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// ---- incoming messages ----------------------------------------------
router.post('/webhook/whatsapp', async (req, res) => {
  // Ack immediately — Meta retries anything slower than ~10s.
  res.sendStatus(200);

  try {
    const entries = req.body?.entry || [];
    for (const entry of entries) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        const messages = value.messages || [];

        for (const msg of messages) {
          const from = msg.from; // 2348031234567 (no +)
          if (!from) continue;

          let text = '';
          if (msg.type === 'text') text = msg.text?.body || '';
          else if (msg.type === 'button') text = msg.button?.text || '';
          else if (msg.type === 'interactive') {
            text =
              msg.interactive?.button_reply?.title ||
              msg.interactive?.list_reply?.title ||
              '';
            // our lists carry the stable id (e.g. "subject:1")
            const id = msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id;
            if (id) text = id;
          } else {
            text = '';
          }

          const reply = await handleIncoming(from, text);
          if (reply) {
            await sendText(from, reply.text).catch((err) =>
              console.error('[whatsapp] send failed', err.message)
            );
          }
        }
      }
    }
  } catch (err) {
    console.error('[whatsapp] webhook error', err);
  }
});

module.exports = router;
