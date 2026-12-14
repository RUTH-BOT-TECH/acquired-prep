#!/usr/bin/env node
'use strict';
/**
 * Build data/novel_questions.js from data.
 *
 * Inputs
 *   data/novel-original-42.json      the hand-written questions, seeded once
 *                                    from the file as it was before expansion
 *   data/novel-chapter-source.json   the 84 chapter-sourced questions, with the
 *                                    correct option given as TEXT
 *
 * Why build instead of hand-writing the array
 *   The original 42 put the correct option second 20 times out of 42 and never
 *   fourth: a candidate who always answered B scored 48% on the set text
 *   without opening the book. The test suite requires the whole bank to be
 *   balanced within 3, so every question is rendered here with its key placed
 *   by position in the build, and the correct option is located by matching its
 *   TEXT. The key cannot drift from the option it names.
 *
 * Usage
 *   node scripts/build-novel-questions.cjs           # write the file
 *   node scripts/build-novel-questions.cjs --check   # fail if out of date
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ORIGINALS = path.join(ROOT, 'data', 'novel-original-42.json');
const CHAPTERS = path.join(ROOT, 'data', 'novel-chapter-source.json');
const TARGET = path.join(ROOT, 'data', 'novel_questions.js');

const NOVEL = {
  title: 'Wounds to Wings',
  subtitle: 'A Journey of Reclamation and Rise',
  author: 'Samuel Adekoya',
  year: '2027',
  examType: 'JAMB UTME',
  setFor: [2027],
};

const LETTERS = ['A', 'B', 'C', 'D'];

/** Escape for a single-quoted JS string, matching the file's house style. */
function js(str) {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\u2019")
    .replace(/[\u2018\u2019]/g, "\\u2019");
}

/**
 * Render one question block.
 * `options` is the full list; `answer` is the correct option's TEXT.
 * `slot` is where that text must land (0..3).
 */
function render(question, options, answer, explanation, slot) {
  const at = options.indexOf(answer);
  if (at === -1) throw new Error(`answer not among options: ${question.slice(0, 60)}`);
  if (new Set(options).size !== options.length) {
    throw new Error(`duplicate options: ${question.slice(0, 60)}`);
  }
  if (options.length !== 4) throw new Error(`need 4 options: ${question.slice(0, 60)}`);

  const placed = options.slice();
  placed.splice(slot, 0, placed.splice(at, 1)[0]);

  const opts = placed.map((o, i) => `      '${js(o)}'${i < 3 ? ',' : ''}`).join('\n');

  return (
    '  q(\n' +
    `    '${js(question)}',\n` +
    '    [\n' + opts + '\n    ],\n' +
    `    ${slot},\n` +
    `    '${js(explanation || '')}'\n` +
    '  ),'
  );
}

/** Read a question from either source file into a common shape. */
function fromJson(item, kind) {
  return {
    question: item.question,
    options: LETTERS.map((l) => item.options[l]),
    answer: item.options[item.answer],
    explanation: item.explanation || '',
    kind,
  };
}

function fromChapter(item) {
  return { question: item.q, options: item.o.slice(), answer: item.a, explanation: item.e, kind: 'chapter' };
}

const originals = JSON.parse(fs.readFileSync(ORIGINALS, 'utf8')).map((q) => fromJson(q, 'original'));
const chapters = JSON.parse(fs.readFileSync(CHAPTERS, 'utf8')).map(fromChapter);

const all = [...originals, ...chapters];

const blocks = all.map((item, i) => {
  if (process.env.DEBUG_SPREAD) console.log(i % 4, item.question.slice(0, 50));
  return render(item.question, item.options, item.answer, item.explanation, i % 4);
});

const header = `'use strict';

/**
 * JAMB Use of English — set (reading) text questions.
 *
 * The reading text changes every few years, and questions are tied to one
 * specific book. Keeping them in their own file means:
 *
 *   • swapping the novel is a one-file edit, not a hunt through 600 questions
 *   • a wrong text can never silently reach students in a mock exam
 *   • the year field on a question always matches the text it came from
 *
 * Current text: Wounds to Wings (A Journey of Reclamation and Rise) by
 * Samuel Adekoya — JAMB's prescribed reading text for the 2027 UTME.
 * It replaced The Lekki Headmaster by Kabir Alabi Garba (2025 and 2026).
 *
 * When JAMB names a new text, replace NOVEL below and rebuild.
 *
 * GENERATED FILE. Do not hand-edit the question blocks: they are rendered by
 * scripts/build-novel-questions.cjs from
 *   data/novel-original-42.json      (${originals.length} general questions)
 *   data/novel-chapter-source.json   (${chapters.length} chapter questions)
 * and the answer key for each is placed by the build so that the letters stay
 * even. Edit the source data, then re-run the script.
 */

const NOVEL = {
  title: 'Wounds to Wings',
  subtitle: 'A Journey of Reclamation and Rise',
  author: 'Samuel Adekoya',
  year: '2027',
  examType: 'JAMB UTME',
  // which UTME years the book is/was set for — used to label the question
  setFor: [2027],
};

/** Shorthand: build one question with a plain A–D option map. */
let seq = 0;
function q(question, options, answer, explanation) {
  seq += 1;
  const letters = ['A', 'B', 'C', 'D'];
  return {
    id: \`w2w-2027-\${String(seq).padStart(3, '0')}\`,
    subject: 'English',
    year: NOVEL.year,
    question,
    options: { A: options[0], B: options[1], C: options[2], D: options[3] },
    answer: letters[answer],
    explanation,
    source: 'jamb.gov.ng + published study resources',
    exam_type: 'JAMB UTME',
    novel: NOVEL.title,
  };
}

const QUESTIONS = [
${blocks.slice(0, originals.length).join('\n')}

  // ---------------------------------------------------------------------
  // Chapter-by-chapter questions (${chapters.length})
  //
  // These are written from the published chapter summaries of the novel, not
  // from memory: the text is new enough that recalling it produces confident,
  // wrong detail. Every explanation cites chapter, chapter title and page
  // range so a student can check the answer against the book itself.
  // ---------------------------------------------------------------------
${blocks.slice(originals.length).join('\n')}
];

module.exports = { NOVEL, QUESTIONS };
`;

if (process.argv.includes('--check')) {
  const current = fs.readFileSync(TARGET, 'utf8');
  if (current !== header) {
    console.error('  data/novel_questions.js is out of date — run scripts/build-novel-questions.cjs');
    process.exit(1);
  }
  console.log('  up to date');
  process.exit(0);
}

fs.writeFileSync(TARGET, header);

const spread = all.reduce((acc, item) => {
  const slot = LETTERS[all.indexOf(item) % 4];
  acc[slot] = (acc[slot] || 0) + 1;
  return acc;
}, {});

console.log(`  originals : ${originals.length}`);
console.log(`  chapters  : ${chapters.length}`);
console.log(`  total     : ${all.length}`);
console.log(`  ids       : w2w-2027-001 .. w2w-2027-${String(all.length).padStart(3, '0')}`);
console.log(`  key spread: ${JSON.stringify(spread)}`);
console.log(`  wrote ${path.relative(ROOT, TARGET)}`);
