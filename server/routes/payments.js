'use strict';

/**
 * Paystack premium upgrade (₦1,000 / year, unlimited questions + full explanations).
 *
 * POST /payment/initiate   { phone }                    → Paystack checkout URL
 * GET  /payment/verify?reference=...                    → verify + activate premium
 * POST /payment/webhook                                → Paystack server webhook
 * GET  /payment/status?phone=...                       → is this student premium?
 *
 * With PAYSTACK_SECRET_KEY unset the routes still respond usefully in
 * "manual mode": they hand back the public payment link so the bot can send it
 * to students while the account is being verified.
 */
const crypto = require('node:crypto');
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const scoring = require('../lib/scoring');
const config = require('../config');
const { normalisePhone, prettyPhone } = require('../lib/utils');

const router = express.Router();

const naira = config.premiumPriceKobo / 100;

async function activatePremium(phone, reference, amount) {
  const store = await getStore();
  const today = scoring.lagosDate();
  let user = await store.getUser(phone);
  if (!user) {
    user = {
      phone,
      name: null,
      score: 0,
      streak: 0,
      longest_streak: 0,
      last_answer_date: null,
      subjects: [],
      premium_until: null,
      is_banned: false,
      created_at: new Date().toISOString(),
    };
  }
  const base = scoring.isPremium(user, today) ? user.premium_until : today;
  user.premium_until = scoring.addDaysToDate(base, config.premiumDays);
  user = await store.saveUser(user);

  await store.savePayment({
    reference,
    phone,
    amount: Number(amount || config.premiumPriceKobo),
    status: 'success',
    channel: 'paystack',
    paid_at: new Date().toISOString(),
  });

  return user;
}

router.post(
  '/payment/initiate',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = normalisePhone(body.phone);
    const email = body.email || `student-${phone}@aceutme.app`;

    if (!config.paystackSecretKey) {
      return res.status(503).json({
        ok: false,
        error: 'payments not configured yet',
        manual_link: config.paystackPublicKey
          ? `https://paystack.com/pay/${config.paystackPublicKey}`
          : 'https://paystack.com/pay/your-aceutme-page',
        note: 'Set PAYSTACK_SECRET_KEY to enable automatic activation.',
        price: naira,
      });
    }

    const reference = `aceutme_${phone.slice(-6)}_${Date.now()}`;
    const store = await getStore();
    await store.savePayment({
      reference,
      phone,
      amount: config.premiumPriceKobo,
      status: 'pending',
      created_at: new Date().toISOString(),
    });

    const resp = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.paystackSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        amount: config.premiumPriceKobo,
        reference,
        currency: 'NGN',
        callback_url: config.paystackCallbackUrl || undefined,
        metadata: {
          phone,
          product: 'ACQUIRED PREP Premium (1 year)',
          cancel_action: 'Student cancelled checkout',
        },
      }),
    });

    const json = await resp.json();
    if (!resp.ok || !json.status) {
      throw new ApiError(502, 'paystack could not create a checkout', json.message);
    }

    res.json({
      ok: true,
      message: `ACQUIRED PREP Premium — ₦${naira} for 1 year of unlimited practice`,
      reference,
      authorization_url: json.data.authorization_url,
      access_code: json.data.access_code,
    });
  })
);

async function verifyReference(reference) {
    if (!reference) throw new ApiError(400, 'reference is required');
    if (!config.paystackSecretKey) throw new ApiError(503, 'payments not configured yet');

    const store = await getStore();
    const stored = await store.getPayment(reference);

    const resp = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${config.paystackSecretKey}` } }
    );
    const json = await resp.json();
    const data = json?.data;
    if (!resp.ok || !json.status || !data) {
      throw new ApiError(502, 'could not verify payment with paystack');
    }

    const phone = stored?.phone || data.metadata?.phone;
    if (!phone) throw new ApiError(400, 'unknown payment reference');

    if (data.status !== 'success') {
      const err = new ApiError(402, 'payment was not successful');
      err.details = { paid: false, status: data.status };
      throw err;
    }

    const already = stored?.status === 'success';
    if (!already) await activatePremium(phone, reference, data.amount);

    const user = await (await getStore()).getUser(phone);
    return {
      ok: true,
      paid: true,
      newlyActivated: !already,
      premiumDays: config.premiumDays,
      premiumUntil: user?.premium_until,
      message: `✅ Payment confirmed. Welcome to ACQUIRED PREP Premium, ${user?.name || prettyPhone(phone)}!`,
    };
}

/** GET /payment/verify?reference=... — web-friendly */
router.get(
  '/payment/verify',
  wrap(async (req, res) => {
    res.json(await verifyReference(String(req.query.reference || '').trim()));
  })
);

/**
 * POST /payment/verify — the endpoint the WhatsApp bot calls.
 * Body: { reference } or { phone, reference } (phone is only used if the
 * reference is unknown so support can search for it).
 */
router.post(
  '/payment/verify',
  wrap(async (req, res) => {
    const body = req.body || {};
    const reference = String(body.reference || body.trxref || '').trim();
    res.json(await verifyReference(reference));
  })
);

router.post(
  '/payment/webhook',
  wrap(async (req, res) => {
    // Always 200 quickly — Paystack retries aggressively on non-2xx.
    if (!config.paystackSecretKey) return res.sendStatus(200);

    const signature = req.get('x-paystack-signature');
    const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const hash = crypto
      .createHmac('sha512', config.paystackSecretKey)
      .update(raw)
      .digest('hex');

    if (signature !== hash) {
      console.warn('[paystack] webhook signature mismatch');
      return res.sendStatus(401);
    }

    const event = req.body;
    if (event?.event === 'charge.success') {
      const { reference, amount, metadata } = event.data || {};
      const phone = metadata?.phone;

      // A PIN purchase and a premium upgrade share this webhook. The metadata
      // tells them apart, and a PIN order must be delivered even if the student
      // closed the tab — that is the whole point of handling it here.
      if (metadata?.kind === 'exam-pin' && reference) {
        try {
          await require('./pins').confirmAndVend(reference);
        } catch (err) {
          console.error('[pins] webhook delivery failed', reference, err.message);
        }
        return res.sendStatus(200);
      }

      if (phone && reference) {
        try {
          await activatePremium(phone, reference, amount);
        } catch (err) {
          console.error('[paystack] activation failed', err.message);
        }
      }
    }
    res.sendStatus(200);
  })
);

router.get(
  '/payment/status',
  wrap(async (req, res) => {
    const phone = normalisePhone(req.query.phone);
    const store = await getStore();
    const user = await store.getUser(phone);
    if (!user) throw new ApiError(404, 'student not found');
    const today = scoring.lagosDate();
    res.json({
      ok: true,
      premium: scoring.isPremium(user, today),
      premiumUntil: user.premium_until,
      price: naira,
    });
  })
);

module.exports = router;
