#!/usr/bin/env node
'use strict';
/**
 * Balance the answer keys of the pre-existing novel questions.
 *
 * The original 42 were written by hand with the correct option usually second
 * (20 of 42 on 'B', none on 'D'). A student who always answered B would score
 * 48% on the novel set without reading the book.
 *
 * This rewrites data/novel_questions.js once: it reads each legacy q(...) block,
 * finds the correct option BY TEXT using the module's own exported answer, and
 * re-places it on a rotating letter. The generated 84 are rewritten from
 * data/novel-chapter-source.json by build-novel-questions.cjs afterwards.
 *
 * Safe to run repeatedly: after the first pass the spread is already even and
 * the function is a no-op on blocks whose key is already in position.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TARGET = path.join(ROOT, 'data', 'novel_questions.js');
const LEGACY_SRC = process.argv[2];

if (!LEGACY_SRC) {
  console.error('usage: node scripts/rebalance-novel.cjs <pristine novel_questions.js>');
  process.exit(1);
}

const { NOVEL, QUESTIONS } = require(LEGACY_SRC);
const file = fs.readFileSync(TARGET, 'utf8');

// Take only the legacy portion: everything before our generated header.
const headerAt = file.indexOf('\n  // ---------------------------------------------------------------------\n  // Chapter-by-chapter questions');
const body = headerAt === -1 ? file : file.slice(0, headerAt);
const tail = headerAt === -1 ? '' : file.slice(headerAt);

// Walk the q( ... ) blocks in order; they line up 1:1 with QUESTIONS.
const blocks = [];
const re = /^  q\(\n[\s\S]*?\n  \),$/gm;
let m;
while ((m = re.exec(body)) !== null) blocks.push({ text: m[0], start: m.index, end: m.index + m[0].length });

if (blocks.length !== QUESTIONS.length) {
  console.error(`  block/question mismatch: ${blocks.length} blocks vs ${QUESTIONS.length} questions`);
  process.exit(1);
}

function esc(str) {
  return String(str).replace(/'/g, "\\u2019").replace(/(?<!\\)\u2019/g, "\\u2019");
}

let out = body;
let changed = 0;

for (let i = blocks.length - 1; i >= 0; i--) {
  const b = blocks[i];
  const qq = QUESTIONS[i];
  const target = i % 4;
  if (qq.answer === ['A', 'B', 'C', 'D'][target]) continue;

  const optStart = b.text.indexOf('\n    [\n');
  const optEnd = b.text.indexOf('\n    ],\n', optStart) + '\n    ],\n'.length;
  const inner = b.text.slice(optStart + '\n    [\n'.length, b.text.indexOf('\n    ],\n', optStart));
  const items = inner.split('\n').filter((ln) => ln.trim().startsWith("'"));
  if (items.length !== 4) { console.error('  cannot parse options for', qq.id); continue; }

  const clean = items.map((ln) => ln.replace(/,$/, ''));
  const correctIdx = ['A', 'B', 'C', 'D'].indexOf(qq.answer);
  const correct = clean[correctIdx];
  const rest = clean.filter((_, k) => k !== correctIdx);

  const next = rest.slice();
  next.splice(target, 0, correct);

  const rendered = next
    .map((ln, k) => `${ln.replace(/^      /, '      ')}${k < 3 ? ',' : ''}`)
    .join('\n');

  const newOptBlock = `\n    [\n${rendered}\n    ],\n    ${target},\n`;
  const newText =
    b.text.slice(0, optStart) + newOptBlock + b.text.slice(optEnd);

  out = out.slice(0, b.start) + newText + out.slice(b.end);
  changed += 1;
}

fs.writeFileSync(TARGET, out + tail);
console.log(`  re-placed the key on ${changed} of ${blocks.length} legacy questions`);
