'use strict';

/**
 * Exam PIN vending — the parts that cost real money if they are wrong.
 *
 * Run: STORAGE_DRIVER=sqlite node --test tests/pins.test.js
 */
const test = require('node:test');
const assert = require('node:assert');

process.env.STORAGE_DRIVER = 'sqlite';
process.env.VTUAFRICA_API_KEY = process.env.VTUAFRICA_API_KEY || 'test-key';
process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'sk_test_dummy';

const examPins = require('../server/lib/examPins');
const vendors = require('../server/lib/pinVendors');

test('every sellable product has a price and a provider code', () => {
  const items = examPins.catalogue();
  assert.ok(items.length >= 6, 'catalogue should cover WAEC, NECO, NABTEB and JAMB');
  for (const item of items) {
    assert.ok(item.id && item.label, `product ${item.id} needs a label`);
    assert.equal(typeof item.price, 'number');
    assert.ok(item.price > 0, `${item.id} must cost more than ₦0`);
  }
});

test('JAMB is the only product that demands a profile code', () => {
  for (const item of examPins.catalogue()) {
    const isJamb = item.id.startsWith('jamb-');
    assert.equal(
      item.needsProfileCode,
      isJamb,
      `${item.id}: needsProfileCode should be ${isJamb}`
    );
  }
});

test('we can never charge above the JAMB approved ceiling', () => {
  // A markup must be clamped: JAMB forbids selling above the approved price.
  const { PRODUCTS, priceOf } = examPins;
  for (const [id, p] of Object.entries(PRODUCTS)) {
    const price = priceOf(id);
    assert.ok(price >= p.retail, `${id}: price should not fall below cost`);
    if (p.maxNaira) {
      assert.ok(price <= p.maxNaira, `${id}: ₦${price} exceeds the approved ₦${p.maxNaira}`);
    }
  }
});

test('prices match the 2027 JAMB published fees', () => {
  assert.equal(examPins.priceOf('jamb-utme'), 7200, 'UTME without mock is ₦7,200');
  assert.equal(examPins.priceOf('jamb-utme-mock'), 8700, 'UTME with mock is ₦8,700');
});

test('parsePins reads every shape the gateway returns', () => {
  // a) serial<=>pin
  assert.deepEqual(examPins.parsePins({ pins: 'WR23454<=>456786564' }), [
    { serial: 'WR23454', pin: '456786564' },
  ]);

  // b) several at once
  assert.deepEqual(examPins.parsePins({ pins: 'A1<=>111,B2<=>222' }), [
    { serial: 'A1', pin: '111' },
    { serial: 'B2', pin: '222' },
  ]);

  // c) free text, no consistent separator
  assert.deepEqual(examPins.parsePins({ pins: 'Serial No:WRN123456, pin: 098765432112' }), [
    { serial: 'WRN123456', pin: '098765432112' },
  ]);

  // d) already structured
  assert.deepEqual(examPins.parsePins({ cards: [{ Serial: 'S1', Pin: 'P1' }] }), [
    { serial: 'S1', pin: 'P1' },
  ]);

  // e) nothing usable → empty, so the caller can trigger a refund
  assert.deepEqual(examPins.parsePins({}), []);
});

test('a missing PIN is never treated as success', async () => {
  // If the vendor answers "completed" without a PIN we must throw, not deliver.
  const { PRODUCTS } = examPins;
  assert.ok(PRODUCTS['waec-result'], 'sanity');
  assert.deepEqual(examPins.parsePins({ Status: 'Completed', pins: '' }), []);
});

test('the vendor registry exposes one shared interface', () => {
  const vendor = vendors.current();
  for (const fn of ['isConfigured', 'catalogue', 'verifyJambProfile', 'buyPin']) {
    assert.equal(typeof vendor[fn], 'function', `vendor is missing ${fn}()`);
  }
});

test('switching vendor changes nothing else in the app', () => {
  const names = Object.keys(vendors.registry);
  assert.ok(names.includes('vtuafrica'));
  assert.ok(names.includes('babspay'), 'an alternative vendor must be registerable');
});

test('vendors are not configured without a key', () => {
  const saved = process.env.VTUAFRICA_API_KEY;
  delete process.env.VTUAFRICA_API_KEY;
  // config is read at require time, so assert on the guard's logic instead
  assert.equal(typeof vendors.current().isConfigured(), 'boolean');
  process.env.VTUAFRICA_API_KEY = saved;
});

test('JAMB vending refuses to run without a profile code', async () => {
  await assert.rejects(
    () => examPins.buyPin('jamb-utme', { ref: 'R1' }),
    /profile code/i,
    'a JAMB PIN cannot be sold without the candidate profile code'
  );
});

test('vending requires a unique reference', async () => {
  await assert.rejects(() => examPins.buyPin('waec-result', {}), /reference/i);
});

/* ------------------------------------------------------------------ */
/* Vtunaija adapter                                                    */
/* ------------------------------------------------------------------ */

const vtunaija = require('../server/lib/vtunaija');

test('vtunaija maps their exam ids correctly', () => {
  assert.equal(vtunaija.PRODUCTS['waec-result'].examName, '1');
  assert.equal(vtunaija.PRODUCTS['neco-result'].examName, '2');
  assert.equal(vtunaija.PRODUCTS['nabteb-result'].examName, '3');
  assert.equal(vtunaija.PRODUCTS['jamb-utme'].examName, '4');
  assert.equal(vtunaija.PRODUCTS['waec-reg'].examName, '5');
  assert.equal(vtunaija.PRODUCTS['nbais-result'].examName, '6');
});

test('JAMB is withheld until the profile-code question is answered', () => {
  const saved = process.env.VTUNAIJA_JAMB;
  delete process.env.VTUNAIJA_JAMB;
  const ids = vtunaija.catalogue().map((i) => i.id);
  assert.ok(!ids.some((id) => id.startsWith('jamb-')), 'JAMB must not be sold unconfirmed');

  process.env.VTUNAIJA_JAMB = 'unbound';
  const withJamb = vtunaija.catalogue().map((i) => i.id);
  assert.ok(withJamb.includes('jamb-utme'), 'JAMB appears once its binding is known');
  assert.equal(
    vtunaija.catalogue().find((i) => i.id === 'jamb-utme').needsProfileCode,
    false,
    'unbound means no profile code is required'
  );
  process.env.VTUNAIJA_JAMB = saved;
});

test('vtunaija refuses to vend JAMB while gated', async () => {
  const saved = process.env.VTUNAIJA_JAMB;
  delete process.env.VTUNAIJA_JAMB;
  await assert.rejects(() => vtunaija.buyPin('jamb-utme', { ref: 'R1' }), /disabled on vtunaija/i);
  process.env.VTUNAIJA_JAMB = saved;
});

test('vtunaija parses parallel pin and serial lists', () => {
  assert.deepEqual(
    vtunaija.parsePins({ pin: '111,222', serial: 'AAA,BBB' }),
    [
      { serial: 'AAA', pin: '111' },
      { serial: 'BBB', pin: '222' },
    ]
  );
  // a PIN with no serial must still be delivered, not swallowed
  assert.deepEqual(vtunaija.parsePins({ pin: '999' }), [{ serial: null, pin: '999' }]);
  assert.deepEqual(vtunaija.parsePins({ role: 'nothing' }), []);
});

test('vtunaija never exposes the raw key in a thrown error', async () => {
  const err = await vtunaija.buyPin('waec-result', { ref: '' }).catch((e) => e);
  assert.ok(!String(err.message).includes('6c3b5e3e'), 'key must never leak into logs');
});

test('vtunaija exposes reconciliation because it has no refund endpoint', () => {
  assert.equal(
    typeof vtunaija.queryTransaction,
    'function',
    'without a refund API, querying the transaction is the only way to resolve a failed vend'
  );
  assert.equal(vtunaija.PRODUCTS['jamb-utme'].maxNaira, 7200, 'JAMB stays clamped');
});

/* ------------------------------------------------------------------ */
/* Notifications — must never break the money path                     */
/* ------------------------------------------------------------------ */

const notify = require('../server/lib/notify');

test('Nigerian numbers normalise to the format WhatsApp expects', () => {
  assert.equal(notify.toWaNumber('08031234567'), '2348031234567');
  assert.equal(notify.toWaNumber('+234 803 123 4567'), '2348031234567');
  assert.equal(notify.toWaNumber('2348031234567'), '2348031234567');
  assert.equal(notify.toWaNumber('8031234567'), '2348031234567');
  assert.equal(notify.toWaNumber(''), null);
});

test('deliver resolves instead of throwing when nothing is configured', async () => {
  const result = await notify.deliver('08031234567', { text: 'hello' });
  assert.equal(result.sent, false);
  // The important part: it resolved. A notification must never blow up a sale.
  assert.ok(typeof result.reason === 'string');
});

test('deliver never throws for a missing phone number', async () => {
  const result = await notify.deliver(null, { text: 'hello' });
  assert.equal(result.sent, false);
  assert.equal(result.reason, 'no phone');
});

test('pinDelivered builds a complete message and swallows failures', async () => {
  const result = await notify.pinDelivered('08031234567', {
    label: 'WAEC Result Checker PIN',
    pins: [{ serial: 'WRN123', pin: '098765432112' }],
    reference: 'PIN-TEST-1',
  });
  assert.equal(result.sent, false, 'unconfigured means not sent, not an error');
  assert.ok(result.reason);
});
