'use strict';

/**
 * Vtunaija exam-PIN adapter.
 *
 *   POST {base}/api/exam/   Authorization: Token <key>
 *   body: { exam_name, quantity, request-id }
 *
 * exam_name: 1=WAEC, 2=NECO, 3=NABTEB, 4=JAMB, 5=WAEC Registration, 6=NBAIS
 *
 * WHY THIS EXISTS ALONGSIDE VTUAFRICA
 * Vtunaija's contract is dramatically simpler — one token header, one number,
 * one request-id. But that simplicity hides something important: their docs
 * never mention JAMB's profile code, and a JAMB e-PIN is bound to the
 * candidate's profile at issue time. So this adapter:
 *
 *   - sells WAEC / NECO / NABTEB / NBAIS confidently (no profile binding), and
 *   - refuses JAMB unless `VTUNAIJA_JAMB={verified|unbound}` is set explicitly
 *     by whoever confirmed, in writing, how their JAMB flow works.
 *
 * That gate is the whole point: an unbound JAMB PIN costs ₦7,200 and is
 * unusable, and the failure is invisible until the student tries to register.
 */

const config = require('../config');

const BASE = () => (config.vtunaijaBaseUrl || 'https://vtunaija.com.ng/api').replace(/\/+$/, '');

/** Their ID space, mapped onto our product ids. */
const PRODUCTS = {
  'waec-result': {
    examName: '1',
    label: 'WAEC Result Checker PIN',
    kind: 'pin',
    retail: 5500,
    hasProfileCode: false,
  },
  'neco-result': {
    examName: '2',
    label: 'NECO Result Checking Token',
    kind: 'token',
    retail: 2600,
    hasProfileCode: false,
  },
  'nabteb-result': {
    examName: '3',
    label: 'NABTEB Result Checking PIN',
    kind: 'pin',
    retail: 1700,
    hasProfileCode: false,
  },
  'nbais-result': {
    examName: '6',
    label: 'NBAIS Result Checking PIN',
    kind: 'pin',
    retail: 1580,
    hasProfileCode: false,
  },
  'jamb-utme': {
    examName: '4',
    label: 'JAMB UTME Registration PIN',
    kind: 'jamb-pin',
    retail: 7200,
    maxNaira: 7200,
    hasProfileCode: true,
  },
  'jamb-de': {
    examName: '4',
    label: 'JAMB Direct Entry Registration PIN',
    kind: 'jamb-pin',
    retail: 7200,
    hasProfileCode: true,
  },
  'waec-reg': {
    examName: '5',
    label: 'WAEC GCE Registration PIN',
    kind: 'pin',
    retail: 6000,
    hasProfileCode: false,
  },
};

/**
 * How JAMB behaves on this vendor. Unset = refuse to sell JAMB.
 *   "unbound"  → PIN is not tied to a profile code (safe to sell to anyone)
 *   "verified" → vendor verifies the profile code for us (pass it through)
 */
const jambMode = () => (process.env.VTUNAIJA_JAMB || '').toLowerCase();

const isConfigured = () => Boolean(config.vtunaijaApiKey);

function priceOf(productId) {
  const p = PRODUCTS[productId];
  if (!p) return null;
  const marked = p.retail + (config.pinMarkupNaira || 0);
  return p.maxNaira ? Math.min(marked, p.maxNaira) : marked;
}

function catalogue() {
  const mode = jambMode();
  return Object.entries(PRODUCTS)
    .filter(([, p]) => !p.hasProfileCode || mode)
    .map(([id, p]) => ({
      id,
      label: p.label,
      kind: p.kind,
      price: priceOf(id),
      needsProfileCode: p.hasProfileCode && mode === 'verified',
    }));
}

async function call(path, body) {
  const res = await fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${config.vtunaijaApiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`vtunaija: unreadable response (${res.status})`);
  }

  // Their envelope is inconsistent: some errors carry `status`, some `Status`.
  const state = String(json.status || json.Status || '').toLowerCase();
  const message = String(json.message || json.api_response || '').trim();

  if (state === 'fail' || state === 'failed') {
    const err = new Error(message || 'vtunaija: request failed');
    err.insufficientBalance = /insufficient/i.test(message);
    err.badKey = /unauthori[sz]ed|invalid api key/i.test(message);
    throw err;
  }
  return json;
}

/** Wallet balance — the preflight that keeps us from selling into an empty float. */
async function balance() {
  const d = await call('/user/', {});
  const raw = d.wallet_balance ?? d.balance ?? d.user?.wallet_balance ?? '0';
  return { naira: Number(String(raw).replace(/[^\d.]/g, '')) || 0, username: d.username || null };
}

/**
 * We cannot verify a JAMB candidate's name through this API — their docs expose
 * no merchant-verify endpoint. Rather than pretend, this adapter says so, and
 * the route falls back to the provider that can.
 */
async function verifyJambProfile() {
  throw new Error(
    'vtunaija does not expose a JAMB profile verification endpoint; route JAMB elsewhere'
  );
}

function parsePins(d) {
  const out = [];
  const split = (v) =>
    String(v || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const pins = split(d.pin);
  const serials = split(d.serial);

  pins.forEach((pin, i) => {
    out.push({ serial: serials[i] || null, pin });
  });
  return out;
}

async function buyPin(productId, { ref, profileCode, quantity = 1 } = {}) {
  const p = PRODUCTS[productId];
  if (!p) throw new Error('unknown product');

  // Policy before plumbing: JAMB is refused on this vendor regardless of
  // whether a key is present, so the guard cannot be bypassed by config order.
  if (p.hasProfileCode) {
    const mode = jambMode();
    if (!mode) {
      throw new Error(
        'JAMB is disabled on vtunaija until their profile-code behaviour is confirmed'
      );
    }
    if (mode === 'verified' && !profileCode) {
      throw new Error('a JAMB profile code is required');
    }
  }

  if (!isConfigured()) throw new Error('vtunaija is not configured');
  if (!ref) throw new Error('a reference is required');

  const d = await call('/exam/', {
    exam_name: p.examName,
    quantity: String(quantity),
    'request-id': ref,
    ...(p.hasProfileCode && profileCode ? { profile_code: profileCode } : {}),
  });

  if (String(d.status || d.Status).toLowerCase() === 'processing') {
    const err = new Error('vtunaija: transaction still processing');
    err.processing = true;
    throw err;
  }

  const pins = parsePins(d);
  if (!pins.length) {
    // Money may have left the wallet with nothing usable returned.
    const err = new Error('vtunaija returned no PIN');
    err.refundRequired = true;
    throw err;
  }

  return { raw: d, ref, product: { id: productId, ...p }, pins };
}

/**
 * Look a purchase up by request-id.
 *
 * This is the only way to learn the truth after a timeout or a `processing`
 * answer — and it matters because Vtunaija publishes NO refund endpoint. If a
 * vend debits the wallet and then fails, nothing on their side puts the money
 * back. Reconciliation is manual, so we must at least know what happened.
 */
async function queryTransaction(ref) {
  const url = new URL(`${BASE()}/transactionquery/index.php`);
  url.searchParams.set('request-id', ref);

  const res = await fetch(url, {
    headers: {
      Authorization: `Token ${config.vtunaijaApiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));

  const d = json.data || {};
  const state = String(d.status || '').toLowerCase();
  return {
    found: Boolean(json.data),
    status: state || String(json.status || '').toLowerCase(),
    amount: Number(d.amount || 0),
    description: d.description || null,
    raw: json,
  };
}

module.exports = {
  id: 'vtunaija',
  queryTransaction,
  PRODUCTS,
  isConfigured,
  catalogue,
  priceOf,
  balance,
  verifyJambProfile,
  buyPin,
  parsePins,
  jambMode,
};
