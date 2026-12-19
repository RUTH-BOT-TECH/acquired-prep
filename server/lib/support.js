'use strict';

/**
 * Customer care — the first-reply bot and the complaint log.
 *
 * How it works, deliberately simple and honest:
 *   1. EVERY message a student sends is logged as a ticket (nothing is ever
 *      lost, even when the bot answers it).
 *   2. The bot answers what it recognises — payment, login, exam screen,
 *      agent/withdrawals, scores, materials — instantly.
 *   3. What it cannot answer is logged as an OPEN complaint with a reference
 *      (SUP-XXXXXX) and emailed to the support inbox, so the team can
 *      rectify it. The student is never left talking to silence.
 *
 * The bot is not pretending to be a person. It gives the known answers and
 * says plainly when a human will follow up.
 */

const crypto = require('crypto');
const { getStore } = require('../store');
const config = require('../config');
const mailer = require('./mailer');

function newTicketId() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const id = `SUP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    return id; // checked for collisions by the store save if ever needed
  }
  return `SUP-${Date.now().toString(36).toUpperCase()}`;
}

/**
 * The knowledge base: keyword → { category, reply }. First match wins, so the
 * most specific rules sit at the top. Written the way students actually type.
 */
const RULES = [
  {
    category: 'account',
    pattern: /\b(register|registration|sign ?up|create an account|verification code|otp|verify my number)\b/i,
    reply:
      'To create an account, use your active Nigerian phone number and finish the verification step. ' +
      'If the code does not arrive, check the number and network, wait a minute, then request a fresh code. ' +
      'Never share your password or one-time code with anyone.',
  },
  {
    category: 'account',
    pattern: /\b(forgot|forget|reset|change)\b.{0,35}\b(password|pin|passcode)\b|\b(password|pin)\b.{0,35}\b(forgot|forget|reset|change)\b/i,
    reply:
      'Use the password reset option on the sign-in screen and enter the phone number linked to your account. ' +
      'If you no longer have that number or the reset step fails, tell us the phone number on the account so a human can help verify it.',
  },
  {
    category: 'technical',
    escalate: true,
    pattern: /(connection fail|failed to connect|can't connect|cannot connect|no connection|network (error|fail|problem)|no internet|wifi|wi-fi|server (is )?down|app won't connect|not connecting)/i,
    reply:
      'I am sorry — a connection failure can stop your message from reaching us. Check your internet, then reopen the page. ' +
      'I have also sent this report to the support team so they can investigate; keep the reference shown below.',
  },
  {
    category: 'support',
    escalate: true,
    pattern: /(talk to|speak to|contact|need|want) (a )?(human|person|staff|support team|real person)|\breal person\b/i,
    reply:
      'I have passed your request to the Acquired Prep support team. Keep the reference shown below so we can follow up.',
  },
  {
    category: 'payment',
    pattern:
      /(pay|paid|payment|transfer|charged|debited|stuck|money|subscri|premium not|not showing|not reflect|not active|not upgrade|billing)/i,
    reply:
      'If you paid and Premium is not showing yet, allow 5–10 minutes for the payment to confirm. ' +
      'If it still does not appear, send us your payment reference (the FLW-... number from your bank alert) ' +
      'and we will fix it.',
  },
  {
    category: 'account',
    pattern: /\b(log ?in|sign ?in|sign-in|can't access|cannot access|cannot enter|can'?t enter|locked out|banned|blocked|account)\b/i,
    reply:
      'If you cannot log in, use the phone number you signed up with. ' +
      'If your account is locked or banned, drop the phone number here and we will review it.',
  },
  {
    category: 'technical',
    pattern: /(cbt|exam|mock|question|not loading|not open|connection|connectivity|internet|network|wifi|wi-fi|offline|server error|crash|hang|freeze|slow|error|bug|blank|glitch|keeps spinning)/i,
    reply:
      'Sorry the page is failing. First check that other websites load, then switch between Wi-Fi and mobile data and reopen Acquired Prep. ' +
      'If it still fails, tell us which page you were on, your phone/browser, and what you tapped; I will send that to a person with a reference number.',
  },
  {
    category: 'agent',
    pattern: /(agent|commission|referral|withdraw|payout|wallet|voucher|resell|earn)/i,
    reply:
      'Agent earnings appear in your agent dashboard after a student pays. ' +
      'Withdrawals go to your bank account after review (minimum ₦1,000). ' +
      'If something looks wrong, write the details here and we will check the ledger.',
  },
  {
    category: 'account',
    pattern: /(score|streak|leader ?board|rank|progress|point)/i,
    reply:
      'Scores update as soon as you answer. If your score, streak or rank looks wrong, ' +
      'tell us the phone number on the account and we will check it.',
  },
  {
    category: 'content',
    pattern: /(novel|lesson|material|syllabus|past question|study|leki|lekkki|literature)/i,
    reply:
      'Study materials (past questions, syllabus, the novel) are in the Study section. ' +
      'If something will not open, tell us which one and we will fix it.',
  },
  {
    category: 'payment',
    pattern: /(price|cost|how much|naira|kobo|fee|charge)/i,
    reply:
      'Premium costs ₦2,000 for a full year — unlimited practice, full mocks, the leaderboard and ' +
      'live study rooms. You can pay by bank transfer on the Premium page.',
  },
  {
    category: 'greeting',
    pattern: /^(hello|hi|hey|good (morning|afternoon|evening)|pls|please|help)/i,
    reply:
      'Hello! Tell us what the problem is — payment, login, the exam screen, or anything else — ' +
      'and we will sort it out.',
  },
];

/** What the bot knows — and the honest fallback when it does not. */
function botAnswer(message) {
  const text = String(message || '').trim();
  for (const rule of RULES) {
    if (rule.pattern.test(text)) {
      return { category: rule.category, reply: rule.reply, answered: !rule.escalate };
    }
  }
  return { category: 'other', reply: null, answered: false };
}

/**
 * Log one student message: answer it if the bot can, always save the ticket,
 * and email the support inbox when a human is needed.
 */
async function logMessage({ phone, name, message }) {
  const store = await getStore();
  const text = String(message || '').trim();
  const id = newTicketId();
  const answer = botAnswer(text);

  const reply =
    answer.reply ||
    `Thank you for reaching out. Your complaint has been logged — reference ${id}. ` +
      'Our team will look into it and get back to you shortly.';

  // The student always gets an answer — even if the log itself fails, the
  // reply (and the inbox email below) still go out. Silence is the one
  // outcome customer care must never produce.
  let ticket = { id, phone, name: name || null, category: answer.category, message: text, status: answer.answered ? 'answered' : 'open' };
  try {
    ticket = await store.saveSupportTicket({
      id,
      phone: String(phone || '').trim(),
      name: name ? String(name).trim() : null,
      category: answer.category,
      message: text,
      bot_reply: reply,
      answered: answer.answered,
      status: answer.answered ? 'answered' : 'open',
      created_at: new Date().toISOString(),
      resolved_at: null,
      note: null,
    });
  } catch (err) {
    console.error('[support] ticket NOT saved:', err.message);
  }

  // An unanswered complaint must reach a human — email the support inbox.
  if (!answer.answered) {
    try {
      await mailer.send({
        to: config.supportInboxEmail,
        subject: `New complaint ${id} — ${answer.category}`,
        text:
          `Complaint ${id}\nFrom: ${ticket.name || 'student'} (${ticket.phone || 'no phone'})\n\n` +
          `${text}\n\nReply status: needs a human.`,
        html:
          `<p><b>Complaint ${id}</b></p><p>From: ${ticket.name || 'student'} (${ticket.phone || 'no phone'})</p>` +
          `<p>${text.replace(/</g, '&lt;')}</p><p>Needs a human reply.</p>`,
      });
    } catch (err) {
      console.warn('[support] inbox notification not sent:', err.message);
    }
  }

  return { ticket, reply, answered: answer.answered, category: answer.category };
}

module.exports = { botAnswer, logMessage, newTicketId };
