#!/usr/bin/env node
'use strict';

/**
 * gate:content — the check that would have caught the gap-labelled leak.
 *
 * Run after ANY change to data/*_questions.json:
 *     node scripts/gate-content.js
 *
 * It asks one question of every row: **can a candidate sitting in the exam hall
 * actually answer this?** A row that cannot be answered is not a formatting
 * bug — it is scored against the candidate. That is what happened: 42 "fill the
 * gap labelled N" items were served with no passage, were impossible to answer,
 * and were counted as wrong while the screen told the student they would not be.
 *
 * Exit code 1 on any FAIL. Wire it into the build if you want it enforced.
 */

const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
const questions = require('../server/lib/questions');

let fail = 0;
const bad = [];      // reachable by a student, and unanswerable — the bug
const shelved = [];  // already filtered out of the served bank — dead weight

function problem(kind, row, detail) {
  /* The distinction that matters: a row the server already refuses to serve is
   * dead weight in the file, not a defect a candidate will ever meet. Only a
   * row that survives isQuestionUsable and still cannot be answered is a real
   * failure. Reporting 140 "failures" when 98 of them can never reach a screen
   * is the kind of over-claim that wastes the next person's afternoon. */
  const reachable = questions.isQuestionUsable(row);
  const rec = { kind, id: row.id, subject: row.subject || '(none)', detail };
  if (reachable) {
    bad.push(rec);
    fail++;
  } else {
    shelved.push(rec);
  }
}

const files = fs.readdirSync(DATA).filter((f) => f.endsWith('_questions.json'));
let total = 0;

for (const file of files.sort()) {
  const raw = JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.questions || raw;

  for (const row of rows) {
    total++;
    const q = String(row.question || '');
    const hasPassage = Boolean(String(row.passage || '').trim());
    const hasImage = Boolean(row.image);

    // 1. Points at a numbered blank in a text we do not carry. This is the
    //    exact shape of the bug — unanswerable, and previously served.
    if (!hasPassage && /\bgap labelled\b/i.test(q)) {
      problem('gap-labelled, no passage', row, q.slice(0, 70));
      continue;
    }

    // 2. Refers to "the passage" / "the above" with nothing to read.
    if (!hasPassage && questions.isPassageDependent(q)) {
      problem('passage-dependent, no passage', row, q.slice(0, 70));
      continue;
    }

    // 3. Says "read the passage below" but carries no text — the passage was
    //    meant to live in the stem and did not arrive.
    if (!hasPassage && /\bread the (passage|text)\b|\bthe passage below\b/i.test(q)) {
      // ...unless the stem is long enough to BE the passage (multi-sentence).
      const sentences = q.split(/[.!?]\s/).filter((s) => s.trim().length > 20).length;
      if (sentences < 2) {
        problem('promises a passage, does not contain one', row, q.slice(0, 70));
        continue;
      }
    }

    // 4. Needs a diagram that is not there.
    if (!hasImage && /\b(from|in) the (diagram|figure|graph) (above|below)\b|\bthe (diagram|figure|graph) (above|below)\b/i.test(q)) {
      problem('needs a diagram, none attached', row, q.slice(0, 70));
      continue;
    }

    // 4b. "Choose the word in italics …" with nothing in italics is not a
    //     formatting nicety — the candidate cannot tell WHICH word is meant, so
    //     the question is unanswerable. 55 rows were in this state.
    const ASKS_ITALIC = /\bin italics?\b|\bin italic\b|\bitalicis?ed\b/i.test(q);
    const ASKS_UNDER = /\bunderlined?\b/i.test(q);
    const HAS_UNDER = /__[^_\n]{1,400}__/.test(q);
    const HAS_STAR = /(?<!\*)\*[^*\n]{1,400}\*(?!\*)/.test(q);
    if ((ASKS_ITALIC || ASKS_UNDER) && !HAS_UNDER && !HAS_STAR && !hasPassage) {
      problem('asks for a marked word, marks nothing', row, q.split('\n').pop().slice(0, 70));
      continue;
    }

    // 5. The answer must exist among the options.
    const opts = row.options && typeof row.options === 'object' ? row.options : null;
    if (!opts || !row.answer) {
      problem('no options or no answer key', row, '');
      continue;
    }
    if (!opts[row.answer]) {
      problem('answer key points at a missing option', row, `key=${row.answer} options=${Object.keys(opts)}`);
      continue;
    }
    const n = Object.keys(opts).length;
    if (n !== 4 && n !== 5) {
      problem(`wrong option count (${n})`, row, '');
      continue;
    }

    /* 6. Duplicate options — but case-sensitively, and this matters.
     *
     * English carries "stress pattern" items where the capital letters ARE the
     * answer: CONvalescent / conVAlescent / convaleSCENT / convaLEscent are four
     * different responses to one question. Lower-casing them makes four
     * identical strings and reports a duplicate that does not exist. That false
     * alarm has already cost time once. Compare exactly, after trimming only. */
    const seen = new Map();
    for (const [k, v] of Object.entries(opts)) {
      const norm = String(v).trim();
      if (!norm) {
        problem('blank option', row, k);
        break;
      }
      if (seen.has(norm)) {
        problem('duplicate options', row, `${seen.get(norm)} and ${k} are both "${String(v).slice(0, 30)}"`);
        break;
      }
      seen.set(norm, k);
    }
  }
}

console.log(`\n  files   : ${files.length}`);
console.log(`  rows    : ${total}`);
console.log(`  served  : ${total - shelved.length}`);
console.log(`  FAIL    : ${fail}   (served to a candidate and unanswerable)`);
console.log(`  shelved : ${shelved.length}   (already filtered out, never shown)\n`);

if (bad.length) {
  const byKind = {};
  for (const b of bad) (byKind[b.kind] = byKind[b.kind] || []).push(b);
  for (const [kind, list] of Object.entries(byKind)) {
    console.log(`  ── ${kind}: ${list.length}`);
    for (const b of list.slice(0, 10)) {
      console.log(`     ${b.id.padEnd(16)} ${b.subject.padEnd(12)} ${b.detail}`);
    }
    if (list.length > 10) console.log(`     … and ${list.length - 10} more`);
    console.log('');
  }
  process.exit(1);
}

if (shelved.length) {
  const byKind = {};
  for (const b of shelved) (byKind[b.kind] = byKind[b.kind] || []).push(b);
  console.log('  ── shelved, not served (no action needed to protect students)');
  for (const [kind, list] of Object.entries(byKind)) {
    const subj = {};
    for (const x of list) subj[x.subject] = (subj[x.subject] || 0) + 1;
    console.log(`     ${String(list.length).padStart(4)}  ${kind}  ${JSON.stringify(subj)}`);
  }
  console.log('');
}

console.log('  ✓ every served row can be answered by a candidate who has only the screen.\n');
