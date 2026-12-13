#!/usr/bin/env node
'use strict';

/**
 * verify-harvest.cjs — decide whether a repaired harvest file is fit to merge.
 *
 * Run this on the .repaired.jsonl BEFORE moving it into place. It answers one
 * question: if these rows went live tonight, would a candidate meet a question
 * they cannot answer?
 *
 *   node scripts/verify-harvest.cjs --file=harvest/english-language.repaired.jsonl
 *   node scripts/verify-harvest.cjs --file=... --compare=harvest/english-language.jsonl
 *
 * Exit code 1 if anything in the file is unanswerable.
 */

const fs = require('node:fs');
const path = require('node:path');

const args = process.argv.slice(2);
const argOf = (n, d) => {
  const hit = args.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.split('=').slice(1).join('=') : d;
};
const FILE = argOf('file', '');
const COMPARE = argOf('compare', '');

if (!FILE) {
  console.error('  usage: node scripts/verify-harvest.cjs --file=<path.jsonl> [--compare=<old.jsonl>]');
  process.exit(2);
}

const rowsOf = (p) => {
  const out = [];
  const bad = [];
  for (const [i, line] of fs.readFileSync(p, 'utf8').split('\n').entries()) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      bad.push(i + 1);
    }
  }
  return { rows: out, unparsable: bad };
};

/** The single definition of "a candidate can answer this". */
function why(row) {
  const t = String(row.question || '');
  if (!t || t.length < 8) return 'empty or too short';

  const opts = row.options && typeof row.options === 'object' ? row.options : null;
  if (!opts) return 'no options';
  const n = Object.keys(opts).length;
  if (n !== 4 && n !== 5) return `${n} options`;

  if (!row.answer) return 'no answer key';
  if (!opts[row.answer]) return `key ${row.answer} is not an option`;
  if (!String(opts[row.answer]).trim()) return 'the correct option is blank';

  const seen = new Map();
  for (const [k, v] of Object.entries(opts)) {
    const norm = String(v).trim();
    if (!norm) return `option ${k} is blank`;
    if (seen.has(norm)) return `options ${seen.get(norm)} and ${k} are identical`;
    seen.set(norm, k);
  }

  const asksMark = /\bin italics?\b|\bitalicis?ed\b|\bunderlined?\b/i.test(t);
  const isMarked = /__[^_]{1,80}__/.test(t) || /(?<!\*)\*[^*\n]{1,80}\*(?!\*)/.test(t);
  if (asksMark && !isMarked) return 'asks for a marked word, marks nothing';

  const hasPassage = Boolean(String(row.passage || '').trim());
  if (!hasPassage && /\bgap labelled\b/i.test(t)) return 'gap in a passage we do not have';
  if (!hasPassage && /\bthe passage\b|\bpassage above\b|\bpreceding (text|passage)\b/i.test(t)) {
    return 'refers to a passage we do not have';
  }
  if (
    /\b(from|in) the (diagram|figure|graph) (above|below)\b|\bthe (diagram|figure|graph) (above|below)\b/i.test(t) &&
    !row.image
  ) {
    return 'needs a diagram and has none';
  }
  return null;
}

const { rows, unparsable } = rowsOf(FILE);

console.log(`\n  file : ${FILE}`);
console.log(`  rows : ${rows.length}`);
if (unparsable.length) console.log(`  UNPARSABLE LINES: ${unparsable.length}`);

const tally = {};
const examples = {};
let bad = 0;
const ids = new Set();
let dupes = 0;

for (const r of rows) {
  const r2 = why(r);
  if (r2) {
    bad++;
    tally[r2] = (tally[r2] || 0) + 1;
    if (!examples[r2]) examples[r2] = `${r.id}: ${String(r.question || '').slice(0, 70)}`;
  }
  if (ids.has(r.id)) dupes++;
  ids.add(r.id);
}

console.log(`\n  unanswerable : ${bad}`);
console.log(`  duplicate ids: ${dupes}`);
for (const [k, v] of Object.entries(tally).sort((a, b) => b[1] - a[1])) {
  console.log(`\n      ${String(v).padStart(5)}  ${k}`);
  console.log(`             e.g. ${examples[k]}`);
}

/* Optional: how does this compare with the file it replaces? */
if (COMPARE && fs.existsSync(COMPARE)) {
  const old = rowsOf(COMPARE).rows;
  const oldBad = old.filter((r) => why(r)).length;
  const fixed = old.filter((r) => {
    const next = rows.find((x) => x.id === r.id);
    return why(r) && next && !why(next);
  }).length;
  const lost = old.filter((r) => !rows.some((x) => x.id === r.id)).length;

  console.log(`\n  ── against ${path.basename(COMPARE)} ──`);
  console.log(`  was unanswerable : ${oldBad}`);
  console.log(`  now fixed        : ${fixed}`);
  console.log(`  no longer present: ${lost}  (dropped or not returned)`);
  console.log(`  still unanswerable: ${bad}`);
}

console.log('');
if (bad > 0) {
  console.log('  ✗ NOT SAFE TO MERGE — fix or drop the rows above first.\n');
  process.exit(1);
}
console.log('  ✓ every row can be answered by a candidate who has only the screen.\n');
