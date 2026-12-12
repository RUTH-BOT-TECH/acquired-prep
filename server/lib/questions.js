'use strict';

/**
 * Question bank — loads all 25 subject JSON files once per process,
 * indexes them, and answers random / daily / unseen lookups.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('../config');
const { SUBJECTS, normaliseSubject: normalise, subjectMeta } = require('./subjects');

const FILE_BY_SUBJECT = Object.fromEntries(
  SUBJECTS.map((s) => [s.name, `${s.file}_questions.json`])
);

/** Only used when INCLUDE_RECENT_YEARS=false */
const RECENT_CUTOFF_YEAR = 2020;

const bank = {
  loaded: false,
  bySubject: {},
  byId: {},
  years: {},
  stats: { total: 0, bySubject: {}, skippedRecent: 0, missingFiles: [] },
};

function isQuestionUsable(q) {
  if (!q || typeof q.question !== 'string') return false;
  if (!q.options || !q.answer) return false;
  if (!q.options[q.answer]) return false;
  // English papers carry five options (A–E); every other subject carries four.
  // Rejecting 5-option items would silently drop the entire English bank, which
  // is the one subject every candidate sits.
  const n = Object.keys(q.options).length;
  if (n !== 4 && n !== 5) return false;
  if (q.question.length < 8 || q.question.length > 2000) return false;
  // English comprehension items referring to a passage we do not carry
  if (/the passage|according to the (passage|writer|author)|in the passage/i.test(q.question) && q.question.length < 220) {
    return false;
  }
  return true;
}

function load(force = false) {
  if (bank.loaded && !force) return bank;
  bank.bySubject = {};
  bank.byId = {};
  bank.years = {};
  bank.stats = { total: 0, bySubject: {}, skippedRecent: 0, missingFiles: [] };

  for (const subject of SUBJECTS) {
    const file = FILE_BY_SUBJECT[subject.name];
    const full = path.join(config.dataDir, file);
    const list = [];

    if (!fs.existsSync(full)) {
      bank.stats.missingFiles.push(file);
      bank.bySubject[subject.name] = [];
      bank.stats.bySubject[subject.name] = 0;
      continue;
    }

    try {
      const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
      for (const q of raw) {
        if (!isQuestionUsable(q)) continue;
        const year = q.year ? Number(q.year) : null;
        if (!config.includeRecentYears && year && year > RECENT_CUTOFF_YEAR) {
          bank.stats.skippedRecent++;
          continue;
        }
        const clean = {
          id: q.id,
          subject: subject.name,
          year: q.year || null,
          question: q.question,
          options: q.options,
          answer: q.answer,
          explanation: q.explanation || null,
          source: q.source || 'myschool.ng',
          // Diagrams. Without these three lines every image question silently
          // rendered as "The diagram above shows…" with no diagram: the field
          // was in the JSON, but the whitelist below rebuilt each record and
          // dropped anything it did not name.
          ...(q.image ? { image: q.image } : {}),
          ...(q.answer_image ? { answer_image: q.answer_image } : {}),
          ...(q.exam_type ? { exam_type: q.exam_type } : {}),
        };
        list.push(clean);
        bank.byId[clean.id] = clean;
      }
    } catch (err) {
      console.error(`[questions] failed to load ${file}: ${err.message}`);
    }

    bank.bySubject[subject.name] = list;
    bank.stats.bySubject[subject.name] = list.length;
    bank.stats.total += list.length;
    bank.years[subject.name] = [...new Set(list.map((q) => q.year).filter(Boolean))]
      .sort((a, b) => Number(b) - Number(a));
  }

  bank.loaded = true;
  return bank;
}

/** Subjects that actually have questions loaded. */
const getSubjects = () => {
  load();
  return SUBJECTS.filter((s) => (bank.bySubject[s.name] || []).length > 0).map((s) => s.name);
};

/** Every subject in the registry with its count (0 included). */
const getAllSubjects = () => {
  load();
  return SUBJECTS.map((s) => ({
    name: s.name,
    group: s.group,
    emoji: s.emoji,
    file: `${s.file}_questions.json`,
    questions: bank.stats.bySubject[s.name] || 0,
  }));
};

function getYears(subject) {
  load();
  return bank.years[subject] || [];
}

function randomQuestion(subject, { year = null } = {}) {
  load();
  const pool = bank.bySubject[subject];
  if (!pool || pool.length === 0) return null;
  let candidates = pool;
  if (year) candidates = pool.filter((q) => String(q.year) === String(year));
  if (candidates.length === 0) candidates = pool;
  return candidates[crypto.randomInt(candidates.length)];
}

function getById(id) {
  load();
  return bank.byId[id] || null;
}

function dailyQuestion(subject, dateStr) {
  load();
  const pool = bank.bySubject[subject];
  if (!pool || pool.length === 0) return null;
  const h = crypto.createHash('sha256').update(`${subject}:${dateStr}`).digest();
  return pool[h.readUInt32BE(0) % pool.length];
}

function randomUnseen(subject, seenIds = []) {
  load();
  const pool = bank.bySubject[subject];
  if (!pool || pool.length === 0) return null;
  const seen = new Set(seenIds);
  const fresh = pool.filter((q) => !seen.has(q.id));
  const candidates = fresh.length > 0 ? fresh : pool;
  return candidates[crypto.randomInt(candidates.length)];
}

/**
 * Pick the next question for a student, preferring ones they have not answered.
 * Returns { question, fresh, remaining } so the UI can say "new round" when the
 * student has genuinely worked through the whole bank.
 *
 *   fresh     — true when this question has never been answered by them
 *   remaining — how many questions in this pool they have not yet seen
 */
function pickForStudent(subject, seenIds = [], { year = null } = {}) {
  load();
  const pool = bank.bySubject[subject];
  if (!pool || pool.length === 0) return { question: null, fresh: false, remaining: 0 };

  let base = pool;
  if (year) {
    const ofYear = pool.filter((q) => String(q.year) === String(year));
    if (ofYear.length) base = ofYear;
  }

  const seen = new Set(seenIds);
  const fresh = base.filter((q) => !seen.has(q.id));
  if (fresh.length === 0) {
    // Whole pool has been answered: start a new round rather than stall.
    return {
      question: base[crypto.randomInt(base.length)],
      fresh: false,
      remaining: 0,
    };
  }
  return {
    question: fresh[crypto.randomInt(fresh.length)],
    fresh: true,
    remaining: fresh.length,
  };
}

function getStats() {
  load();
  return {
    total: bank.stats.total,
    subjectsWithQuestions: getSubjects().length,
    bySubject: { ...bank.stats.bySubject },
    years: Object.fromEntries(
      Object.entries(bank.years).map(([s, ys]) => [
        s,
        { newest: ys[0] || null, oldest: ys[ys.length - 1] || null, count: ys.length },
      ])
    ),
    missingFiles: bank.stats.missingFiles,
  };
}

module.exports = {
  load,
  normaliseSubject: normalise,
  subjectMeta,
  getSubjects,
  getAllSubjects,
  getYears,
  randomQuestion,
  randomUnseen,
  pickForStudent,
  dailyQuestion,
  getById,
  getStats,
  FILE_BY_SUBJECT,
};
