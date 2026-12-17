'use strict';

/**
 * Transactional email — Resend, over plain fetch, no dependency.
 *
 * THE RULES THIS FILE EXISTS TO ENFORCE
 *
 * 1. Email must NEVER break a purchase. A student who paid gets their premium
 *    whether or not Resend answers. Every failure here is swallowed and logged;
 *    nothing throws back into the caller.
 *
 * 2. Unconfigured means silent. With no MAIL_API_KEY the app behaves exactly
 *    as it did before this file existed. That is deliberate: the site must not
 *    depend on an account nobody has created yet.
 *
 * 3. No retries, no queue, no background worker. Vercel kills the function when
 *    the response is sent, so a retry would be a promise nobody keeps. One
 *    attempt, logged honestly if it fails. A receipt that does not arrive is
 *    recoverable — it is also visible on the Premium page — while a slow
 *    response at the payment moment is what loses a customer.
 *
 * 4. Only transactional mail. Receipts and password resets are things the
 *    student asked for by acting. Nothing here is a broadcast, and nothing
 *    sends to someone who has not given us an address.
 *
 * Config (all optional):
 *   MAIL_API_KEY   Resend API key, re_...
 *   MAIL_FROM      e.g. "ACQUIRED PREP <hello@acquiredprep.com.ng>"
 */

const config = require('../config');

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

const isConfigured = () => Boolean(config.mailApiKey && config.mailFrom);

/** Strip anything that could break an HTML attribute or smuggle markup. */
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const naira = (kobo) =>
  `₦${(Number(kobo || 0) / 100).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Send one email. Returns { ok, skipped?, error? } and never throws.
 * Callers are allowed to ignore the result entirely.
 */
async function send({ to, subject, html, text, attachments }) {
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to))) {
    return { ok: false, skipped: 'no address' };
  }
  if (!isConfigured()) {
    console.log(`[mail] not configured — skipped "${subject}" to ${to}`);
    return { ok: false, skipped: 'not configured' };
  }

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.mailApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.mailFrom,
        to: [to],
        subject,
        html,
        text: text || undefined,
        attachments: attachments && attachments.length ? attachments : undefined,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      const msg = `HTTP ${res.status} ${body.slice(0, 200)}`;
      console.warn(`[mail] "${subject}" to ${to} failed: ${msg}`);
      return { ok: false, error: msg };
    }
    const json = await res.json().catch(() => ({}));
    return { ok: true, id: json.id || null };
  } catch (err) {
    // A timeout must not become a failed payment.
    console.warn(`[mail] "${subject}" to ${to} threw: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

/* ------------------------------------------------------------- templates */

/**
 * Receipt for a premium payment.
 *
 * Deliberately plain and honest: what was paid, what it bought, when it ends,
 * and the reference — because the first thing anyone does when something looks
 * wrong is search their inbox for the reference.
 *
 * No marketing line, no upsell, no "follow us". A receipt is a receipt.
 */
function premiumReceipt({ name, amountKobo, premiumUntil, reference, months }) {
  const who = name ? String(name).split(/\s+/)[0] : 'there';
  const until = premiumUntil ? String(premiumUntil) : null;
  const subject = `Your ACQUIRED PREP Premium is active — ${reference}`;

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f3f3f2;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f3f2;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #dfdede;border-radius:12px;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
        <tr><td style="background:#0b5cab;padding:22px 26px;">
          <span style="color:#ffffff;font-size:15px;font-weight:600;letter-spacing:0.08em;">ACQUIRED PREP</span>
        </td></tr>
        <tr><td style="padding:26px;">
          <p style="margin:0 0 6px;font-size:13px;color:#6b6b6b;letter-spacing:0.06em;text-transform:uppercase;">Payment received</p>
          <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:#131212;">Hi ${esc(who)}, your Premium is active.</h1>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#131212;">
            We have your payment and your account is unlocked. Nothing else is needed from you.
          </p>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dfdede;border-radius:9px;overflow:hidden;">
            <tr><td style="padding:12px 16px;font-size:14px;color:#6b6b6b;border-bottom:1px solid #dfdede;">Amount paid</td>
                <td align="right" style="padding:12px 16px;font-size:14px;color:#131212;font-weight:600;border-bottom:1px solid #dfdede;">${esc(naira(amountKobo))}</td></tr>
            <tr><td style="padding:12px 16px;font-size:14px;color:#6b6b6b;border-bottom:1px solid #dfdede;">Plan</td>
                <td align="right" style="padding:12px 16px;font-size:14px;color:#131212;border-bottom:1px solid #dfdede;">Premium${months ? ` · ${esc(months)} months` : ''}</td></tr>
            <tr><td style="padding:12px 16px;font-size:14px;color:#6b6b6b;border-bottom:1px solid #dfdede;">Valid until</td>
                <td align="right" style="padding:12px 16px;font-size:14px;color:#131212;font-weight:600;border-bottom:1px solid #dfdede;">${esc(until || 'see your account')}</td></tr>
            <tr><td style="padding:12px 16px;font-size:14px;color:#6b6b6b;">Reference</td>
                <td align="right" style="padding:12px 16px;font-size:12.5px;color:#131212;font-family:ui-monospace,Menlo,monospace;">${esc(reference)}</td></tr>
          </table>

          <p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#6b6b6b;">
            Keep this email. If anything looks wrong, reply with the reference above and we will sort it out.
          </p>
        </td></tr>
        <tr><td style="padding:16px 26px;background:#f3f3f2;border-top:1px solid #dfdede;font-size:12px;color:#6b6b6b;">
          ACQUIRED PREP · acquiredprep.com.ng · Payments processed by Flutterwave
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  const text = [
    `Hi ${who}, your ACQUIRED PREP Premium is active.`,
    '',
    `Amount paid: ${naira(amountKobo)}`,
    `Plan: Premium${months ? ` (${months} months)` : ''}`,
    `Valid until: ${until || 'see your account'}`,
    `Reference: ${reference}`,
    '',
    'Keep this email. If anything looks wrong, reply with the reference above.',
    'ACQUIRED PREP · acquiredprep.com.ng',
  ].join('\n');

  return { subject, html, text };
}

/**
 * Password reset.
 *
 * The link carries a single-use token and expires in an hour. We say how long
 * it lasts in the email, because a link that silently dies is the second most
 * annoying thing a reset email can do.
 */
function passwordReset({ name, link, minutes }) {
  const who = name ? String(name).split(/\s+/)[0] : 'there';
  const subject = 'Reset your ACQUIRED PREP password';

  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f3f3f2;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f3f2;padding:28px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #dfdede;border-radius:12px;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
        <tr><td style="background:#0b5cab;padding:22px 26px;">
          <span style="color:#ffffff;font-size:15px;font-weight:600;letter-spacing:0.08em;">ACQUIRED PREP</span>
        </td></tr>
        <tr><td style="padding:26px;">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#131212;">Hi ${esc(who)}, reset your password</h1>
          <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#131212;">
            Someone asked to reset the password on your account. If that was you, tap the button below.
          </p>
          <p style="margin:0 0 22px;">
            <a href="${esc(link)}" style="display:inline-block;background:#0b5cab;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:13px 22px;border-radius:8px;">Choose a new password</a>
          </p>
          <p style="margin:0 0 8px;font-size:13.5px;line-height:1.6;color:#6b6b6b;">
            This link works once and expires in ${esc(minutes)} minutes.
          </p>
          <p style="margin:0;font-size:13.5px;line-height:1.6;color:#6b6b6b;">
            If you did not ask for this, ignore this email — your password has not changed and nobody can use the link without it.
          </p>
        </td></tr>
        <tr><td style="padding:16px 26px;background:#f3f3f2;border-top:1px solid #dfdede;font-size:12px;color:#6b6b6b;">
          ACQUIRED PREP · acquiredprep.com.ng
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  const text = [
    `Hi ${who},`,
    '',
    'Someone asked to reset the password on your ACQUIRED PREP account.',
    'If that was you, open this link:',
    '',
    link,
    '',
    `This link works once and expires in ${minutes} minutes.`,
    'If you did not ask for this, ignore this email — your password has not changed.',
    '',
    'ACQUIRED PREP · acquiredprep.com.ng',
  ].join('\n');

  return { subject, html, text };
}

module.exports = {
  isConfigured,
  send,
  premiumReceipt,
  passwordReset,
  naira,
  esc,
};
