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

/**
 * Does this question only make sense next to a passage we do not have?
 *
 * The obvious rule — "mentions the passage" — misses the phrasing real
 * comprehension items use ("A suitable title for the passage above is…") and
 * over-reaches onto standalone questions ("Who is the author of Wounds to
 * Wings?"), which are perfectly answerable. So the test is: it points at a
 * *demonstrative* source — "the passage", "the above", "the preceding text" —
 * or it asks about what the writer/author said, which only exists in a text.
 * A bare "author of <title>" is left alone.
 */
function isPassageDependent(text) {
  const t = String(text || '');
  // Explicit reference to a passage / preceding text.
  if (/\bthe passage\b|\bpassage above\b|\bpreceding (text|passage)\b|\bthe (above|preceding)\b/i.test(t)) return true;
  /* "Fill the gap labelled 11" points at a numbered blank in a passage we do
   * not carry. This phrasing was slipping through the rule above because it
   * never says the word "passage" — 42 items were being served to candidates
   * who had nothing to read, and every one of them was scored. Note the
   * contrast with "choose the word that is nearest in meaning … and will fill
   * the gap in the sentence", which carries its own sentence and is fine: the
   * "labelled N" is what marks a reference to an absent text. */
  if (/\bgap labelled\b/i.test(t)) return true;
  /* "In question numbered 1 above…" is the classic WAEC summary/cloze format:
   * a passage is printed once and five numbered questions follow it. The stem
   * never says "passage", so the rule above missed it — 133 rows were being
   * served to candidates with nothing to read, 123 of them WAEC. The tell is the
   * numbered reference back to earlier material ("numbered 3 above", "questions
   * 1 to 5 below"), which cannot be answered from the screen alone. `numbers?`
   * (not just `numbered`) matters: JAMB papers write "In question number 24
   * above", and that bare form slipped through every gate — one reached a
   * candidate as "Question 5 of 120" with no passage and no warning. */
  if (/\b(numbered|numbers?|questions?|items?)\s+\d+(\s*(to|-|–|and)\s*\d+)?\s+(above|below|before)\b/i.test(t)) return true;
  // "According to the writer/author…" — only answerable from the text itself.
  if (/\baccording to the (writer|author|passage)\b/i.test(t)) return true;
  // "The writer was puzzled because…" — the writer's feelings live in the text.
  if (/\bthe (writer|author)\b/i.test(t) && /\b(mean|meant|says|said|suggest|imply|attitude|tone|purpose|puzzled|surprised)\b/i.test(t)) {
    return true;
  }
  return false;
}

function isQuestionUsable(q) {
  if (!q || typeof q.question !== 'string') return false;
  if (!q.options || !q.answer) return false;
  if (!q.options[q.answer]) return false;
  // English papers carry five options (A–E); every other subject carries four.
  // Rejecting 5-option items would silently drop the entire English bank, which
  // is the one subject every candidate sits.
  const n = Object.keys(q.options).length;
  if (n !== 4 && n !== 5) return false;
  /* Upper bound is a guard against a malformed scrape — an HTML dump or a
   * whole page pasted into the stem — not against long questions. Yoruba and
   * Hausa comprehension items carry the passage INSIDE the question field and
   * end in a single question mark; at 2,000 characters the rule was silently
   * hiding 32 legitimate questions (one Yoruba passage runs 5,486 characters).
   * 20,000 accepts any real comprehension text and still rejects a broken row. */
  if (q.question.length < 8 || q.question.length > 20000) return false;
  // Comprehension items that point at a passage we do not carry. The source
  // scraper stored the questions but never the text they refer to, so serving
  // one of these gives a candidate a question with nothing to read. `q.passage`
  // is checked first: if a future import does carry the text, the item is good.
  /* Set-text questions are answerable by anyone who has read the novel:
   * "According to the writer…" there points at the book, not at a passage on
   * the screen. The comprehension gate below must not swallow the novel
   * paper — that is exactly how the set-text questions "never showed up". */
  if (q.novel) return true;
  if (!q.passage && isPassageDependent(q.question)) return false;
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
      let rows = raw;
      if (subject.name === 'English') {
        /* The 2027 set-text questions were harvested into their own file and
         * never joined to the bank, so all 42 questions about the novel sat
         * invisible no matter what the student practised. Merge them into the
         * English rows before the whitelist below — one clean path for both. */
        try {
          const novelRows = JSON.parse(
            fs.readFileSync(path.join(config.dataDir, 'novel-original-42.json'), 'utf8')
          );
          if (Array.isArray(novelRows)) rows = raw.concat(novelRows);
        } catch {
          /* the file is optional — English still loads without it */
        }
      }
      for (const q of rows) {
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
          // Same trap as the diagrams above: this whitelist rebuilds every
          // record, so a field it does not name simply vanishes. `passage` was
          // missing here, which meant the ONE comprehension item in the bank
          // that does carry its text was still served as an orphan.
          ...(q.passage ? { passage: q.passage } : {}),
          // Topics. Same whitelist trap a third time — a field not named here
          // simply vanishes, which is why "topic by topic" could not exist.
          ...(q.topic ? { topic: q.topic } : {}),
          ...(q.topic_confidence ? { topic_confidence: q.topic_confidence } : {}),
          ...(q.exam_type ? { exam_type: q.exam_type } : {}),
          /* Fourth time this whitelist has bitten. `novel` was on the row in
           * JSON but not named here, so every set-text question reached the
           * API without the one field that says which text it is about — a
           * novel filter could not exist no matter what the UI offered. */
          ...(q.novel ? { novel: q.novel } : {}),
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

/**
 * Topics available in a subject, with counts. A subject with no topic data
 * reports an empty list rather than inventing one.
 */
function getTopics(subject) {
  load();
  const pool = bank.bySubject[subject] || [];
  const counts = {};
  for (const q of pool) {
    const t = q.topic || 'General';
    counts[t] = (counts[t] || 0) + 1;
  }
  const list = Object.entries(counts)
    .map(([name, questions]) => ({ name, questions }))
    .sort((a, b) => b.questions - a.questions || a.name.localeCompare(b.name));
  return { subject, topics: list, total: pool.length };
}

function getYears(subject) {
  load();
  return bank.years[subject] || [];
}

/**
 * Narrow a pool by the optional filters, falling back rather than failing.
 *
 * Every filter is best-effort on purpose: a student revising one topic in one
 * year of one exam should not hit a dead end because that exact intersection is
 * thin. Each filter narrows only if it leaves something behind — except
 * `novel`, which is a *hard* filter. Asking for a named text and silently
 * getting Hamlet is worse than getting nothing, so `novel` always applies.
 */
function narrow(pool, { year = null, topic = null, exam = null, novel = null } = {}) {
  let out = pool;
  const failClosed = Boolean(novel);
  if (exam) {
    const hit = out.filter((q) => String(q.exam_type || '').toUpperCase() === String(exam).toUpperCase());
    if (hit.length || failClosed) out = hit;
  }
  if (topic) {
    const hit = out.filter((q) => (q.topic || 'General') === topic);
    if (hit.length || failClosed) out = hit;
  }
  if (novel) {
    out = out.filter((q) => String(q.novel || '').toLowerCase() === String(novel).toLowerCase());
  }
  if (year) {
    const hit = out.filter((q) => String(q.year) === String(year));
    if (hit.length || failClosed) out = hit;
  }
  return out;
}

function randomQuestion(subject, { year = null, topic = null, exam = null, novel = null } = {}) {
  load();
  const pool = bank.bySubject[subject];
  if (!pool || pool.length === 0) return null;
  const candidates = narrow(pool, { year, topic, exam, novel });
  if (!candidates.length) return null;
  return candidates[crypto.randomInt(candidates.length)];
}

function getById(id) {
  load();
  return bank.byId[id] || null;
}

/**
 * Every servable row, optionally for one subject.
 *
 * Discovery endpoints (/exams, /novels) need to answer "what is actually in the
 * bank" without guessing; walking bySubject keeps them honest, since byId and
 * bySubject are built from the same pass that applies the usable gate.
 */
function allServed(subject) {
  load();
  if (subject) {
    const name = bank.bySubject[subject] ? subject : normaliseSubject(subject);
    return bank.bySubject[name] ? bank.bySubject[name].slice() : [];
  }
  return Object.values(bank.bySubject).flat();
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
function pickForStudent(subject, seenIds = [], { year = null, topic = null, exam = null, novel = null } = {}) {
  load();
  const pool = bank.bySubject[subject];
  if (!pool || pool.length === 0) return { question: null, fresh: false, remaining: 0 };

  // Same narrowing rules as randomQuestion — see narrow().
  const base = narrow(pool, { year, topic, exam, novel });
  if (!base.length) return { question: null, fresh: false, remaining: 0 };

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

/**
 * The raw pool for one subject (already usability-filtered). Paper builders
 * that compose the mix themselves — the mock's novel/comprehension split, for
 * instance — draw from here instead of randomQuestion().
 */
function getPool(subject) {
  load();
  const name = normalise(subject);
  return name ? (bank.bySubject[name] || []).slice() : [];
}

module.exports = {
  load,
  isQuestionUsable,
  isPassageDependent,
  normaliseSubject: normalise,
  subjectMeta,
  getSubjects,
  getAllSubjects,
  getYears,
  getTopics,
  getPool,
  randomQuestion,
  randomUnseen,
  pickForStudent,
  dailyQuestion,
  getById,
  allServed,
  getStats,
  FILE_BY_SUBJECT,
};
