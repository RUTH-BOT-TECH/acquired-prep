'use strict';

/**
 * The agent / reseller programme, API side.
 *
 * Two audiences share this file and they never blur:
 *
 *   /agent/*        — the agent themselves (requireAuth: a normal signed-in
 *                     student account that has applied). Sells Premium via
 *                     their link/code or via voucher codes they buy at the
 *                     agent price and resell at face value.
 *   /admin/agents*  — the console (requireAdmin): approve applicants, pay or
 *                     reject withdrawals, set the rates.
 *
 * PIN selling is deliberately absent: the programme sells Premium only until
 * exam-PIN reselling is designed properly.
 */

const express = require('express');
const { wrap, ApiError } = require('../middleware/error');
const { requireAuth } = require('./auth');
const { requireAdmin } = require('./admin');
const { getStore } = require('../store');
const config = require('../config');
const gateway = require('../lib/paymentGateway');
const agents = require('../lib/agents');

const router = express.Router();

function maskPhone(p) {
  const s = String(p || '');
  return s.length < 7 ? s : `${s.slice(0, 4)}***${s.slice(-3)}`;
}

/** Everything the agent dashboard needs, in one payload. */
async function dashboardPayload(phone) {
  const store = await getStore();
  const agent = await store.getAgent(phone);
  const [balance, ledger, vouchers, payouts, liveRates, referred] = await Promise.all([
    agents.balanceKobo(phone),
    store.listAgentLedger(phone, 100),
    agent ? store.listVouchers(phone, 100) : [],
    store.listPayouts(phone, 50),
    agents.rates(),
    agent ? store.listUsersByAgentRef(agent.code) : [],
  ]);

  // The teacher's own students — who joined with their code and who has gone
  // Premium. Phones are masked; the names are the ones students signed up with.
  const students = referred
    .map((u) => ({
      name: u.name || null,
      phone: maskPhone(u.phone),
      joined: u.created_at || null,
      premiumUntil: u.premium_until || null,
      premium: Boolean(u.premium_until),
    }))
    .sort((a, b) => String(b.joined || '').localeCompare(String(a.joined || '')));

  const earned = (row) => Number(row.amount_kobo) > 0 && row.kind !== 'payout_refund';
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const totalEarnedKobo = ledger.filter(earned).reduce((sum, r) => sum + Number(r.amount_kobo), 0);
  const monthEarnedKobo = ledger
    .filter((r) => earned(r) && String(r.created_at || '') >= monthAgo)
    .reduce((sum, r) => sum + Number(r.amount_kobo), 0);

  return {
    ok: true,
    agent,
    balanceKobo: balance,
    ledger,
    vouchers,
    payouts,
    rates: liveRates,
    students,
    stats: {
      studentsCount: students.length,
      payingCount: students.filter((s) => s.premium).length,
      totalEarnedKobo,
      monthEarnedKobo,
    },
  };
}

/* ====================================================================== */
/*  Agent-facing                                                          */
/* ====================================================================== */

/** GET /agent/status — signed in? applied? what are the rates? */
router.get(
  '/agent/status',
  requireAuth,
  wrap(async (req, res) => {
    const store = await getStore();
    const agent = await store.getAgent(req.user.phone);
    res.json({ ok: true, agent, rates: await agents.rates() });
  })
);

/**
 * POST /agent/apply  { bank_name, bank_account, bank_account_name }
 *
 * Free to join. The account is `pending` until the console approves it —
 * and only an approved agent can earn or withdraw.
 */
router.post(
  '/agent/apply',
  requireAuth,
  wrap(async (req, res) => {
    const body = req.body || {};
    const bank_name = String(body.bank_name || body.bankName || '').trim();
    const bank_account = String(body.bank_account || body.bankAccount || '').trim();
    const bank_account_name = String(body.bank_account_name || body.bankAccountName || '').trim();
    const code = String(body.code || body.ref_code || body.refCode || '').trim();
    if (!bank_account || !bank_name) {
      throw new ApiError(422, 'your bank name and account number are needed for withdrawals');
    }
    const agent = await agents.apply(req.user.phone, {
      bank_name,
      bank_account,
      bank_account_name,
      code,
    });
    res.json({
      ok: true,
      agent,
      message:
        agent.status === 'approved'
          ? 'Your agent account is active.'
          : 'Application received — you will be able to sell as soon as it is approved.',
    });
  })
);

/**
 * PUT /agent/code  { code }
 *
 * Claim a personal referral code — a teacher wants their nickname as the
 * code (TUNDE, MATHSCHAMP) because that is what their students will type
 * and remember. Refused once students already carry the current code.
 */
router.put(
  '/agent/code',
  requireAuth,
  wrap(async (req, res) => {
    const code = String((req.body || {}).code || '').trim();
    const agent = await agents.setCustomCode(req.user.phone, code);
    res.json({ ok: true, agent, message: `Your referral code is now ${agent.code}.` });
  })
);

/** GET /agent/dashboard — the wallet page: balance, ledger, vouchers, payouts. */
router.get(
  '/agent/dashboard',
  requireAuth,
  wrap(async (req, res) => {
    const store = await getStore();
    const agent = await store.getAgent(req.user.phone);
    if (!agent) throw new ApiError(404, 'you have not applied as an agent yet');
    res.json(await dashboardPayload(req.user.phone));
  })
);

/**
 * POST /agent/vouchers  { count }
 *
 * Buy Premium codes at the agent price. The margin is the agent's the moment
 * they buy: one code costs them `voucherPriceKobo` and redeems for a full
 * year of Premium (₦2,000 of value on defaults).
 *
 * Settlement happens through the ordinary payment machinery — but a voucher
 * order NEVER activates Premium on the buyer: it mints codes. The payment row
 * exists so there is one audit trail for every naira in the system.
 */
router.post(
  '/agent/vouchers',
  requireAuth,
  wrap(async (req, res) => {
    const store = await getStore();
    const agent = await store.getAgent(req.user.phone);
    if (!agent || agent.status !== 'approved') {
      throw new ApiError(403, 'only approved agents can buy voucher codes');
    }

    const count = Math.round(Number((req.body || {}).count) || 0);
    if (count < 1 || count > 50) {
      throw new ApiError(422, 'choose between 1 and 50 codes');
    }

    const { voucherPriceKobo } = await agents.rates();
    const baseKobo = count * voucherPriceKobo;
    const split = gateway.feeSplit(baseKobo);
    const reference = gateway.makeReference('agent-vouchers');

    await store.savePayment({
      reference,
      phone: req.user.phone,
      amount: split.totalKobo,
      status: 'pending',
      channel: 'agent-vouchers',
      created_at: new Date().toISOString(),
    });
    await store.saveAgentSale({
      reference,
      agent_phone: req.user.phone,
      code: agent.code,
      kind: 'vouchers',
      detail: JSON.stringify({ count, priceKobo: voucherPriceKobo }),
      phone: req.user.phone,
    });

    // The same two doors as Premium: hosted checkout first, dedicated account
    // second (or the other way around when config says so).
    let link = null;
    let account = null;
    let problem = null;
    const wantsLink = config.flutterwave.mode !== 'transfer';
    const email = `agent-${req.user.phone}@acquiredprep.app`;

    try {
      if (wantsLink) {
        link = (
          await gateway.createCheckout({
            amountKobo: split.totalKobo,
            txRef: reference,
            email,
            phone: req.user.phone,
            purpose: `ACQUIRED PREP agent vouchers ×${count}`,
            meta: { phone: req.user.phone, product: 'agent-vouchers', count },
          })
        ).link;
      } else {
        account = await gateway.createVirtualAccount({
          amountKobo: split.totalKobo,
          txRef: reference,
          email,
          phone: req.user.phone,
          name: `Agent ${agent.code}`,
          narration: 'ACQUIRED PREP agent vouchers',
          expires: 3600,
        });
      }
    } catch (err) {
      problem = err.message;
      console.warn('[agent] primary checkout failed, trying the other:', problem);
      try {
        if (wantsLink) {
          account = await gateway.createVirtualAccount({
            amountKobo: split.totalKobo,
            txRef: reference,
            email,
            phone: req.user.phone,
            name: `Agent ${agent.code}`,
            narration: 'ACQUIRED PREP agent vouchers',
            expires: 3600,
          });
        } else {
          link = (
            await gateway.createCheckout({
              amountKobo: split.totalKobo,
              txRef: reference,
              email,
              phone: req.user.phone,
              purpose: `ACQUIRED PREP agent vouchers ×${count}`,
              meta: { phone: req.user.phone, product: 'agent-vouchers', count },
            })
          ).link;
        }
      } catch (err2) {
        await store.savePayment({
          reference,
          phone: req.user.phone,
          amount: split.totalKobo,
          status: 'failed',
          channel: 'agent-vouchers',
        });
        throw new ApiError(502, 'could not create a payment', err2.message);
      }
    }

    res.json({
      ok: true,
      message: `${count} Premium voucher code${count === 1 ? '' : 's'} — ₦${agents.naira(split.totalKobo).toLocaleString('en-NG')}`,
      reference,
      count,
      amount: split.totalKobo / 100,
      price: split.baseKobo / 100,
      fee: { charge: split.chargeKobo / 100 },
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
 * GET /agent/vouchers/confirm?reference=...
 *
 * Poll while paying. When the money lands this mints the codes — exactly once,
 * no matter how many times it is polled or whether a webhook got here first.
 */
router.get(
  '/agent/vouchers/confirm',
  requireAuth,
  wrap(async (req, res) => {
    const reference = String(req.query.reference || '').trim();
    if (!reference) throw new ApiError(422, 'a reference is required');

    const store = await getStore();
    const sale = await store.getAgentSale(reference);
    if (!sale || sale.kind !== 'vouchers') throw new ApiError(404, 'unknown voucher order');
    if (sale.agent_phone !== req.user.phone) throw new ApiError(403, 'not your order');

    const payment = await store.getPayment(reference);
    const settled = payment && String(payment.status).toLowerCase() === 'success';

    if (!settled) {
      const result = await gateway
        .confirm({ txRef: reference, expectedKobo: payment?.amount })
        .catch(() => ({ paid: false }));
      if (!result.paid) {
        return res.json({ ok: true, paid: false, status: 'waiting' });
      }
      await store.savePayment({
        ...payment,
        reference,
        phone: sale.agent_phone,
        amount: payment?.amount ?? result.paidKobo,
        status: 'success',
        channel: 'agent-vouchers',
        paid_at: new Date().toISOString(),
      });
    }

    const vouchers = await agents.mintVouchers(reference);
    res.json({
      ok: true,
      paid: true,
      vouchers: vouchers.map((v) => ({ code: v.code, redeemed: Boolean(v.redeemed_by) })),
    });
  })
);

/**
 * POST /agent/voucher/redeem  { code }
 *
 * The student's side: one code, one year of Premium. Redeeming does NOT pay
 * the agent a commission — their margin was earned when they bought the code.
 */
router.post(
  '/agent/voucher/redeem',
  requireAuth,
  wrap(async (req, res) => {
    const code = String((req.body || {}).code || '').trim();
    if (!code) throw new ApiError(422, 'enter the voucher code');
    const result = await agents.redeemVoucher(code, req.user.phone);
    res.json({
      ok: true,
      message: `✅ Voucher redeemed — Premium is active until ${result.premiumUntil}.`,
      premiumUntil: result.premiumUntil,
    });
  })
);

/**
 * POST /agent/withdraw  { amount_kobo, bank_name?, bank_account?, bank_account_name? }
 *
 * The wallet pays out at the minimum and above. The money leaves the balance
 * immediately (so it cannot be spent twice) and comes back if the console
 * rejects the request.
 */
router.post(
  '/agent/withdraw',
  requireAuth,
  wrap(async (req, res) => {
    const body = req.body || {};
    // The dashboard form collects naira (what agents think in); kobo is the
    // only unit that ever reaches storage. Accept either.
    const raw = body.amount_kobo ?? body.amountKobo;
    const amountKobo =
      raw !== undefined ? Math.round(Number(raw) || 0) : Math.round((Number(body.amount_naira ?? body.amountNaira) || 0) * 100);
    const payout = await agents.requestPayout(req.user.phone, {
      amount_kobo: amountKobo,
      bank_name: body.bank_name || body.bankName,
      bank_account: body.bank_account || body.bankAccount,
      bank_account_name: body.bank_account_name || body.bankAccountName,
    });
    const balance = await agents.balanceKobo(req.user.phone);
    res.json({
      ok: true,
      payout,
      balanceKobo: balance,
      message: `Withdrawal of ₦${agents.naira(payout.amount_kobo).toLocaleString('en-NG')} requested — you will be paid to ${payout.bank_name || 'your bank'} shortly.`,
    });
  })
);

/* ====================================================================== */
/*  Admin console                                                         */
/* ====================================================================== */

/** GET /admin/agents — every applicant with balance and pending payout totals. */
router.get(
  '/admin/agents',
  requireAdmin,
  wrap(async (_req, res) => {
    const store = await getStore();
    const list = await store.listAgents();
    const agentsOut = await Promise.all(
      list.map(async (a) => ({
        ...a,
        balanceKobo: await agents.balanceKobo(a.phone),
        earnedKobo: (await store.listAgentLedger(a.phone, 500))
          .filter((l) => Number(l.amount_kobo) > 0)
          .reduce((s, l) => s + Number(l.amount_kobo), 0),
      }))
    );
    res.json({ ok: true, agents: agentsOut, rates: await agents.rates() });
  })
);

/** POST /admin/agents/:phone/decide  { action: approve|reject|suspend|reopen } */
router.post(
  '/admin/agents/:phone/decide',
  requireAdmin,
  wrap(async (req, res) => {
    const phone = String(req.params.phone || '');
    const action = String((req.body || {}).action || '');
    const store = await getStore();
    const agent = await store.getAgent(phone);
    if (!agent) throw new ApiError(404, 'agent not found');

    const next = {
      approve: { status: 'approved', approved_at: new Date().toISOString() },
      reject: { status: 'rejected', approved_at: null },
      suspend: { status: 'suspended', approved_at: agent.approved_at },
      reopen: { status: 'approved', approved_at: agent.approved_at || new Date().toISOString() },
    }[action];
    if (!next) throw new ApiError(422, 'action must be approve, reject, suspend or reopen');

    const updated = await store.saveAgent({ ...agent, ...next });

    // Approving (or reopening) pays out every commission the agent earned
    // while under review — a teacher's early sales are never lost.
    let backfilled = 0;
    if (updated.status === 'approved') {
      backfilled = await agents.backfillCommission(phone);
    }
    res.json({ ok: true, agent: updated, backfilledCommission: backfilled });
  })
);

/** GET /admin/agent-sales — who sold what, commission attribution and orders. */
router.get(
  '/admin/agent-sales',
  requireAdmin,
  wrap(async (_req, res) => {
    const store = await getStore();
    const agentsList = await store.listAgents();
    const sales = [];
    for (const a of agentsList) {
      const vouchers = await store.listVouchers(a.phone, 500);
      // agent_sales has no list-by-agent in the store surface; the ledger
      // carries the same references and is already per-agent.
      const ledger = await store.listAgentLedger(a.phone, 500);
      for (const l of ledger) {
        if (l.ref && !String(l.ref).startsWith('payout')) {
          sales.push({
            agent_phone: a.phone,
            code: a.code,
            kind: l.kind,
            reference: l.ref,
            amount_kobo: l.amount_kobo,
            note: l.note,
            created_at: l.created_at,
          });
        }
      }
      for (const v of vouchers) {
        sales.push({
          agent_phone: a.phone,
          code: a.code,
          kind: v.redeemed_by ? 'voucher-redeemed' : 'voucher',
          reference: v.code,
          amount_kobo: -Number(v.price_kobo || 0),
          note: v.redeemed_by ? `redeemed by ${v.redeemed_by}` : 'in stock',
          created_at: v.created_at,
        });
      }
    }
    sales.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    res.json({ ok: true, sales: sales.slice(0, 300) });
  })
);

/** GET /admin/agent-payouts — withdrawal queue. */
router.get(
  '/admin/agent-payouts',
  requireAdmin,
  wrap(async (_req, res) => {
    const store = await getStore();
    res.json({ ok: true, payouts: await store.listPayouts(null, 200), rates: await agents.rates() });
  })
);

/** POST /admin/agent-payouts/:id/decide  { action: paid|rejected, note? } */
router.post(
  '/admin/agent-payouts/:id/decide',
  requireAdmin,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const result = await agents.decidePayout(id, String(body.action || ''), body.note || null);
    res.json({ ok: true, result });
  })
);

/** GET /admin/agent-rates — the live commission/voucher/payout settings. */
router.get(
  '/admin/agent-rates',
  requireAdmin,
  wrap(async (_req, res) => {
    res.json({ ok: true, rates: await agents.rates() });
  })
);

/**
 * POST /admin/agent-rates  { commissionKobo?, voucherPriceKobo?, minPayoutKobo? }
 *
 * Rates in kobo. Changing them never touches a credit already in a ledger —
 * past sales keep the rate they were sold at.
 */
router.post(
  '/admin/agent-rates',
  requireAdmin,
  wrap(async (req, res) => {
    const body = req.body || {};
    const rates = await agents.saveRates({
      commissionKobo: body.commissionKobo,
      voucherPriceKobo: body.voucherPriceKobo,
      minPayoutKobo: body.minPayoutKobo,
    });
    res.json({ ok: true, rates });
  })
);

/**
 * POST /admin/agent-sales/:reference/reverse  — refunds claw a commission
 * back with a negative ledger row. The original credit is never deleted.
 */
router.post(
  '/admin/agent-sales/:reference/reverse',
  requireAdmin,
  wrap(async (req, res) => {
    const reference = String(req.params.reference || '');
    const row = await agents.reverseCommission(reference, (req.body || {}).note || 'refund');
    res.json({ ok: true, reversal: row });
  })
);

module.exports = router;
