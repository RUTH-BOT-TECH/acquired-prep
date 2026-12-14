#!/usr/bin/env node
'use strict';

/**
 * Swap the set-text (novel) questions in data/english_questions.json for the
 * current JAMB reading text.
 *
 * Why: the reading text changes every few years, and questions tied to an
 * expired book actively mislead students — they answer questions on
 * The Lekki Headmaster when the exam asks about Wounds to Wings.
 *
 * This does NOT delete anything. Questions tied to an earlier text are moved
 * to data/archive/ so they can be reviewed, restored or reference-checked.
 *
 * Usage:
 *   node scripts/sync-novel.js            # dry run — reports what would change
 *   node scripts/sync-novel.js --write    # apply
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ENGLISH = path.join(ROOT, 'data', 'english_questions.json');
const ARCHIVE = path.join(ROOT, 'data', 'archive');

/* Text of earlier UTME cycles, keyed by a phrase that identifies a question
   as belonging to that book. Add a new entry each time JAMB changes text. */
const EXPIRED = [
  {
    title: 'The Lekki Headmaster',
    author: 'Kabir Alabi Garba',
    setFor: [2025, 2026],
    match: /lekki headmaster|stardom|\bbepo\b/i,
  },
  {
    title: 'The Life Changer',
    author: 'Khadija Abubakar Jalli',
    setFor: [2022, 2023, 2024],
    match: /life changer|khadija|jalli|salma|ubah/i,
  },
];

const { NOVEL, QUESTIONS } = require('../data/novel_questions');

const write = process.argv.includes('--write');

function readBank() {
  const raw = JSON.parse(fs.readFileSync(ENGLISH, 'utf8'));
  return Array.isArray(raw) ? { list: raw, wrap: null } : { list: raw.questions, wrap: raw };
}

function main() {
  const { list, wrap } = readBank();
  const before = list.length;

  // 1) split out questions belonging to expired texts
  //
  // An item already tagged with the CURRENT text is never expired, even if it
  // mentions an older book. Three of our Wounds to Wings questions discuss
  // The Lekki Headmaster and The Life Changer precisely because they ask what
  // the 2027 text replaced — matching on the haystack alone archived them.
  const expired = [];
  const kept = [];
  const currentTitle = NOVEL.title;
  for (const item of list) {
    if (item.novel === currentTitle) {
      kept.push(item);
      continue;
    }
    const hay = JSON.stringify(item);
    const hit = EXPIRED.find((e) => e.match.test(hay));
    if (hit) expired.push({ ...item, _expiredText: hit.title, _setFor: hit.setFor });
    else kept.push(item);
  }

  // 2) drop any existing copy of the current text, so re-running is safe
  const novelTitle = NOVEL.title;
  const withoutNovel = kept.filter((item) => {
    const hay = JSON.stringify(item);
    return !(item.novel === novelTitle || /wounds to wings/i.test(hay));
  });

  // 3) append the fresh set
  const result = [...withoutNovel, ...QUESTIONS];

  console.log('');
  console.log('  Set-text sync — ' + novelTitle + ' by ' + NOVEL.author + ' (' + NOVEL.year + ')');
  console.log('  ' + '-'.repeat(58));
  console.log('  questions before        ' + before);
  for (const e of EXPIRED) {
    const n = expired.filter((x) => x._expiredText === e.title).length;
    if (n) console.log('  archived: ' + String(n).padStart(3) + '  ' + e.title + ' (' + e.setFor.join(', ') + ')');
  }
  console.log('  added:    ' + String(QUESTIONS.length).padStart(3) + '  ' + novelTitle + ' (2027)');
  console.log('  questions after         ' + result.length);
  console.log('');

  if (!write) {
    console.log('  dry run — re-run with --write to apply');
    console.log('');
    return;
  }

  // archive before writing, never delete silently
  if (expired.length) {
    fs.mkdirSync(ARCHIVE, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 10);
    const out = path.join(ARCHIVE, `expired-novel-questions-${stamp}.json`);
    fs.writeFileSync(out, JSON.stringify(expired, null, 2) + '\n');
    console.log('  archived to ' + path.relative(ROOT, out));
  }

  const payload = wrap ? { ...wrap, questions: result } : result;
  fs.writeFileSync(ENGLISH, JSON.stringify(payload, null, 2) + '\n');
  console.log('  wrote ' + path.relative(ROOT, ENGLISH));
  console.log('');
}

main();
