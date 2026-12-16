'use strict';

/**
 * Small helpers shared across routes.
 * Phone numbers are the primary key of the whole system, so they get
 * careful normalisation: every Nigerian WhatsApp number → 234XXXXXXXXXX.
 */

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/**
 * Accepts: +2348031234567, 2348031234567, 08031234567, 8031234567,
 *          234 803 123 4567, whatsapp:+2348031234567, 2348031234567@c.us
 * Returns: 2348031234567 (or throws)
 */
function normalisePhone(input) {
  if (!input) throw new ApiError(400, 'phone is required');
  let s = String(input).trim().replace(/^whatsapp:/i, '').replace(/@c\.us$/i, '');
  s = s.replace(/[^\d+]/g, '');
  s = s.replace(/^\+/, '');

  if (/^0\d{10}$/.test(s)) s = '234' + s.slice(1); // 0803... → 234803...
  else if (/^\d{10}$/.test(s)) s = '234' + s; // 803... → 234803...
  else if (/^234\d{10}$/.test(s)) { /* already good */ }
  else if (/^2340\d{10}$/.test(s)) s = '234' + s.slice(4); // 2340803... → 234803...
  else throw new ApiError(400, 'invalid phone number — use format 2348031234567');

  if (!/^234\d{10}$/.test(s)) {
    throw new ApiError(400, 'invalid phone number — use format 2348031234567');
  }
  return s;
}

/** Display form: 2348031234567 → +234 803 123 4567 */
function prettyPhone(phone) {
  if (!phone || phone.length !== 13) return phone;
  return `+234 ${phone.slice(3, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}`;
}

/** "@John" / "john" / "John Doe" → "John Doe" (trimmed, ≤60 chars). */
function cleanName(input) {
  if (!input) return null;
  let s = String(input).trim().replace(/^@/, '').replace(/\s+/g, ' ');
  if (s.length > 60) s = s.slice(0, 60);
  return s || null;
}

function cleanLetter(input) {
  if (!input) return null;
  // A–E: JAMB English papers offer five options, and an E thrown away here
  // would mark a correct answer wrong.
  const s = String(input).trim().toUpperCase().replace(/[^A-E]/g, '');
  return s.length === 1 ? s : null;
}

/** Subjects are stored as a list on the user record. */
function normaliseSubjects(list) {
  const { normaliseSubject } = require('./questions');
  if (!Array.isArray(list)) return [];
  const out = new Set();
  for (const s of list) {
    const canonical = normaliseSubject(s);
    if (canonical) out.add(canonical);
  }
  return [...out];
}

function shuffleOptions(question) {
  // Questions are already normalised to A–D by the scraper, so identity shuffle
  return question;
}

/** Public view of a question — NEVER leaks the answer/explanation. */
function questionPayload(q, extra = {}) {
  return {
    id: q.id,
    subject: q.subject,
    year: q.year,
    question: q.question,
    options: q.options,
    // diagram URLs are part of the question, not the answer — always include
    /* The reading passage travels with the question. It was never sent before,
     * so even the single item in the bank that HAS a passage (engl-070487)
     * arrived on screen without its text. */
    ...(q.passage ? { passage: q.passage } : {}),
    /* The topic travels with the question so a client can label what it is
     * showing ("Genetics & Evolution") without a second request. The filter
     * worked server-side while this was missing, which made the filter look
     * broken from outside: every question came back with no topic. */
    ...(q.topic ? { topic: q.topic } : {}),
    /* Which set text a question is about. Same whitelist trap as topic: not
     * named here, so every novel question reached the client stripped of the
     * one field that says it is a set-text question. */
    ...(q.novel ? { novel: q.novel } : {}),
    ...(q.image ? { image: q.image } : {}),
    ...(q.answer_image ? { answer_image: q.answer_image } : {}),
    ...(q.has_math ? { has_math: true } : {}),
    ...extra,
  };
}

/** Format for WhatsApp text rendering (used by the bot reference implementation). */
function formatQuestionText(q, { index = null, total = null } = {}) {
  const head = index && total ? `Question ${index}/${total}` : 'Question';
  const year = q.year ? ` (JAMB ${q.year})` : '';
  return (
    `*${head}${year}*\n\n${q.question}\n\n` +
    LETTERS.map((l) => `${l}. ${q.options[l]}`).join('\n') +
    `\n\nReply with A, B, C or D.`
  );
}

module.exports = {
  ApiError,
  normalisePhone,
  prettyPhone,
  cleanName,
  cleanLetter,
  normaliseSubjects,
  shuffleOptions,
  questionPayload,
  formatQuestionText,
  LETTERS,
};
