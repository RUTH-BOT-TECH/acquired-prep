'use strict';

/**
 * Payment gateway. Flutterwave Standard Checkout, v3.
 *
 * Why this file exists
 *   The first version of payments went straight at api.paystack.co from two
 *   different routes. Switching provider meant rewriting both, and the two
 *   copies disagreed about nothing until they disagreed about money.
 *
 * The 100x trap this file is built to prevent
 *   Paystack is called in KOBO: 100000 means ₦1,000.
 *   Flutterwave is called in NAIRA: 1000 means ₦1,000.
 *   Every amount in this app is stored in kobo (pin_order.amount, etc). So
 *   there is exactly one conversion point — koboToNaira() below — and
 *   nothing else is allowed to divide by 100.
 *
 * Two hard rules, both from Flutterwave's own docs:
 *   1. The redirect back from checkout proves NOTHING. Anyone can hit
 *      /payment/verify?status=successful. Every activation re-queries
 *      GET /v3/transactions/{id}/verify and checks status, amount,
 *      currency and tx_ref before giving value.
 *   2. The v3 webhook header `verif-hash` is your own shared secret echoed
 *      back. It does not sign the body, so a valid header proves the sender
 *      knows the secret and nothing more. The webhook is a *trigger* to go
 *      and verify — never a source of truth on its own.
 */

const config = require('../config');

const BASE = 'https://api.flutterwave.com/v3';

const settings = () => config.flutterwave;

/** Is the gateway usable at all right now? */
function configured() {
  const s = settings();
  return Boolean(s.secretKey);
}

/** Naira, for Flutterwave. The only place kobo is divided. */
function koboToNaira(kobo) {
  return Math.round(Number(kobo) || 0) / 100;
}

/**
 * Flutterwave's cut, and how to keep it off our margin.
 *
 * Nigeria local rate: 2% (1.4% transaction + 0.6% platform). VAT at 7.5% is
 * charged on that fee. By default Flutterwave takes both out of settlement,
 * so a N1,000 sale credits N978.
 *
 * To have the full N1,000 land, the student is charged the amount that
 * settles to exactly N1,000 after the fee is removed:
 *
 *     student = base / (1 - rate * (1 + vat))
 *
 * N1,000 -> N1,021.60 off the student -> fee N20.43 + VAT N1.53 -> N1,000
 * settles. The maths is not "add 2.15%" (which leaves you short by a few
 * kobo every time); it is solved so the remainder is exact.
 */
function feeSplit(baseKobo) {
  const { feeRate, vatRate, passFees } = settings();
  const base = Math.round(Number(baseKobo) || 0);
  if (!passFees || !feeRate) {
    return { baseKobo: base, totalKobo: base, feeKobo: 0, vatKobo: 0, chargeKobo: 0 };
  }
  const rate = feeRate * (1 + vatRate);
  let total = Math.ceil(base / (1 - rate));
  let fee = Math.round(total * feeRate);
  let vat = Math.round(fee * vatRate);

  // Rounding can settle a kobo short. Walk the total up until the remainder
  // is at least the price — a kobo over is invisible, a kobo under means the
  // sale quietly loses money on every order.
  for (let i = 0; i < 5 && total - fee - vat < base; i += 1) {
    total += 1;
    fee = Math.round(total * feeRate);
    vat = Math.round(fee * vatRate);
  }

  return {
    baseKobo: base,
    totalKobo: total,
    feeKobo: fee,
    vatKobo: vat,
    settleKobo: total - fee - vat,
    chargeKobo: total - base, // exactly what the student sees as the charge
  };
}

/** Naira back to kobo, for storage and comparisons. */
function nairaToKobo(naira) {
  return Math.round((Number(naira) || 0) * 100);
}

function makeReference(prefix = 'aceutme') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Create a hosted checkout. Returns { link, tx_ref }.
 * `amountKobo` is what the app stores; conversion happens here and nowhere else.
 */
async function createCheckout({ amountKobo, txRef, email, phone, name, purpose, meta = {} }) {
  if (!configured()) {
    const err = new Error('payments are not configured');
    err.code = 'NOT_CONFIGURED';
    throw err;
  }

  const body = {
    tx_ref: txRef,
    amount: koboToNaira(amountKobo),
    currency: 'NGN',
    redirect_url: config.flutterwave.redirectUrl,
    // The ONLY place the accepted methods are defined. Kept in config so the
    // list can change without a build, and so the reason each method is in or
    // out lives next to the fee it costs us.
    payment_options: config.flutterwave.paymentOptions,
    /* How long the transfer account on Flutterwave's page stays valid.
     *
     * Their default is 15 minutes. That is fine for a card and useless for a
     * bank transfer: a parent on a different bank can easily take longer, and
     * when the window closes the student is left with a dead page and money
     * they may already have sent. An hour covers the realistic case without
     * leaving accounts open all day. */
    bank_transfer_options: { expires: config.flutterwave.transferExpirySeconds },
    customer: {
      email: email || `student-${phone}@acquiredprep.app`,
      phonenumber: phone || undefined,
      name: name || undefined,
    },
    customizations: {
      title: 'ACQUIRED PREP',
      description: purpose || 'ACQUIRED PREP payment',
      logo: `${config.publicBaseUrl || ''}/icon.svg`,
    },
    // Flutterwave echoes this back on verify and on the webhook. It is how a
    // payment is tied to the student when they close the tab and come back.
    // Every value must be a STRING — Flutterwave's validation rejects typed
    // meta inconsistently across their edge nodes ("One or more required
    // parameters missing"), so nothing here is allowed to serialise as a
    // number or null.
    meta: Object.fromEntries(
      Object.entries({ phone, kind: purpose, ...meta })
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => [k, String(v)])
    ),
  };

  const res = await fetch(`${BASE}/payments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.flutterwave.secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => ({}));
  const link = json?.data?.link;
  if (!res.ok || json?.status !== 'success' || !link) {
    const err = new Error(json?.message || 'flutterwave could not create a checkout');
    err.code = 'GATEWAY_ERROR';
    err.detail = json;
    throw err;
  }
  return { link, txRef };
}

/**
 * Create a dedicated bank account for one payment (Pay With Bank Transfer).
 *
 * We do NOT rely on Flutterwave's hosted checkout here. Its bank-transfer tab
 * depends on "Enable Dashboard Payment Options" being switched off and the
 * method being enabled on the account; when either is missing the page strips
 * the method and the student sees a blank checkout. Asking the API for the
 * account directly removes both dependencies — if this call succeeds we have
 * an account number, and if it fails we say so plainly instead of showing a
 * dead page.
 *
 * The account is single-use and expires; `expires` is in seconds.
 */
async function createVirtualAccount({ amountKobo, txRef, email, phone, name, narration, expires = 3600 }) {
  if (!configured()) {
    const err = new Error('payments are not configured');
    err.code = 'NOT_CONFIGURED';
    throw err;
  }

  const [firstname, ...rest] = String(name || 'ACQUIRED PREP Student').split(' ');

  const res = await fetch(`${BASE}/virtual-account-numbers`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.flutterwave.secretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: email || `student-${phone}@acquiredprep.app`,
      amount: koboToNaira(amountKobo),
      currency: 'NGN',
      tx_ref: txRef,
      phonenumber: phone || undefined,
      firstname: firstname || 'Student',
      lastname: rest.join(' ') || 'ACQUIRED PREP',
      narration: String(narration || 'ACQUIRED PREP').slice(0, 35),
      expires: Math.min(Math.max(Number(expires) || 3600, 60), 86400),
    }),
  });

  const json = await res.json().catch(() => ({}));
  const d = json?.data;
  if (!res.ok || json?.status !== 'success' || !d?.account_number) {
    const err = new Error(json?.message || 'flutterwave could not create an account number');
    err.code = 'GATEWAY_ERROR';
    err.detail = json;
    throw err;
  }

  return {
    accountNumber: String(d.account_number),
    bankName: d.bank_name || 'Flutterwave MFB',
    amount: Number(d.amount),
    expiresAt: d.expiry_date || null,
    flwRef: d.flw_ref || null,
    note: d.note || null,
  };
}

/**
 * Verify a transaction by the id Flutterwave gave us.
 * Returns null when it cannot be verified at all; otherwise the transaction.
 */
async function verifyTransaction(transactionId) {
  if (!configured()) return null;
  const res = await fetch(`${BASE}/transactions/${encodeURIComponent(transactionId)}/verify`, {
    headers: { Authorization: `Bearer ${config.flutterwave.secretKey}` },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.status !== 'success' || !json.data) return null;
  return json.data;
}

/**
 * Verify by tx_ref instead of id. Used when the webhook arrives before the
 * student is redirected back, so we have a reference but no transaction id.
 * Flutterwave has no lookup-by-ref on v3, so we match on the merchant ref.
 */
async function findByReference(txRef) {
  const transactionId = await transactionIdForReference(txRef);
  if (!transactionId) return null;
  return verifyTransaction(transactionId);
}

/**
 * Find the Flutterwave transaction id for a tx_ref we generated.
 *
 * Two attempts, because the filter is not dependable across payment types:
 * a transfer paid into a virtual account shows up in the transaction list,
 * but `?tx_ref=` does not always narrow to it. So if the filter comes back
 * empty we scan the newest transactions and match the reference ourselves.
 * Scanning is safe: tx_ref is unique per attempt, so a match is that payment.
 */
async function transactionIdForReference(txRef) {
  if (!configured()) return null;

  const get = async (path) => {
    const res = await fetch(`${BASE}${path}`, {
      headers: { Authorization: `Bearer ${config.flutterwave.secretKey}` },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.status !== 'success') return [];
    const rows = json?.data?.data || json?.data || [];
    return Array.isArray(rows) ? rows : [];
  };

  // Attempt 1: ask Flutterwave to filter.
  const filtered = await get(`/transactions?tx_ref=${encodeURIComponent(txRef)}&page=1`);
  const exact = filtered.find((r) => r.tx_ref === txRef);
  if (exact?.id) return exact.id;

  // Attempt 2: read the last couple of pages and match locally. Transfers
  // arrive within a minute of the student paying, so this window is generous.
  for (const page of [1, 2]) {
    const rows = await get(`/transactions?page=${page}`);
    const hit = rows.find((r) => r.tx_ref === txRef);
    if (hit?.id) return hit.id;
  }
  return null;
}

/**
 * The only function that may declare a payment good.
 *
 * The checks are the four Flutterwave's docs insist on: status, amount,
 * currency and reference. Amount is compared in kobo on both sides so the
 * unit difference cannot produce a false pass.
 */
async function confirm({ txRef, transactionId, expectedKobo }) {
  const tx = transactionId
    ? await verifyTransaction(transactionId)
    : await findByReference(txRef);

  if (!tx) return { paid: false, reason: 'could-not-verify', tx: null };

  const status = String(tx.status || '').toLowerCase();
  if (status !== 'successful') {
    return { paid: false, reason: `status:${status || 'unknown'}`, tx };
  }
  if (txRef && String(tx.tx_ref) !== String(txRef)) {
    return { paid: false, reason: 'reference-mismatch', tx };
  }
  if (String(tx.currency || '').toUpperCase() !== 'NGN') {
    return { paid: false, reason: 'currency-mismatch', tx };
  }

  // Flutterwave reports naira. Store and compare in kobo.
  const paidKobo = nairaToKobo(tx.charged_amount ?? tx.amount);
  if (expectedKobo != null && paidKobo + 1 < Number(expectedKobo)) {
    return { paid: false, reason: 'underpaid', paidKobo, tx };
  }

  return { paid: true, paidKobo, tx };
}

/**
 * v3 webhook authenticity.
 * `verif-hash` must equal the secret hash set in the Flutterwave dashboard.
 * This proves the sender knows the secret — it does NOT prove the body is
 * genuine, which is why every caller must still call confirm().
 */
function webhookSecretMatches(headerValue) {
  const expected = settings().secretHash;
  if (!expected) return false; // no hash configured => refuse everything
  if (typeof headerValue !== 'string' || headerValue.length !== expected.length) return false;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  return a.length === b.length && require('node:crypto').timingSafeEqual(a, b);
}

module.exports = {
  configured,
  koboToNaira,
  nairaToKobo,
  makeReference,
  feeSplit,
  createCheckout,
  createVirtualAccount,
  verifyTransaction,
  transactionIdForReference,
  confirm,
  webhookSecretMatches,
};
