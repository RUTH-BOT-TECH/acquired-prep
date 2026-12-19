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
  if (subject.name === 'Literature in English') {
    const proseTexts = [
      'So the Path Does Not Die',
      'Redemption Road',
      'To Kill a Mockingbird',
      'Path of Lucas: The Journey He Endured',
    ];
    for (const [bookIndex, title] of proseTexts.entries()) {
      for (let j = 0; j < 12; j++) {
        rows.push({
          id: `lit-fixture-${bookIndex}-${String(j + 1).padStart(3, '0')}`,
          subject: 'Literature in English',
          year: null,
          question: `Original fixture practice ${j + 1} for ${title}.`,
          options: { A: 'Option A', B: 'Option B', C: 'Option C', D: 'Option D' },
          answer: 'B',
          explanation: `Fixture item for the ${title} set-text endpoint.`,
          source: 'fixture',
          exam_type: 'Original practice',
          topic: 'Prose & Novel',
          novel: title,
        });
      }
    }
  }
  if (subject.name === 'English') {
    // Real Use of English carries set-text questions and five-option items;
    // fixtures must too, or the novel-mix and A–E paths have nothing to test.
    rows.push(
      {
        id: 'eng-novel-0001',
        subject: 'English',
        year: '2027',
        question: 'According to the author, what does the journey to Jos symbolise in Wounds to Wings?',
        options: { A: 'Greed', B: 'Growth and discovery', C: 'Revenge', D: 'Laziness' },
        answer: 'B',
        explanation: "Ikenna's excursion to Jos marks his growth in the text.",
        source: 'fixture',
        exam_type: 'JAMB UTME',
        novel: 'Wounds to Wings',
      },
      {
        id: 'eng-novel-0002',
        subject: 'English',
        year: '2027',
        question: 'Who is the author of Wounds to Wings, the JAMB 2027 reading text?',
        options: { A: 'Kabir Alabi Garba', B: 'Samuel Adekoya', C: 'Khadija Abubakar Jalli', D: 'Bolaji Abdullahi' },
        answer: 'B',
        explanation: 'Samuel Adekoya wrote the 2027 text.',
        source: 'fixture',
        exam_type: 'JAMB UTME',
        novel: 'Wounds to Wings',
      },
      {
        id: 'eng-vocab-0001',
        subject: 'English',
        year: '2020',
        question: 'Choose the option that best conveys the meaning of the underlined portion: He spoke with his ____.',
        options: { A: 'voice calmly', B: 'usual tone', C: 'with fright and agitation', D: 'normal manner', E: 'quietly and slowly' },
        answer: 'C',
        explanation: 'Five-option items are the English convention.',
        source: 'fixture',
        exam_type: 'JAMB UTME',
      }
    );
  }
  fs.writeFileSync(
    path.join(outDir, `${subject.file}_questions.json`),
    JSON.stringify(rows, null, 2)
  );
}
console.log(`✅ fixtures: ${SUBJECTS.length} subjects × ${perSubject} questions → ${outDir}`);
