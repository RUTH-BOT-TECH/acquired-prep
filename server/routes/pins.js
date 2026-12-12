'use strict';

/**
 * Exam PIN sales — the money path.
 *
 * The only safe order for selling a prepaid product:
 *
 *   1. GET  /pins/catalogue            → live prices (we charge, not the vendor)
 *   2. POST /pins/verify-profile       → for JAMB: confirm candidate name first
 *   3. POST /pins/checkout             → creates order + Flutterwave checkout URL
 *   4. student pays (transfer / card / USSD)
 *   5. GET  /pins/verify?reference=..  → Flutterwave confirms, THEN we buy the PIN
 *      (the Flutterwave webhook runs the same path, so it works even if the
 *       student closes the tab)
 *   6. GET  /pins/order?reference=..   → the PIN, serial and all
 *
 * Never buy before step 5 succeeds. A PIN bought for an abandoned checkout is
 * money gone: the vendor wallet is debited the moment we call them.
 */
const crypto = require('node:crypto');
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const config = require('../config');
const gateway = require('../lib/paymentGateway');
const { normalisePhone } = require('../lib/utils');
const vendors = require('../lib/pinVendors');

const router = express.Router();

const kobo = (naira) => Math.round(Number(naira) * 100);
const naira = (k) => Number(k) / 100;

/** Is the feature available at all? Drives the button on the frontend. */
router.get(
  '/pins/status',
  wrap(async (_req, res) => {
    const readiness = await saleReadiness();
    await new Promise((r) => setImmediate(r)); // keep the shape stable if this ever grows
    res.json({
      ok: true,
      available: readiness.ready,
      configured: vendors.isConfigured(),
      funded: typeof readiness.float === 'number' ? readiness.float > 0 : null,
      float: readiness.float ?? null,
      reason: readiness.reason,
      vendor: config.pinVendor,
      sandbox: Boolean(config.vtuSandbox),
      paymentsConfigured: gateway.configured(),
    });
  })
);

/** Wallet float on its own — used by the admin banner. */
router.get(
  '/pins/balance',
  wrap(async (_req, res) => {
    const vendor = vendors.current();
    if (!vendor.isConfigured()) throw new ApiError(503, 'PIN vendor is not configured');
    if (typeof vendor.balance !== 'function') {
      return res.json({ ok: true, supported: false, vendor: config.pinVendor });
    }
    try {
      const b = await vendor.balance();
      res.json({ ok: true, supported: true, vendor: config.pinVendor, ...b });
    } catch (err) {
      throw new ApiError(502, `could not read the ${config.pinVendor} wallet`, err.message);
    }
  })
);

/**
 * Can we actually honour a sale right now?
 * Configured is not enough — an empty prepaid wallet means every order fails
 * after the student has paid. When in doubt we say no.
 */
async function saleReadiness() {
  const vendor = vendors.current();
  if (!vendor.isConfigured()) return { ready: false, reason: 'PIN sales are not open yet.' };

  const items = vendors.catalogue();
  if (!items.length) return { ready: false, reason: 'No PIN products are enabled.' };

  const cheapest = Math.min(...items.map((i) => i.price));
  let float = null;

  if (typeof vendor.balance === 'function') {
    try {
      float = (await vendor.balance()).naira;
    } catch {
      return { ready: false, reason: 'Could not reach the PIN vendor — try again shortly.', float };
    }
    if (float < cheapest) {
      return {
        ready: false,
        float,
        reason: 'PIN sales are paused while the vendor wallet is topped up.',
      };
    }
  }
  return { ready: true, float };
}

/** Live catalogue. Prices are computed server-side, never trusted from the client. */
router.get(
  '/pins/catalogue',
  wrap(async (_req, res) => {
    const [items, readiness] = await Promise.all([vendors.catalogue(), saleReadiness()]);
    res.json({
      ok: true,
      available: readiness.ready,
      float: readiness.float ?? null,
      items,
      note: readiness.ready ? undefined : readiness.reason,
    });
  })
);

/** JAMB only: verify a profile code and return the candidate's name. */
router.post(
  '/pins/verify-profile',
  wrap(async (req, res) => {
    const productId = String((req.body || {}).productId || 'jamb-utme');
    const profileCode = String((req.body || {}).profileCode || '').trim();

    if (!/^\d{10,12}$/.test(profileCode)) {
      throw new ApiError(422, 'a JAMB profile code is 10-12 digits');
    }
    if (!vendors.isConfigured()) throw new ApiError(503, 'PIN sales are not open yet');

    try {
      const result = await vendors.current().verifyJambProfile(profileCode, productId);
      res.json({ ok: true, ...result });
    } catch (err) {
      throw new ApiError(422, err.message || 'could not verify that profile code');
    }
  })
);

/**
 * POST /pins/checkout  { phone, productId, email?, profileCode? }
 * Creates a pending order and returns a payment link. Nothing is bought yet.
 */
router.post(
  '/pins/checkout',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = normalisePhone(body.phone);
    const productId = String(body.productId || '').trim();
    const profileCode = body.profileCode ? String(body.profileCode).trim() : null;

    if (!phone) throw new ApiError(422, 'a phone number is required');
    if (!vendors.isConfigured()) {
      throw new ApiError(503, 'PIN sales are not open yet — the reseller wallet is not funded.');
    }
    if (!gateway.configured()) {
      throw new ApiError(503, 'card payments are not configured yet');
    }

    const item = vendors.catalogue().find((i) => i.id === productId);
    if (!item) throw new ApiError(422, 'unknown PIN product');

    // Never take a student's money for a PIN we cannot buy.
    const vendor = vendors.current();
    if (typeof vendor.balance === 'function') {
      try {
        const { naira: float } = await vendor.balance();
        if (float < item.price) {
          const paused = new ApiError(
            503,
            'PIN sales are paused — the payment wallet is being topped up. Please try again shortly.'
          );
          paused.expose = true;
          throw paused;
        }
      } catch (err) {
        if (err instanceof ApiError) throw err;
        // Balance read failed: fail closed rather than gamble with the student's money.
        const unknown = new ApiError(503, 'could not confirm PIN stock, please try again shortly');
        unknown.expose = true;
        throw unknown;
      }
    }

    // JAMB cannot be sold without the candidate's profile code.
    if (item.needsProfileCode) {
      if (!profileCode) {
        throw new ApiError(422, 'a JAMB profile code is required for this PIN');
      }
      if (!/^\d{10,12}$/.test(profileCode)) {
        throw new ApiError(422, 'a JAMB profile code is 10-12 digits');
      }
    }

    const reference = `PIN-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;
    const email = body.email || `student-${phone}@aceutme.app`;
    const store = await getStore();

    // Sell price plus the gateway's cut, so the full sell price lands in the
    // wallet. `amount` on the order is what must settle — it is the guard
    // that decides whether to vend — so it stays the charged total.
    const split = gateway.feeSplit(kobo(item.price));

    await store.savePinOrder({
      reference,
      phone,
      product_id: productId,
      label: item.label,
      amount: split.totalKobo,
      status: 'pending',
      profile_code: profileCode,
      email,
      created_at: new Date().toISOString(),
    });

    // Flutterwave wants naira; the order above is stored in kobo. The
    // conversion happens inside the gateway and nowhere else.
    // Same switch as premium: Flutterwave's hosted page by default, or an
    // account number inline if FLW_CHECKOUT_MODE is set to 'transfer'.
    const wantsLink = config.flutterwave.mode !== 'transfer';

    let checkout = null;
    let account = null;
    try {
      if (wantsLink) {
        checkout = await gateway.createCheckout({
          amountKobo: split.totalKobo,
          txRef: reference,
          email,
          phone,
          name: profileCode || undefined,
          purpose: `JAMB ${item.label} PIN`,
          meta: { phone, kind: 'exam-pin', productId, product: item.label },
        });
      } else {
        account = await gateway.createVirtualAccount({
          amountKobo: split.totalKobo,
          txRef: reference,
          email,
          phone,
          name: `Student ${phone.slice(-4)}`,
          narration: `JAMB ${item.label} PIN`,
          expires: 3600,
        });
      }
    } catch (err) {
      console.warn('[pins] primary checkout failed:', err.message);
      try {
        if (wantsLink) {
          account = await gateway.createVirtualAccount({
            amountKobo: split.totalKobo,
            txRef: reference,
            email,
            phone,
            name: `Student ${phone.slice(-4)}`,
            narration: `JAMB ${item.label} PIN`,
            expires: 3600,
          });
        } else {
          checkout = await gateway.createCheckout({
            amountKobo: split.totalKobo,
            txRef: reference,
            email,
            phone,
            name: profileCode || undefined,
            purpose: `JAMB ${item.label} PIN`,
            meta: { phone, kind: 'exam-pin', productId, product: item.label },
          });
        }
      } catch (err2) {
        await store.savePinOrder({ ...(await store.getPinOrder(reference)), error: 'checkout failed' });
        throw new ApiError(502, 'could not create a payment', err2.message);
      }
    }

    res.json({
      ok: true,
      reference,
      amount: split.totalKobo / 100,
      price: item.price,
      fee: { charge: split.chargeKobo / 100, label: 'Transfer charge' },
      label: item.label,
      mode: checkout ? 'link' : 'transfer',
      authorization_url: checkout?.link || null,
      bank: account
        ? {
            accountNumber: account.accountNumber,
            bankName: account.bankName,
            amount: account.amount,
            expiresAt: account.expiresAt,
          }
        : null,
      message: `Pay ₦${(split.totalKobo / 100).toLocaleString('en-NG')} — your PIN appears here the moment payment confirms.`,
    });
  })
);

/**
 * The one place a PIN is ever bought.
 * Callers must already have a Flutterwave-verified payment for this order.
 */
async function vendOrder(order) {
  if (!order) throw new ApiError(404, 'order not found');
  if (order.status === 'delivered' && order.pins?.length) return order; // idempotent

  const store = await getStore();

  // Atomic claim: exactly one caller (webhook or poller, never both) may spend
  // money on this order. If the claim fails, someone else already has it.
  const claimed = await store.claimPinOrder(order.reference);
  if (!claimed) {
    const fresh = await store.getPinOrder(order.reference);
    if (fresh?.status === 'processing' && !(fresh.pins || []).length) {
      // In flight elsewhere — tell the caller to keep polling rather than
      // silently returning an empty PIN list.
      throw new ApiError(409, 'your PIN is being generated, refresh in a few seconds');
    }
    return fresh || order;
  }

  try {
    const vendor = vendors.current();
    const result = await vendor.buyPin(order.product_id, {
      // The vendor ref is derived from OUR order reference, so if the HTTP call
      // times out and we retry, the vendor sees the same ref and refuses to
      // charge twice.
      ref: order.reference,
      profileCode: order.profile_code || undefined,
      email: order.email || undefined,
      phone: order.phone,
      quantity: 1,
    });

    if (!result.pins || !result.pins.length) {
      throw new Error('vendor returned no PIN — refund required');
    }

    const saved = await store.savePinOrder({
      ...claimed,
      status: 'delivered',
      pins: result.pins,
      vendor_ref: result.ref,
      error: null,
    });

    // Delivered to the database first, then messaged. If WhatsApp is unreachable
    // the PIN is still on the student's screen and in their history.
    require('../lib/notify')
      .pinDelivered(order.phone, {
        label: order.label,
        pins: result.pins,
        reference: order.reference,
      })
      .catch((err) => console.warn('[pins] could not message the PIN:', err.message));

    return saved;
  } catch (err) {
    const needsRefund = /insufficient|refund|no PIN/i.test(err.message || '');
    const updated = await store.savePinOrder({
      ...claimed,
      status: needsRefund ? 'needs_refund' : 'failed',
      error: String(err.message || err).slice(0, 400),
    });
    console.error(`[pins] vend failed for ${order.reference}:`, err.message);
    return updated;
  }
}

/** Shared by the webhook and the frontend poll. */
async function confirmAndVend(reference) {
  const store = await getStore();
  const order = await store.getPinOrder(reference);
  if (!order) throw new ApiError(404, 'order not found');

  if (order.status === 'delivered' && order.pins?.length) {
    return { ok: true, paid: true, status: 'delivered', order };
  }

  const result = await gateway.confirm({
    txRef: reference,
    expectedKobo: order.amount,
  });

  if (!result.tx) {
    throw new ApiError(502, 'could not verify the payment');
  }

  if (!result.paid) {
    if (result.reason === 'underpaid') {
      await store.savePinOrder({ ...order, status: 'underpaid' });
      return { ok: false, paid: false, status: 'underpaid', order };
    }
    await store.savePinOrder({ ...order, status: 'awaiting_payment' });
    return { ok: true, paid: false, status: result.reason, order };
  }

  const vend = await vendOrder({ ...order, email: result.tx.customer?.email });
  return {
    ok: true,
    paid: true,
    status: vend.status,
    pins: vend.pins || null,
    error: vend.error || null,
    order: vend,
  };
}

/** GET /pins/verify?reference=... — the frontend calls this after checkout. */
router.get(
  '/pins/verify',
  wrap(async (req, res) => {
    res.json(await confirmAndVend(String(req.query.reference || '').trim()));
  })
);

/** GET /pins/order?reference=... — read back a delivered PIN. */
router.get(
  '/pins/order',
  wrap(async (req, res) => {
    const store = await getStore();
    const order = await store.getPinOrder(String(req.query.reference || '').trim());
    if (!order) throw new ApiError(404, 'order not found');
    res.json({
      ok: true,
      reference: order.reference,
      label: order.label,
      amount: naira(order.amount),
      status: order.status,
      pins: order.pins || null,
      error: order.error || null,
      created_at: order.created_at,
    });
  })
);

/**
 * GET /pins/reconcile?reference=...
 *
 * Vtunaija has no refund API, so a vend that debits and then fails leaves money
 * with them until a human claims it. This asks the vendor what actually
 * happened and moves the order out of limbo. Safe to call repeatedly.
 */
router.get(
  '/pins/reconcile',
  wrap(async (req, res) => {
    const reference = String(req.query.reference || '').trim();
    const store = await getStore();
    const order = await store.getPinOrder(reference);
    if (!order) throw new ApiError(404, 'order not found');

    const vendor = vendors.current();
    if (typeof vendor.queryTransaction !== 'function') {
      return res.json({ ok: true, supported: false, status: order.status });
    }

    const result = await vendor.queryTransaction(reference);

    if (!result.found) {
      return res.json({
        ok: true,
        supported: true,
        status: order.status,
        vendorStatus: 'not found at vendor',
        action: order.status === 'needs_refund' ? 'claim a refund manually' : 'none',
      });
    }

    const next =
      result.status === 'successful' || result.status === 'success'
        ? 'vendor_completed_without_pin'
        : result.status === 'processing' || result.status === 'pending'
          ? 'processing'
          : order.status;

    const updated = await store.savePinOrder({
      ...order,
      status: next === 'processing' ? 'processing' : order.status,
      error: next === 'vendor_completed_without_pin'
        ? 'vendor charged and completed but returned no PIN — refund claim required'
        : order.error,
    });

    res.json({
      ok: true,
      supported: true,
      status: updated.status,
      vendorStatus: result.status,
      amount: result.amount,
      note: result.description,
      action:
        next === 'vendor_completed_without_pin'
          ? 'contact Vtunaija support with this reference and claim a refund'
          : next === 'processing'
            ? 'still in flight — check again shortly'
            : 'no action needed',
    });
  })
);

/** GET /pins/orders?phone=... — a student's PIN history. */
router.get(
  '/pins/orders',
  wrap(async (req, res) => {
    const phone = normalisePhone(req.query.phone);
    const store = await getStore();
    const orders = await store.listPinOrders(phone, 20);
    res.json({
      ok: true,
      orders: orders.map((o) => ({
        reference: o.reference,
        label: o.label,
        amount: naira(o.amount),
        status: o.status,
        pins: o.pins || null,
        created_at: o.created_at,
      })),
    });
  })
);

module.exports = { router, confirmAndVend, vendOrder };
