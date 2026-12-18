'use strict';

/**
 * Premium upgrade (₦2,000 / year, unlimited questions + full explanations).
 * Payments run through Flutterwave Standard Checkout.
 *
 * POST /payment/initiate   { phone, email? }             → hosted checkout link
 * GET  /payment/verify?tx_ref=...&transaction_id=...     → verify + activate
 * POST /payment/verify     { tx_ref } or { trxref }      → same, for the bot
 * POST /payment/webhook                                  → server-to-server trigger
 * GET  /payment/status?phone=...                         → is this student premium?
 *
 * The rule that matters: nothing is ever activated from the redirect back
 * from checkout. Flutterwave's redirect is a URL a student can edit. Every
 * path here calls gateway.confirm() first, which re-queries Flutterwave and
 * checks status, amount, currency and reference.
 */
const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { getStore } = require('../store');
const scoring = require('../lib/scoring');
const config = require('../config');
const gateway = require('../lib/paymentGateway');
const { normalisePhone, prettyPhone } = require('../lib/utils');
const mailer = require('../lib/mailer');
const agentsLib = require('../lib/agents');

const router = express.Router();

const naira = config.premiumPriceKobo / 100;

/* Payment statuses that mean the money arrived.
 *
 * Rows are written as 'success' by activatePremium(). Older code compared
 * against the literal 'success' in some places and 'paid' in others; treating
 * the settled spellings as one set keeps entitlement checks, the ledger and
 * the admin dashboard agreeing with each other. */
const SETTLED_STATUSES = new Set(['paid', 'success', 'successful', 'completed']);

async function activatePremium(phone, reference, paidKobo) {
  const store = await getStore();
  const today = scoring.lagosDate();

  /* MONEY FIRST, THEN THE ENTITLEMENT — and that order is the whole point.
   *
   * This used to extend premium first and record the payment second. When the
   * second write failed once, the student was already premium, so every later
   * recovery pass skipped them ("already premium") while their ₦2,000 stayed
   * 'pending' forever — paid, delivered, and invisible to the dashboard.
   * Reversed, a failure leaves the money unrecorded and the student
   * unactivated: the next verify or status poll simply runs this again. */
  await store.savePayment({
    reference,
    phone,
    amount: Number(paidKobo || config.premiumPriceKobo),
    status: 'success',
    channel: 'flutterwave',
    paid_at: new Date().toISOString(),
  });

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

  /* The agent who sold this Premium gets their commission here — after the
   * money is recorded, never before, and only once (creditCommission checks
   * the ledger for this reference first). A ledger hiccup must never take
   * the student's purchase down with it. */
  try {
    await agentsLib.creditCommission(reference);
  } catch (err) {
    console.warn('[premium] commission not credited:', err.message);
  }

  await sendPremiumReceipt(user, reference, paidKobo);

  return user;
}

/**
 * Attach an agent's referral code to a payment that is being created.
 *
 * Called at initiate time — the moment the student checks out with a code —
 * because the reference is minted once and everything settled later hangs off
 * it. The code must belong to a real agent — pending counts, because a
 * teacher shares their link the day they apply and those sales are credited
 * when approval lands (see backfillCommission); rejected/suspended agents
 * never attach. An agent buying their own Premium (or their own vouchers) is
 * never their own customer: no self-referral, no commission on their own
 * money. A bad or stale code is silently ignored — it must never block a
 * student's purchase.
 */
async function attachAgent({ reference, agentCode, buyerPhone }) {
  const code = String(agentCode || '').trim().toUpperCase();
  if (!code) return null;
  try {
    const agent = await agentsLib.findAgentByCode(code);
    if (!agent || !['approved', 'pending'].includes(agent.status)) return null;
    if (agentsLib.isSelfReferral(agent.phone, buyerPhone)) return null;
    const store = await getStore();
    return store.saveAgentSale({
      reference,
      agent_phone: agent.phone,
      code: agent.code,
      kind: 'premium',
      phone: buyerPhone || null,
    });
  } catch (err) {
    console.warn('[premium] agent code not attached:', err.message);
    return null;
  }
}

/**
 * Email the receipt for a payment that has already been applied.
 *
 * Called only after premium is stored, never before — the entitlement is the
 * thing the student paid for, the email is a courtesy. A failure here is
 * logged and forgotten: the payment must not roll back, and the student must
 * not see an error for a purchase that succeeded.
 *
 * The address is read from `credentials`, which is where signup put it. Most
 * of these students signed up with a phone number and never gave an email at
 * all, so "no address" is the common, correct case — `mailer.send` skips it
 * quietly.
 */
async function sendPremiumReceipt(user, reference, paidKobo) {
  try {
    const store = await getStore();
    const cred = await store.getCredential(user.phone);
    // Fall back to any address the payment page captured, so a student who
    // typed one at checkout is not skipped just because signup left it blank.
    const to = (cred && cred.email) || (user && user.email) || null;
    if (!to) return;

    const { subject, html, text } = mailer.premiumReceipt({
      name: user.name,
      amountKobo: Number(paidKobo || config.premiumPriceKobo),
      premiumUntil: user.premium_until,
      reference,
      months: Math.round(config.premiumDays / 30),
    });

    await mailer.send({ to, subject, html, text });
  } catch (err) {
    console.warn('[premium] receipt not sent:', err.message);
  }
}

/**
 * POST /payment/initiate  { phone, email? }
 *
 * Which checkout the student gets is decided by config.flutterwave.mode:
 *
 *   'link'     (default) — we hand back Flutterwave's hosted checkout URL and
 *               the browser follows it. Flutterwave shows the account number,
 *               on their page, not ours.
 *   'transfer' — we create the account ourselves and return it, so it can be
 *               printed inline on our own page.
 *
 * Either way the other one is a fallback, so a student is never left without
 * a way to pay just because one call failed.
 */
/**
 * Create a bank-transfer account for a pending payment and store the row.
 * Shared by the premium flow and the standalone /pay page so both produce
 * an identical account and an identical audit trail.
 */
async function issueTransfer({ phone, email, amountKobo, purpose, kind, meta = {} }) {
  const gatewayLib = gateway;
  const txRef = gatewayLib.makeReference(kind || 'premium');
  const store = await getStore();
  const split = gatewayLib.feeSplit(amountKobo);

  await store.savePayment({
    reference: txRef,
    phone,
    amount: split.totalKobo,
    status: 'pending',
    channel: 'flutterwave-transfer',
    created_at: new Date().toISOString(),
  });

  await attachAgent({
    reference: txRef,
    agentCode: meta && meta.agentCode,
    buyerPhone: phone,
  });

  const account = await gatewayLib.createVirtualAccount({
    amountKobo: split.totalKobo,
    txRef,
    email: email || `student-${phone}@acquiredprep.app`,
    phone,
    name: `Student ${String(phone).slice(-4)}`,
    narration: purpose || 'ACQUIRED PREP',
    expires: 3600,
  });

  return { txRef, split, account };
}

/**
 * POST /payment/transfer-link  { phone, email? }
 *
 * The Remita-style flow: this returns a normal URL that can be pasted into a
 * WhatsApp message. Whoever opens it sees the account number and the amount
 * and pays — no account, no app install, no login. The reference is stored
 * server-side, so the link is short instead of carrying a signed blob.
 */
router.post(
  '/payment/transfer-link',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = normalisePhone(body.phone);
    if (!phone) throw new ApiError(422, 'a phone number is required');
    if (!gateway.configured()) throw new ApiError(503, 'payments are not configured yet');

    const { txRef, split } = await issueTransfer({
      phone,
      email: body.email,
      amountKobo: config.premiumPriceKobo,
      purpose: 'ACQUIRED PREP Premium',
      kind: 'premium',
      meta: { phone, product: 'premium', agentCode: body.agentCode || body.ref || '' },
    });

    res.json({
      ok: true,
      reference: txRef,
      amount: split.totalKobo / 100,
      price: split.baseKobo / 100,
      fee: split.chargeKobo / 100,
      url: `${config.publicBaseUrl}/#/checkout/${txRef}`,
      path: `/checkout/${txRef}`,
    });
  })
);

/**
 * GET /payment/link/:reference
 *
 * Everything the /pay page needs, in one call. Deliberately public: the
 * reference is a random token, and it only ever exposes a bank account the
 * student is supposed to pay into. It never exposes anyone's answers, scores
 * or contact details.
 */
router.get(
  '/payment/link/:reference',
  wrap(async (req, res) => {
    const reference = String(req.params.reference || '').trim();
    if (!reference) throw new ApiError(422, 'a reference is required');

    const store = await getStore();
    const payment = await store.getPayment(reference);
    if (!payment) throw new ApiError(404, 'this payment link has expired or does not exist');

    const priceKobo = config.premiumPriceKobo;
    const split = gateway.feeSplit(priceKobo);
    const paid = SETTLED_STATUSES.has(String(payment.status || '').toLowerCase());

    /* Reuse the account already issued for this reference.
     *
     * Reopening checkout used to mint a brand-new virtual account every time,
     * which is wrong in two ways: a student who refreshes sees a different
     * number and may pay the old one from muscle memory, and a classroom of
     * thirty refreshing after a dropped connection requests thirty accounts
     * from Flutterwave.
     */
    let account = null;
    if (!paid && payment.virtual_account) {
      try {
        account = JSON.parse(payment.virtual_account);
      } catch {
        account = null;
      }
    }
    if (!paid && !account) {
      // Nothing stored yet: issue one, and keep it so the next load matches.
      try {
        account = await gateway.createVirtualAccount({
          amountKobo: payment.amount || split.totalKobo,
          txRef: reference,
          email: `student-${payment.phone}@acquiredprep.app`,
          phone: payment.phone,
          name: `Student ${String(payment.phone).slice(-4)}`,
          narration: 'ACQUIRED PREP Premium',
          expires: 3600,
        });
      } catch {
        account = null;
      }
      if (account) {
        await store
          .savePayment({ ...payment, virtual_account: account })
          .catch((err) => console.warn('[payments] could not keep account number:', err.message));
      }
    }

    /* A hosted checkout as the way out when no transfer account can be made.
     * Flutterwave's page accepts card, transfer and USSD, so a student whose
     * bank rejects the dedicated account is not simply stuck. It is created
     * only when it is needed — every load of this page asking Flutterwave for
     * a new checkout would be as wasteful as the accounts used to be. */
    let hostedUrl = null;
    if (!paid && !account) {
      try {
        const made = await gateway.createCheckout({
          amountKobo: payment.amount || split.totalKobo,
          txRef: reference,
          email: `student-${payment.phone}@acquiredprep.app`,
          phone: payment.phone,
          purpose: 'ACQUIRED PREP Premium (1 year)',
          meta: { phone: payment.phone, product: 'premium', days: config.premiumDays },
        });
        hostedUrl = made.link;
      } catch {
        hostedUrl = null;
      }
    }

    res.json({
      ok: true,
      reference,
      paid,
      status: paid ? 'paid' : 'pending',
      amount: (payment.amount || split.totalKobo) / 100,
      price: priceKobo / 100,
      fee: split.chargeKobo / 100,
      hostedUrl,
      bank: account
        ? {
            accountNumber: account.accountNumber,
            bankName: account.bankName,
            expiresAt: account.expiresAt,
          }
        : null,
    });
  })
);

router.post(
  '/payment/initiate',
  wrap(async (req, res) => {
    const body = req.body || {};
    const phone = normalisePhone(body.phone);

    // A real address the student typed at checkout is worth keeping: it is the
    // only way a phone-only signup can ever receive a receipt. Flutterwave
    // requires *an* email field, so a placeholder is used when there is none —
    // but a placeholder must never be written back as the account address.
    const typed = String(body.email || '').trim().toLowerCase();
    const realEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(typed) ? typed : '';
    const email = realEmail || `student-${phone}@acquiredprep.app`;

    if (realEmail) {
      try {
        const store = await getStore();
        await store.setCredentialEmail(phone, realEmail);
      } catch (err) {
        // never fail a purchase because an address would not stick
        console.warn('[premium] could not store email:', err.message);
      }
    }

    if (!gateway.configured()) {
      return res.status(503).json({
        ok: false,
        error: 'payments are not configured yet',
        price: naira,
      });
    }
    if (!phone) throw new ApiError(422, 'a phone number is required');

    const txRef = gateway.makeReference('premium');
    const store = await getStore();
    const split = gateway.feeSplit(config.premiumPriceKobo);
    const wantsLink = config.flutterwave.mode !== 'transfer';

    await store.savePayment({
      reference: txRef,
      phone,
      amount: split.totalKobo,
      status: 'pending',
      channel: 'flutterwave',
      created_at: new Date().toISOString(),
    });

    await attachAgent({
      reference: txRef,
      agentCode: body.agentCode || body.ref || '',
      buyerPhone: phone,
    });

    const makeLink = async () =>
      (
        await gateway.createCheckout({
          amountKobo: split.totalKobo,
          txRef,
          email,
          phone,
          purpose: 'ACQUIRED PREP Premium (1 year)',
          meta: { phone, product: 'premium', days: config.premiumDays },
        })
      ).link;

    const makeAccount = async () =>
      gateway.createVirtualAccount({
        amountKobo: split.totalKobo,
        txRef,
        email,
        phone,
        name: `Student ${phone.slice(-4)}`,
        narration: 'ACQUIRED PREP Premium',
        expires: 3600,
      });

    let link = null;
    let account = null;
    let problem = null;

    try {
      if (wantsLink) {
        link = await makeLink();
      } else {
        account = await makeAccount();
        if (account) {
          await store
            .savePayment({
              reference: txRef,
              phone,
              amount: split.totalKobo,
              status: 'pending',
              channel: 'flutterwave',
              virtual_account: account,
            })
            .catch(() => {
              /* the number is still shown; only reuse is lost */
            });
        }
      }
    } catch (err) {
      problem = err.message;
      console.warn('[premium] primary checkout failed, trying the other:', problem);
      // Keep the gateway's full response in the note — "One or more required
      // parameters missing" alone says nothing about WHICH parameter.
      if (err.detail) problem = `${problem} — ${JSON.stringify(err.detail).slice(0, 240)}`;
      try {
        if (wantsLink) account = await makeAccount();
        else link = await makeLink();
        if (account) {
          await store
            .savePayment({
              reference: txRef,
              phone,
              amount: split.totalKobo,
              status: 'pending',
              channel: 'flutterwave',
              virtual_account: account,
            })
            .catch(() => {
              /* the number is still shown; only reuse is lost */
            });
        }
      } catch (err2) {
        await store.savePayment({
          reference: txRef,
          phone,
          amount: split.totalKobo,
          status: 'failed',
          channel: 'flutterwave',
        });
        throw new ApiError(502, 'could not create a payment', err2.message);
      }
    }

    res.json({
      ok: true,
      message: `ACQUIRED PREP Premium — ₦${naira.toLocaleString('en-NG')} for 1 year`,
      reference: txRef,
      amount: split.totalKobo / 100,
      price: split.baseKobo / 100,
      fee: {
        charge: split.chargeKobo / 100,
        label: 'Transfer charge',
      },
      mode: link ? 'link' : 'transfer',
      authorization_url: link,
      bank: account
        ? {
            accountNumber: account.accountNumber,
            bankName: account.bankName,
            amount: account.amount,
            expiresAt: account.expiresAt,
          }
        : null,
      note: problem || undefined,
    });
  })
);

/**
 * Verify and activate. Accepts either the Flutterwave transaction id (the
 * precise path) or just the tx_ref (the path a webhook leaves us with).
 */
async function verifyPayment({ txRef, transactionId }) {
  if (!gateway.configured()) throw new ApiError(503, 'payments are not configured yet');
  if (!txRef && !transactionId) throw new ApiError(400, 'tx_ref or transaction_id is required');

  const store = await getStore();
  let stored = txRef ? await store.getPayment(txRef) : null;

  const result = await gateway.confirm({
    txRef: txRef || stored?.reference,
    transactionId,
    expectedKobo: stored?.amount ?? config.premiumPriceKobo,
  });

  if (!result.paid) {
    const err = new ApiError(402, 'payment was not successful');
    err.details = { paid: false, reason: result.reason };
    throw err;
  }

  /* The reference has to come from somewhere even when the caller only had
   * the transaction id.
   *
   * Hosted checkout sometimes returns without tx_ref. verifyPayment used to
   * build the reference from tx_ref alone, so it activated premium against
   * `undefined`: the student got their year, then savePayment() threw on the
   * null primary key and the pending row never became 'success'. The ledger
   * and the dashboard disagreed with the entitlement. Flutterwave knows the
   * tx_ref that belongs to the transaction, so adopt it before activating.
   */
  const reference =
    txRef ||
    stored?.reference ||
    String(result.tx?.tx_ref || '') ||
    (result.tx?.id ? `flutterwave-${result.tx.id}` : '');
  if (!reference) throw new ApiError(400, 'unknown payment reference');
  if (!stored) stored = await store.getPayment(reference);

  // The student's phone: our own record first, Flutterwave's meta second.
  const phone = stored?.phone || result.tx?.meta?.phone || normalisePhone(result.tx?.customer?.phonenumber);
  if (!phone) throw new ApiError(400, 'unknown payment reference');

  const already = SETTLED_STATUSES.has(String(stored?.status || '').toLowerCase());
  if (!already) {
    /* What did this reference pay for? A voucher order mints codes — it must
     * NEVER activate Premium on the buyer: the agent bought stock, not a
     * subscription, and their margin already happened at purchase. */
    const sale = await store.getAgentSale(reference);
    if (sale && sale.kind === 'vouchers') {
      await store.savePayment({
        ...stored,
        reference,
        phone,
        amount: stored?.amount ?? result.paidKobo,
        status: 'success',
        channel: 'agent-vouchers',
        paid_at: new Date().toISOString(),
      });
      const minted = await agentsLib.mintVouchers(reference);
      return {
        ok: true,
        paid: true,
        newlyActivated: !already,
        vouchers: minted.map((v) => v.code),
        message: `✅ Payment confirmed — ${minted.length} voucher code${minted.length === 1 ? '' : 's'} ready in your agent dashboard.`,
      };
    }
    await activatePremium(phone, reference, result.paidKobo);
  }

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

/**
 * GET /payment/confirm?reference=...
 *
 * What the checkout page polls every few seconds. Reports the truth without
 * throwing on "not paid yet" — a student watching the page is not an error.
 *
 * If the transfer has landed, this is also what activates premium, so a
 * student who never leaves the page still gets what they paid for.
 */
router.get(
  '/payment/confirm',
  wrap(async (req, res) => {
    const reference = String(req.query.reference || '').trim();
    if (!reference) throw new ApiError(422, 'a reference is required');

    const store = await getStore();
    const payment = await store.getPayment(reference);

    if (!payment) {
      return res.json({ ok: true, paid: false, status: 'unknown' });
    }
    if (SETTLED_STATUSES.has(String(payment.status || '').toLowerCase())) {
      const user = await store.getUser(payment.phone);
      return res.json({
        ok: true,
        paid: true,
        status: 'paid',
        premiumUntil: user?.premium_until,
      });
    }

    const result = await gateway.confirm({
      txRef: reference,
      expectedKobo: payment.amount,
    });

    if (!result.paid) {
      return res.json({ ok: true, paid: false, status: 'waiting' });
    }

    const sale = await store.getAgentSale(reference);
    if (sale && sale.kind === 'vouchers') {
      await store.savePayment({
        ...payment,
        reference,
        status: 'success',
        channel: 'agent-vouchers',
        paid_at: new Date().toISOString(),
      });
      const minted = await agentsLib.mintVouchers(reference);
      return res.json({
        ok: true,
        paid: true,
        status: 'paid',
        vouchers: minted.map((v) => v.code),
      });
    }

    await activatePremium(payment.phone, reference, result.paidKobo);
    const user = await store.getUser(payment.phone);
    res.json({
      ok: true,
      paid: true,
      status: 'paid',
      premiumUntil: user?.premium_until,
    });
  })
);

/**
 * GET /payment/verify — the page Flutterwave sends the student back to.
 * Flutterwave appends ?status, ?tx_ref and ?transaction_id. We ignore
 * ?status entirely: it is a query parameter on a URL the student controls.
 */
router.get(
  '/payment/verify',
  wrap(async (req, res) => {
    const q = req.query || {};
    res.json(
      await verifyPayment({
        txRef: String(q.tx_ref || q.trxref || '').trim() || undefined,
        transactionId: String(q.transaction_id || '').trim() || undefined,
      })
    );
  })
);

/** POST /payment/verify — what the WhatsApp bot calls. */
router.post(
  '/payment/verify',
  wrap(async (req, res) => {
    const body = req.body || {};
    const txRef = String(body.tx_ref || body.trxref || body.reference || '').trim() || undefined;
    const transactionId = String(body.transaction_id || body.id || '').trim() || undefined;
    res.json(await verifyPayment({ txRef, transactionId }));
  })
);

/**
 * POST /payment/webhook
 *
 * `verif-hash` only proves the sender knows our secret hash; it does not sign
 * the body, so the payload is treated as a hint and nothing else. We read the
 * tx_ref out of it, then re-verify with Flutterwave before giving value.
 */
router.post(
  '/payment/webhook',
  wrap(async (req, res) => {
    // Always 200 quickly — Flutterwave retries aggressively on non-2xx and
    // gives up after three attempts thirty minutes apart.
    if (!gateway.configured()) return res.sendStatus(200);

    if (!gateway.webhookSecretMatches(req.get('verif-hash'))) {
      console.warn('[flutterwave] webhook secret mismatch');
      return res.sendStatus(401);
    }

    const payload = req.body || {};
    const data = payload.data || {};
    const txRef = data.tx_ref;
    const transactionId = data.id;

    if (!txRef && !transactionId) return res.sendStatus(200);

    // Re-verify. The webhook is a trigger, never the truth.
    const result = await gateway.confirm({ txRef, transactionId });

    if (!result.paid) {
      console.warn('[flutterwave] webhook did not verify', result.reason);
      return res.sendStatus(200);
    }

    const store = await getStore();
    const paid = txRef ? await store.getPayment(txRef) : null;
    const kind = (result.tx?.meta?.kind || payload.meta?.kind || '').toString();

    // A PIN purchase and a premium upgrade share this webhook; meta.kind
    // tells them apart, and a PIN must still be delivered if the student
    // closed the tab.
    if (kind === 'exam-pin' && txRef) {
      try {
        await require('./pins').confirmAndVend(txRef);
      } catch (err) {
        console.error('[pins] webhook delivery failed', txRef, err.message);
      }
      return res.sendStatus(200);
    }

    const phone = (paid && paid.phone) || result.tx?.meta?.phone;
    if (phone && txRef && !SETTLED_STATUSES.has(String(paid?.status || '').toLowerCase())) {
      try {
        await activatePremium(phone, txRef, result.paidKobo);
      } catch (err) {
        console.error('[flutterwave] activation failed', err.message);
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
    let user = await store.getUser(phone);
    if (!user) throw new ApiError(404, 'student not found');
    const today = scoring.lagosDate();

    /* Chase our own pending payment before answering "no".
     *
     * Coming back from hosted checkout only verifies if the redirect carries
     * tx_ref. When it does not — a student who cancelled, a browser that
     * stripped the query, a payment that landed while they were still on
     * Flutterwave's page — this is the only thing that would notice the money
     * arrived. The webhook is the backstop, and webhooks are late by nature.
     *
     * Up to five recent attempts are checked, newest first: a student who
     * retried four times and paid on the third must not have that payment
     * buried by the later duds. A failure here answers from the database
     * rather than throwing.
     */
    if (!scoring.isPremium(user, today)) {
      try {
        const pendings = store.listPendingPayments
          ? await store.listPendingPayments(phone, 5)
          : [await store.getLatestPendingPayment?.(phone)].filter(Boolean);
        for (const pending of pendings) {
          if (!pending?.reference) continue;
          const result = await gateway.confirm({
            txRef: pending.reference,
            expectedKobo: pending.amount,
          });
          if (result.paid) {
            await activatePremium(phone, pending.reference, result.paidKobo);
            user = (await store.getUser(phone)) || user;
            break;
          }
        }
      } catch (err) {
        console.warn('[premium] status check could not chase payment:', err.message);
      }
    }

    res.json({
      ok: true,
      premium: scoring.isPremium(user, today),
      premiumUntil: user.premium_until,
      price: naira,
    });
  })
);

module.exports = router;
module.exports.verifyPayment = verifyPayment;
