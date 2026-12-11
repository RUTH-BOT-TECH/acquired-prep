#!/usr/bin/env node
/**
 * Generates small, realistic question files for every subject so the API can be
 * tested without the full scrape. Used by the test suite (temp DATA_DIR) and
 * handy for local development:
 *
 *   node tests/makeFixtures.js /tmp/fixtures 5
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { SUBJECTS } = require('../server/lib/subjects');

const outDir = process.argv[2] || path.join(__dirname, '..', 'data');
const perSubject = Number(process.argv[3] || 6);

const SAMPLES = {
  English: ['Choose the option nearest in meaning to the underlined word.', 'Choose the option that best completes the sentence.'],
  Mathematics: ['Simplify the expression below.', 'Solve for the value of x.'],
  Biology: ['Which organ produces bile in the body?', 'A plant that grows on another plant without harm is called what?'],
  Physics: ['The SI unit of electric current is', 'A body of mass 2 kg moves at 5 m/s. Its kinetic energy is'],
  Chemistry: ['Which of the following is an alkaline earth metal?', 'The pH of a neutral solution at 25°C is'],
};

const YEARS = ['2020', '2019', '2018', '2017', '2016', '2015'];

function makeQuestion(subject, i) {
  const prompts = SAMPLES[subject.name] || [
    `Practice question on ${subject.name.toLowerCase()} (set ${1 + (i % 3)}).`,
    `Which of the following statements about ${subject.name.toLowerCase()} is correct?`,
  ];
  const n = i + 1;
  return {
    id: `${subject.file.slice(0, 4)}-${String(i + 1).padStart(6, '0')}`,
    subject: subject.name,
    year: YEARS[i % YEARS.length],
    question: `${prompts[i % prompts.length]} (${n})`,
    options: {
      A: `Option A for question ${n}`,
      B: `Option B for question ${n} (correct)`,
      C: `Option C for question ${n}`,
      D: `Option D for question ${n}`,
    },
    answer: 'B',
    explanation: `The correct answer is B: it is the only statement that fits ${subject.name}. Simple, clear, and exam-true.`,
    source: 'fixture',
    exam_type: 'JAMB UTME',
  };
}

fs.mkdirSync(outDir, { recursive: true });
for (const subject of SUBJECTS) {
  const rows = Array.from({ length: perSubject }, (_, i) => makeQuestion(subject, i));
  fs.writeFileSync(
    path.join(outDir, `${subject.file}_questions.json`),
    JSON.stringify(rows, null, 2)
  );
}
console.log(`✅ fixtures: ${SUBJECTS.length} subjects × ${perSubject} questions → ${outDir}`);
