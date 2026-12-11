'use strict';

/**
 * Exam PIN vendor registry.
 *
 * Every vendor sits behind the SAME tiny interface, so the rest of the app
 * never knows (or cares) which one is live:
 *
 *   isConfigured()                        → can we talk to it?
 *   catalogue()                           → products + what we charge
 *   verifyJambProfile(code, productId)    → { name, profileCode }
 *   buyPin(productId, { ref, profileCode, email, phone })
 *                                         → { pins:[{serial,pin}], raw, ref }
 *
 * Switching vendor = setting PIN_VENDOR + that vendor's key. Nothing else in
 * the codebase changes. That is the "always have an alternative" part: if
 * VTUAfrica goes down mid-registration-season, we set PIN_VENDOR=babspay and
 * redeploy — no rewrite.
 *
 * Rules every adapter must honour:
 *   - `ref` is idempotent. Same ref must never vend two PINs.
 *   - Money is only spent AFTER the customer's payment is verified upstream.
 *   - JAMB needs a verified profile code; WAEC/NECO/NABTEB do not.
 */

const config = require('../config');

/** Adapter: VTUAfrica (WAEC, NECO, NABTEB, NBAIS, JAMB). */
const vtuafrica = require('./examPins');

/**
 * Adapter stub: BabsPay (WAEC, NECO, NABTEB — no JAMB).
 * Left as a clearly marked shell so the shape is obvious the day it is needed.
 */
const babspay = {
  id: 'babspay',
  isConfigured: () => Boolean(config.babspayApiKey),
  catalogue: () => [],
  verifyJambProfile: async () => {
    throw new Error('babspay does not sell JAMB PINs');
  },
  buyPin: async () => {
    throw new Error('babspay adapter not implemented yet');
  },
};

const vtunaija = require('./vtunaija');

const registry = {
  vtuafrica: Object.assign(vtuafrica, { id: 'vtuafrica' }),
  vtunaija,
  babspay,
};

/** Which vendor is live. Defaults to VTUAfrica. */
function current() {
  const name = (config.pinVendor || 'vtuafrica').toLowerCase();
  const adapter = registry[name];
  if (!adapter) throw new Error(`unknown PIN_VENDOR "${name}"`);
  return adapter;
}

module.exports = {
  current,
  registry,
  isConfigured: () => current().isConfigured(),
  catalogue: () => current().catalogue(),
};
