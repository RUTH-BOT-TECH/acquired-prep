'use strict';

/**
 * Agent / reseller programme — the business rules, kept out of the routes so
 * they can be tested directly and reused by the payments hook, the voucher
 * flow and the admin console without any of those knowing the details.
 *
 * Two ways for an agent to earn, deliberately:
 *
 *   1. COMMISSION on link/code sales — credited only AFTER a payment has
 *      settled (the credit happens inside the activation path, never on
 *      "initiate"). Refunds reverse it with a negative ledger row.
 *   2. VOUCHER MARGIN — the agent buys Premium codes at the agent price and
 *      resells at face value; the margin is theirs from the moment they buy.
 *
 * The wallet is the ledger: balance = SUM(amount_kobo). Every movement is a
 * row with a `ref` so an agent can always see why their balance is what it
 * is, and so any credit can be made idempotent by checking the ref first.
 *
 * PIN selling is NOT part of this programme. The site sells Premium only.
 */

const crypto = require('crypto');
const config = require('../config');
const scoring = require('./scoring');
const { getStore } = require('../store');
const mailer = require('./mailer');

const AGENT_RATES_KEY = 'agent_rates';

/* ------------------------------ rates ------------------------------- */

/**
 * The live rates: admin overrides from /admin win, env/config values are the
 * defaults. Everything in kobo, always integers.
 */
async function rates() {
  const store = await getStore();
  const saved = (await store.getSetting(AGENT_RATES_KEY)) || {};
  return {
    commissionKobo: Math.max(0, Math.round(Number(saved.commissionKobo ?? config.agentCommissionKobo))),
    voucherPriceKobo: Math.max(0, Math.round(Number(saved.voucherPriceKobo ?? config.agentVoucherPriceKobo))),
    minPayoutKobo: Math.max(0, Math.round(Number(saved.minPayoutKobo ?? config.agentMinPayoutKobo))),
    faceValueKobo: config.premiumPriceKobo,
  };
}

async function saveRates(next) {
  const store = await getStore();
  const current = (await store.getSetting(AGENT_RATES_KEY)) || {};
  const merged = {
    commissionKobo: Math.max(0, Math.round(Number(next.commissionKobo ?? current.commissionKobo ?? config.agentCommissionKobo))),
    voucherPriceKobo: Math.max(0, Math.round(Number(next.voucherPriceKobo ?? current.voucherPriceKobo ?? config.agentVoucherPriceKobo))),
    minPayoutKobo: Math.max(0, Math.round(Number(next.minPayoutKobo ?? current.minPayoutKobo ?? config.agentMinPayoutKobo))),
  };
  await store.setSetting(AGENT_RATES_KEY, merged);
  return rates();
}

/* ------------------------------- codes ------------------------------ */

// Unambiguous alphabet — no O/0, I/1 — so codes can be read off a WhatsApp
// voice note or a printed flyer without transcription errors.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(prefix, length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${prefix}${out}`;
}

async function newAgentCode() {
  const store = await getStore();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = randomCode('AG-', 5);
    const taken = (await store.listAgents()).some((a) => a.code === code);
    if (!taken) return code;
  }
  return randomCode('AG-', 8);
}

/** Look up an agent by their referral code (the one on their link). */
async function findAgentByCode(code) {
  const wanted = String(code || '').trim().toUpperCase();
  if (!wanted) return null;
  const store = await getStore();
  const all = await store.listAgents();
  return all.find((a) => String(a.code || '').toUpperCase() === wanted) || null;
}

async function newVoucherCode() {
  const store = await getStore();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = randomCode('V-', 8);
    if (!(await store.getVoucher(code))) return code;
  }
  return randomCode('V-', 12);
}

/* ------------------------------ helpers ----------------------------- */

const naira = (kobo) => Math.round(Number(kobo) || 0) / 100;

/** Balance is never stored, always derived — a drifted balance is a bug that
 * the ledger would immediately expose, and one source of truth cannot drift. */
async function balanceKobo(phone) {
  const store = await getStore();
  return store.sumAgentLedger(phone);
}

function isSelfReferral(agentPhone, buyerPhone) {
  return Boolean(agentPhone) && Boolean(buyerPhone) && String(agentPhone) === String(buyerPhone);
}

/**
 * Extend a student's Premium by `days`, stacking onto any remaining time.
 * Same semantics as activatePremium() in payments.js — pasted small on purpose
 * so this module does not require the routes (which require this module).
 */
async function grantPremiumDays(phone, days) {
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
  user.premium_until = scoring.addDaysToDate(base, days);
  user = await store.saveUser(user);
  return user;
}

/* ---------------------------- application --------------------------- */

/**
 * Referral codes a student may be asked to type must be friendly — a tutorial
 * teacher wants their NAME as the code (TUNDE, MATHSCHAMP), not AG-8K3M2.
 * Custom codes are 3–12 letters/digits, no dashes (dashes belong to the
 * generated AG- codes, which keeps the two families collision-free).
 */
const RESERVED_CODES = new Set([
  'ADMIN', 'AGENT', 'API', 'APP', 'AUTH', 'LOGIN', 'LOGOUT', 'SIGNUP', 'REGISTER',
  'PREMIUM', 'SUPPORT', 'HELP', 'TEAM', 'OFFICIAL', 'ACQUIRED', 'PREP', 'SCHOOL',
  'TEACHER', 'STUDENT', 'EXAM', 'JAMB', 'WAEC', 'NECO', 'ROOT', 'TEST', 'VOUCHER',
  'PIN', 'PINS', 'PAY', 'PAYMENT', 'ABOUT', 'CONTACT', 'TERMS', 'PRIVACY',
]);

function normalizeCustomCode(raw) {
  const code = String(raw || '').trim().toUpperCase();
  if (!code) return null;
  if (!/^[A-Z0-9]{3,12}$/.test(code)) {
    const err = new Error('a referral code is 3–12 letters or numbers, no spaces or dashes');
    err.status = 422;
    throw err;
  }
  if (RESERVED_CODES.has(code)) {
    const err = new Error('that code is reserved — pick another');
    err.status = 422;
    throw err;
  }
  return code;
}

/** Is `code` already another agent's code? (Their own code doesn't count.) */
async function isCodeTaken(code, exceptPhone = null) {
  const store = await getStore();
  return (await store.listAgents()).some(
    (a) => String(a.code || '').toUpperCase() === code && a.phone !== exceptPhone
  );
}

/**
 * Claim (or replace with) a personal referral code — the teacher's nickname.
 * Once students carry the old code in their accounts the old code must keep
 * resolving, so renaming is refused rather than silently breaking their
 * attribution.
 */
async function setCustomCode(phone, raw) {
  const store = await getStore();
  const agent = await store.getAgent(phone);
  if (!agent) {
    const err = new Error('you have not applied as an agent yet');
    err.status = 404;
    throw err;
  }
  const wanted = normalizeCustomCode(raw);
  if (!wanted) {
    const err = new Error('enter the referral code you want');
    err.status = 422;
    throw err;
  }
  if (wanted === String(agent.code || '').toUpperCase()) return agent;
  if (await isCodeTaken(wanted, phone)) {
    const err = new Error('that referral code is already taken — pick another');
    err.status = 409;
    throw err;
  }
  const [students, sales] = await Promise.all([
    store.listUsersByAgentRef(agent.code),
    store.listAgentSales(phone),
  ]);
  if (students.length > 0 || sales.length > 0) {
    const err = new Error(
      'students are already using your code, so it cannot be changed — message support if you must'
    );
    err.status = 409;
    throw err;
  }
  return store.saveAgent({ ...agent, code: wanted });
}

async function apply(phone, { bank_name, bank_account, bank_account_name, code } = {}, user = null) {
  const store = await getStore();
  const existing = await store.getAgent(phone);
  if (existing && ['approved', 'pending'].includes(existing.status)) {
    return existing; // idempotent — no second application, no new code
  }
  // A personal code (their nickname) if one was given and it is free; the
  // readable AG- fallback otherwise.
  let agentCode = existing?.code || null;
  if (!agentCode) {
    const wanted = code && String(code).trim() ? normalizeCustomCode(code) : null;
    if (wanted && (await isCodeTaken(wanted, phone))) {
      const err = new Error('that referral code is already taken — pick another');
      err.status = 409;
      throw err;
    }
    agentCode = wanted || (await newAgentCode());
  }
  return store.saveAgent({
    phone,
    code: agentCode,
    status: 'pending',
    bank_name: bank_name || existing?.bank_name || null,
    bank_account: bank_account || existing?.bank_account || null,
    bank_account_name: bank_account_name || existing?.bank_account_name || null,
    approved_at: null,
  });
}

/* ------------------------- approval backfill ------------------------ */

const SETTLED_STATUSES = new Set(['paid', 'success', 'successful', 'completed']);

/**
 * Pay out every commission the agent earned while their application was still
 * under review. A tutorial teacher shares their link the day they apply — the
 * students they bring must never be lost just because approval landed later.
 * Called whenever an agent is approved (or reopened). Idempotent: anything
 * already in the ledger is skipped.
 */
async function backfillCommission(agentPhone) {
  const store = await getStore();
  const agent = await store.getAgent(agentPhone);
  if (!agent || agent.status !== 'approved') return 0;

  const sales = await store.listAgentSales(agentPhone);
  const { commissionKobo } = await rates();
  let credited = 0;

  for (const sale of sales) {
    if (sale.kind !== 'premium') continue;
    const reference = sale.reference;
    if (!reference || (await store.hasLedgerRef(agentPhone, reference))) continue;

    // A sale row exists from the moment a code touched the payment — only
    // settled payments actually earn.
    const payment = await store.getPayment(reference);
    const status = String(payment?.status || '').toLowerCase();
    if (!payment || !SETTLED_STATUSES.has(status)) continue;

    const buyer = sale.phone || payment.phone || null;
    if (isSelfReferral(agentPhone, buyer)) continue;
    if (commissionKobo <= 0) continue;

    await store.addAgentLedger({
      phone: agentPhone,
      kind: 'commission',
      amount_kobo: commissionKobo,
      ref: reference,
      note: `Premium sold to ${buyer || 'a student'}`,
    });
    credited += 1;
  }
  return credited;
}

/* ------------------------- commission credit ------------------------ */

/**
 * Credit the agent on a settled payment. Called from activatePremium(), so
 * every settlement path (hosted checkout, transfer, webhook, confirm poll)
 * lands here exactly once — and the `hasLedgerRef` check means even a double
 * call cannot pay twice.
 *
 * Where the attribution comes from, in order:
 *   1. the code attached to the payment (the student typed/pasted it at
 *      checkout), else
 *   2. the code the student SIGNED UP with — the ref-link flow, which sticks
 *      to the account and pays commission on every later purchase.
 *
 * No self-referral: the agent's own purchase earns nothing. While an
 * application is still pending the sale is recorded but not credited — the
 * approval backfill (see backfillCommission) pays it the moment the agent is
 * let in, so nothing a teacher earns during review is ever lost.
 */
async function creditCommission(reference) {
  const store = await getStore();
  let sale = await store.getAgentSale(reference);

  if (!sale) {
    /* No code on the payment — try the code on the student's account. */
    const payment = await store.getPayment(reference);
    const buyer = payment?.phone || null;
    const user = buyer ? await store.getUser(buyer) : null;
    if (user?.agent_ref) {
      const agent = await findAgentByCode(user.agent_ref);
      if (agent) {
        sale = {
          reference,
          agent_phone: agent.phone,
          code: agent.code,
          kind: 'premium',
          phone: buyer,
        };
      }
    }
  }

  if (!sale || sale.kind !== 'premium') return null;
  if (await store.hasLedgerRef(sale.agent_phone, reference)) return null;

  const agent = await store.getAgent(sale.agent_phone);
  if (!agent || agent.status !== 'approved') return null;

  const buyer = sale.phone;
  if (isSelfReferral(sale.agent_phone, buyer)) return null;

  const { commissionKobo } = await rates();
  if (commissionKobo <= 0) return null;

  return store.addAgentLedger({
    phone: sale.agent_phone,
    kind: 'commission',
    amount_kobo: commissionKobo,
    ref: reference,
    note: `Premium sold to ${buyer || 'a student'}`,
  });
}

/** Refunds and chargebacks: post the negative row. Nothing is deleted. */
async function reverseCommission(reference, note = 'refund') {
  const store = await getStore();
  const sale = await store.getAgentSale(reference);
  if (!sale) return null;
  const ref = `${reference}#reversal`;
  if (await store.hasLedgerRef(sale.agent_phone, ref)) return null;

  const { commissionKobo } = await rates();
  return store.addAgentLedger({
    phone: sale.agent_phone,
    kind: 'adjustment',
    amount_kobo: -commissionKobo,
    ref,
    note,
  });
}

/* ------------------------------ vouchers ---------------------------- */

/**
 * Mint the codes an agent bought. Called once their payment settles; safe to
 * call again — anything already minted for this order is left alone.
 */
async function mintVouchers(orderRef) {
  const store = await getStore();
  const sale = await store.getAgentSale(orderRef);
  if (!sale || sale.kind !== 'vouchers') return [];

  let count = 0;
  let priceKobo = 0;
  try {
    const detail = JSON.parse(sale.detail || '{}');
    count = Math.max(0, Math.round(Number(detail.count) || 0));
    priceKobo = Math.max(0, Math.round(Number(detail.priceKobo) || 0));
  } catch {
    count = 0;
  }
  if (count <= 0) return [];

  const existing = await store.listVouchersByOrder(orderRef);
  const out = [...existing];
  while (out.length < count) {
    const code = await newVoucherCode();
    const row = await store.saveVoucher({
      code,
      agent_phone: sale.agent_phone,
      price_kobo: priceKobo,
      order_ref: orderRef,
      redeemed_by: null,
      redeemed_at: null,
    });
    out.push(row);
  }
  return out;
}

/**
 * A student redeems an agent's voucher and gets Premium for a year.
 * One code, one redemption — after that it is dead.
 */
async function redeemVoucher(code, phone) {
  const store = await getStore();
  const voucher = await store.getVoucher(code);
  if (!voucher) {
    const err = new Error('that voucher code does not exist');
    err.status = 404;
    throw err;
  }
  if (voucher.redeemed_by) {
    const err = new Error('that voucher code has already been used');
    err.status = 409;
    throw err;
  }

  const today = scoring.lagosDate();
  await store.saveVoucher({ ...voucher, redeemed_by: phone, redeemed_at: new Date().toISOString() });
  const user = await grantPremiumDays(phone, config.premiumDays);

  // The agent's margin was earned when they bought the voucher; nothing is
  // credited here. A receipt still goes out, because the student is the one
  // who needs proof of what they now own.
  try {
    const cred = await store.getCredential(phone);
    const to = (cred && cred.email) || (user && user.email) || null;
    if (to) {
      const { subject, html, text } = mailer.premiumReceipt({
        name: user.name,
        amountKobo: config.premiumPriceKobo,
        premiumUntil: user.premium_until,
        reference: `voucher-${voucher.code}`,
        months: Math.round(config.premiumDays / 30),
      });
      await mailer.send({ to, subject, html, text });
    }
  } catch (err) {
    console.warn('[agent] voucher receipt not sent:', err.message);
  }

  return { user, premiumUntil: user.premium_until, today };
}

/* ------------------------------ payouts ----------------------------- */

async function requestPayout(phone, { amount_kobo, bank_name, bank_account, bank_account_name } = {}) {
  const store = await getStore();
  const agent = await store.getAgent(phone);
  if (!agent || agent.status !== 'approved') {
    const err = new Error('only approved agents can withdraw');
    err.status = 403;
    throw err;
  }

  const { minPayoutKobo } = await rates();
  const amount = Math.round(Number(amount_kobo) || 0);
  if (amount <= 0) {
    const err = new Error('enter an amount to withdraw');
    err.status = 422;
    throw err;
  }
  if (amount < minPayoutKobo) {
    const err = new Error(`the minimum payout is ₦${naira(minPayoutKobo).toLocaleString('en-NG')}`);
    err.status = 422;
    throw err;
  }

  const balance = await balanceKobo(phone);
  if (amount > balance) {
    const err = new Error('that is more than your available balance');
    err.status = 422;
    throw err;
  }

  const payout = await store.savePayout({
    phone,
    amount_kobo: amount,
    bank_name: bank_name || agent.bank_name,
    bank_account: bank_account || agent.bank_account,
    bank_account_name: bank_account_name || agent.bank_account_name,
    status: 'pending',
    note: null,
  });

  // The money leaves the wallet the moment the request is made, so two rapid
  // requests cannot spend the same naira twice. Rejection pays it back.
  await store.addAgentLedger({
    phone,
    kind: 'payout',
    amount_kobo: -amount,
    ref: `payout:${payout.id}`,
    note: `Withdrawal request #${payout.id}`,
  });

  return payout;
}

async function decidePayout(id, action, note = null) {
  const store = await getStore();
  const payout = await store.getPayout(id);
  if (!payout) {
    const err = new Error('payout not found');
    err.status = 404;
    throw err;
  }
  if (payout.status !== 'pending') return payout; // idempotent

  if (action === 'paid') {
    return store.savePayout({ ...payout, status: 'paid', note, decided_at: new Date().toISOString() });
  }
  if (action === 'rejected') {
    const refunded = await store.addAgentLedger({
      phone: payout.phone,
      kind: 'payout_refund',
      amount_kobo: Math.abs(Number(payout.amount_kobo) || 0),
      ref: `payout:${payout.id}#refund`,
      note: note || `Withdrawal #${payout.id} rejected — returned to wallet`,
    });
    const updated = await store.savePayout({
      ...payout,
      status: 'rejected',
      note,
      decided_at: new Date().toISOString(),
    });
    return { payout: updated, refunded };
  }
  const err = new Error('action must be paid or rejected');
  err.status = 422;
  throw err;
}

module.exports = {
  AGENT_RATES_KEY,
  rates,
  saveRates,
  apply,
  normalizeCustomCode,
  setCustomCode,
  findAgentByCode,
  creditCommission,
  reverseCommission,
  backfillCommission,
  mintVouchers,
  redeemVoucher,
  requestPayout,
  decidePayout,
  balanceKobo,
  isSelfReferral,
  grantPremiumDays,
  naira,
};
