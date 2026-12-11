'use strict';

/**
 * Student notifications — WhatsApp first, SMS as fallback, silence as last resort.
 *
 * THE THREE RULES THIS FILE EXISTS TO ENFORCE
 *
 * 1. A notification must NEVER break a purchase. Sending happens after the PIN
 *    is already stored; every failure is swallowed and logged. A student who
 *    paid must get their PIN even if Meta is down.
 *
 * 2. There is no way to know in advance whether a number is on WhatsApp. Meta
 *    does not expose a lookup. So we try, and if it fails we move on quietly —
 *    "not a WhatsApp number" is a normal outcome, not an error.
 *
 * 3. WhatsApp only allows free-form ("session") messages within 24 hours of the
 *    customer's last message. Everything else must be a pre-approved TEMPLATE.
 *    Business-initiated messages sent without one are simply rejected, so both
 *    paths are supported here.
 *
 * Config (all optional — the app works fine with none of them):
 *   WHATSAPP_TOKEN                Meta permanent access token
 *   WHATSAPP_PHONE_NUMBER_ID      the sender's phone number id
 *   WHATSAPP_PIN_TEMPLATE         approved utility template name for PIN delivery
 *   WHATSAPP_WELCOME_TEMPLATE     approved template name for the welcome message
 *   WHATSAPP_TEMPLATE_LANG        default "en" (use "en_US" if that is what you submitted)
 *   SMS_API_KEY / SMS_SENDER      optional SMS fallback (Termii-style gateway)
 */

const config = require('../config');
const { prettyPhone } = require('./utils');

const WA_BASE = 'https://graph.facebook.com/v21.0';

/** Meta wants digits only, with the country code and no plus. */
function toWaNumber(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('234')) return digits;
  if (digits.startsWith('0')) return `234${digits.slice(1)}`;
  return digits.length === 10 ? `234${digits}` : digits;
}

const isWhatsAppConfigured = () => Boolean(config.whatsappToken && config.whatsappPhoneNumberId);
const isSmsConfigured = () => Boolean(config.smsApiKey);

async function post(path, body) {
  const res = await fetch(`${WA_BASE}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.whatsappToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const err = new Error(json?.error?.message || `whatsapp: HTTP ${res.status}`);
    // Meta reports an unreachable number distinctly — that is not a failure
    // worth alerting on, it just means this student uses something else.
    err.recipientNotOnWhatsApp =
      json?.error?.code === 131026 || /not a valid whatsapp/i.test(err.message);
    throw err;
  }
  return json;
}

/** Free-form text. Only works inside the 24h customer-service window. */
async function sendWhatsAppText(phone, text) {
  const to = toWaNumber(phone);
  if (!to) throw new Error('whatsapp: unusable phone number');
  return post(`/${config.whatsappPhoneNumberId}/messages`, {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { preview_url: false, body: text },
  });
}

/**
 * Pre-approved template. `params` fill {{1}}, {{2}}, … in the template body
 * in the order given.
 */
async function sendWhatsAppTemplate(phone, templateName, params = []) {
  const to = toWaNumber(phone);
  if (!to) throw new Error('whatsapp: unusable phone number');
  return post(`/${config.whatsappPhoneNumberId}/messages`, {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: config.whatsappTemplateLang || 'en' },
      components: params.length
        ? [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: String(p) })) }]
        : [],
    },
  });
}

/** Optional SMS fallback. Termii-compatible shape; harmless if unset. */
async function sendSms(phone, text) {
  const to = toWaNumber(phone);
  if (!to) throw new Error('sms: unusable phone number');
  const res = await fetch('https://api.ng.termii.com/api/sms/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to,
      from: config.smsSender || 'AcquiredPrep',
      sms: text,
      type: 'plain',
      channel: 'generic',
      api_key: config.smsApiKey,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || `sms: HTTP ${res.status}`);
  return json;
}

/**
 * Deliver a message by whatever channel is available, in order.
 * Always resolves. Returns { sent, via, reason } — never throws.
 */
async function deliver(phone, { text, template, params }) {
  if (!phone) return { sent: false, via: null, reason: 'no phone' };

  if (isWhatsAppConfigured()) {
    try {
      if (template) await sendWhatsAppTemplate(phone, template, params);
      else await sendWhatsAppText(phone, text);
      return { sent: true, via: 'whatsapp' };
    } catch (err) {
      // Not being on WhatsApp is expected for some students, not an incident.
      if (!err.recipientNotOnWhatsApp) {
        console.warn('[notify] whatsapp failed:', err.message);
      }
    }
  }

  if (isSmsConfigured()) {
    try {
      await sendSms(phone, text);
      return { sent: true, via: 'sms' };
    } catch (err) {
      console.warn('[notify] sms failed:', err.message);
    }
  }

  return {
    sent: false,
    via: null,
    reason: isWhatsAppConfigured() || isSmsConfigured() ? 'channel declined' : 'not configured',
  };
}

/** "You're in" — sent once on registration. Never blocks the signup. */
async function welcome(phone, name) {
  const first = String(name || '').trim().split(/\s+/)[0] || 'there';
  return deliver(phone, {
    template: config.whatsappWelcomeTemplate || undefined,
    params: [first],
    text:
      `Hi ${first} — welcome to ACQUIRED PREP.\n\n` +
      `You're set up for JAMB 2027. Free practice, 20 questions a day.\n\n` +
      `Reply HELP any time.`,
  });
}

/** The PIN itself. This is the message a student actually cares about. */
async function pinDelivered(phone, { label, pins, reference }) {
  const lines = (pins || [])
    .map((p, i) =>
      `${(pins.length > 1 ? `${i + 1}. ` : '')}` +
      (p.serial ? `Serial ${p.serial}\n` : '') +
      `PIN ${p.pin}`
    )
    .join('\n\n');

  const text =
    `${label}\n\n${lines}\n\n` +
    `Reference ${reference}\n\n` +
    `Keep this message. Your PIN is also saved in your account under "Exam PINs".`;

  // A PIN is shorter than an SMS limit; send it whole either way.
  return deliver(phone, {
    template: config.whatsappPinTemplate || undefined,
    // {{1}} product, {{2}} serial/pin block, {{3}} reference
    params: [label, lines, String(reference)],
    text,
  });
}

module.exports = {
  isWhatsAppConfigured,
  isSmsConfigured,
  toWaNumber,
  deliver,
  welcome,
  pinDelivered,
  sendWhatsAppText,
  sendWhatsAppTemplate,
  sendSms,
  prettyPhone,
};
