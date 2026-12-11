'use strict';

/**
 * Exam PIN vending — WAEC / NECO / NABTEB / NBAIS / JAMB.
 *
 * Provider: VTUAfrica reseller gateway.
 *   purchase  GET {base}/exam-pin/?apikey=&service=&product_code=&quantity=&ref=
 *   verify    GET {base}/merchant-verify/?apikey=&serviceName=jamb&profilecode=&product_code=
 *
 * Money rules that this module exists to enforce:
 *   1. A PIN is bought with OUR prepaid wallet. If we vend before the customer's
 *      payment is confirmed, an abandoned checkout costs us a real PIN.
 *   2. Prices come from this table, never from the browser. The browser only
 *      ever sends a product id.
 *   3. `ref` is idempotent: the same ref must never buy two PINs.
 *
 * JAMB caps what may be charged (₦7,200 / ₦8,700 for 2027). `maxNaira` encodes
 * that ceiling so we cannot accidentally mark it up past the approved price.
 */

const config = require('../config');

/** The catalogue: the only products we will ever sell. */
const PRODUCTS = {
  'waec-result': {
    service: 'waec',
    productCode: '1',
    label: 'WAEC Result Checker PIN',
    kind: 'pin',
    retail: 5500,
    maxNaira: null,
  },
  'waec-verification': {
    service: 'waec',
    productCode: '3',
    label: 'WAEC Verification PIN',
    kind: 'pin',
    retail: 6000,
    maxNaira: null,
  },
  'neco-result': {
    service: 'neco',
    productCode: '1',
    label: 'NECO Result Checking Token',
    kind: 'token',
    retail: 2200,
    maxNaira: null,
  },
  'nabteb-result': {
    service: 'nabteb',
    productCode: '1',
    label: 'NABTEB Result Checking PIN',
    kind: 'pin',
    retail: 1500,
    maxNaira: null,
  },
  'jamb-utme': {
    service: 'jamb',
    productCode: '1',
    label: 'JAMB UTME Registration PIN (without mock)',
    kind: 'jamb-pin',
    retail: 7200,
    maxNaira: 7200, // JAMB approved price for 2027
  },
  'jamb-utme-mock': {
    service: 'jamb',
    productCode: '1',
    label: 'JAMB UTME Registration PIN (with mock)',
    kind: 'jamb-pin',
    retail: 8700,
    maxNaira: 8700,
  },
  'jamb-de': {
    service: 'jamb',
    productCode: '2',
    label: 'JAMB Direct Entry Registration PIN',
    kind: 'jamb-pin',
    retail: 7200,
    maxNaira: null,
  },
};

const isConfigured = () => Boolean(config.vtuApiKey);

function baseUrl() {
  // The sandbox lives at a sibling path; kept explicit so a mistyped env var
  // can never mix live money with sandbox tests.
  if (config.vtuSandbox) return 'https://vtuafrica.com.ng/portal/api-test';
  return config.vtuBaseUrl.replace(/\/+$/, '');
}

/** What we charge the customer: seller price + configured markup, capped. */
function priceOf(productId) {
  const p = PRODUCTS[productId];
  if (!p) return null;
  const marked = p.retail + (config.pinMarkupNaira || 0);
  return p.maxNaira ? Math.min(marked, p.maxNaira) : marked;
}

/** The public catalogue — safe to send to the browser. */
function catalogue() {
  return Object.entries(PRODUCTS).map(([id, p]) => ({
    id,
    label: p.label,
    kind: p.kind,
    price: priceOf(id),
    needsProfileCode: p.service === 'jamb',
  }));
}

function newRef() {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 10);
  return `AP-${stamp}-${rand}`;
}

async function call(path, params) {
  const url = new URL(`${baseUrl()}/${path}/`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  url.searchParams.set('apikey', config.vtuApiKey);

  const res = await fetch(url, {
    headers: { Accept: 'application/json, text/plain, */*' },
    signal: AbortSignal.timeout(30_000),
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`vtu: unreadable response (${res.status})`);
  }

  const d = json.description || {};
  const message = String(d.message || d.Status || '').trim();

  // Their gateway answers HTTP 200 with a code in the body, so the code — not
  // the status line — decides whether the call worked. 101 = completed.
  if (Number(json.code) !== 101) {
    const err = new Error(message || `vtu: request failed (${json.code})`);
    err.vtuCode = json.code;
    err.insufficientBalance = /insufficient/i.test(message);
    err.badKey = /invalid account|valid apikey/i.test(message);
    throw err;
  }
  return d;
}

/** Verify a JAMB Profile ID and return the candidate's name. */
async function verifyJambProfile(profileCode, productId = 'jamb-utme') {
  const p = PRODUCTS[productId];
  if (!p || p.service !== 'jamb') throw new Error('not a JAMB product');
  const d = await call('merchant-verify', {
    serviceName: 'jamb',
    profilecode: profileCode,
    product_code: p.productCode,
  });
  return { name: d.Customer || null, profileCode: d.ProfileCode || profileCode };
}

/**
 * Buy one PIN. Returns { pins:[{serial,pin}], raw, ref }.
 *
 * `ref` must be unique per purchase and stable across retries — the server
 * stores it before calling, so a network failure cannot double-charge us.
 */
async function buyPin(productId, { ref, profileCode, email, phone, quantity = 1 } = {}) {
  const p = PRODUCTS[productId];
  if (!p) throw new Error('unknown product');
  if (!isConfigured()) throw new Error('exam PIN vending is not configured');
  if (!ref) throw new Error('a reference is required');
  if (p.service === 'jamb' && !profileCode) {
    throw new Error('a JAMB profile code is required');
  }

  const d = await call('exam-pin', {
    service: p.service,
    product_code: p.productCode,
    quantity,
    ref,
    profilecode: p.service === 'jamb' ? profileCode : undefined,
    sender: p.service === 'jamb' ? email : undefined,
    phone: p.service === 'jamb' ? phone : undefined,
  });

  return { raw: d, ref, product: { id: productId, ...p }, pins: parsePins(d) };
}

/**
 * Pull (serial, pin) pairs out of whatever shape the gateway returns:
 *   "WR23454<=>456786564"   → serial<=>pin
 *   "Serial No:WRN123, pin: 098765" → free text
 *   { cards: [{ Serial, Pin }] }
 */
function parsePins(d) {
  const out = [];

  if (Array.isArray(d.cards)) {
    for (const c of d.cards) {
      const serial = c.Serial || c.serial || null;
      const pin = c.Pin || c.pin || null;
      if (pin) out.push({ serial, pin });
    }
    if (out.length) return out;
  }

  const raw = d.pins || d.Pin || d.purchased_code || '';
  if (!raw) return out;

  if (String(raw).includes('<=>')) {
    for (const chunk of String(raw).split(',')) {
      const [serial, pin] = chunk.split('<=>').map((s) => s && s.trim());
      if (pin) out.push({ serial: serial || null, pin });
    }
    return out;
  }

  // "Serial No:WRN123456790, pin: 098765432112"
  const serial = /serial\s*(?:no)?\s*[:=]\s*([A-Za-z0-9-]+)/i.exec(String(raw));
  const pin = /\bpin\s*[:=]\s*([A-Za-z0-9-]+)/i.exec(String(raw));
  if (pin) out.push({ serial: serial ? serial[1] : null, pin: pin[1] });
  return out;
}

module.exports = {
  PRODUCTS,
  isConfigured,
  catalogue,
  priceOf,
  newRef,
  verifyJambProfile,
  buyPin,
  parsePins,
};
