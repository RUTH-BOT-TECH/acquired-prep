'use strict';

/**
 * Question import pipeline.
 *
 * This exists so the bank can keep growing without ever hand-editing the giant
 * JSON files. It takes questions in whatever form you have them, validates them
 * hard, and merges them into the subject files the app already reads.
 *
 * ── Accepted input ───────────────────────────────────────────────────────────
 *
 *  1. CSV  — the easiest format to fill in Excel / Google Sheets
 *
 *       subject,year,question,A,B,C,D,answer,explanation
 *       Biology,2024,"The organ that produces bile is",Kidney,Liver,Pancreas,Stomach,B,"Bile is made in the liver and stored in the gall bladder."
 *
 *     A template with every subject and a worked example is written by
 *     `node scripts/import-questions.js --template questions.csv`
 *
 *  2. JSON — an array of objects, either our internal shape or the loose shape
 *
 *       [{ "subject":"Biology", "year":"2024", "question":"…",
 *          "options":{"A":"…","B":"…","C":"…","D":"…"},
 *          "answer":"B", "explanation":"…" }]
 *
 *     `options` may also be `["…","…","…","…"]` (4 in a row = A–D), and `answer`
 *     may be "B", "b", "1", "2" or the answer text itself.
 *
 * ── What it refuses ──────────────────────────────────────────────────────────
 *
 *  • missing/duplicate options, or an answer letter that points at nothing
 *  • questions too short to be real, or over 2000 characters
 *  • exact duplicate question text (across the whole bank, not just this file)
 *  • unknown subjects
 *
 * Rejected rows are reported with the row number and the reason — nothing is
 * silently dropped.
 *
 * ── Usage ────────────────────────────────────────────────────────────────────
 *
 *   node scripts/import-questions.js questions.csv            # dry run
 *   node scripts/import-questions.js questions.csv --write    # merge into data/
 *   node scripts/import-questions.js questions.csv --write --rebuild
 *   node scripts/import-questions.js --template questions.csv # starter file
 *
 * `--rebuild` also regenerates the offline packs so phones get the new questions.
 * After a real import, redeploy (see DEPLOY-LIVE.md) for it to reach the site.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { SUBJECTS, normaliseSubject } = require('../server/lib/subjects');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data');

const FILE_BY_SUBJECT = Object.fromEntries(
  SUBJECTS.map((s) => [s.name, `${s.file}_questions.json`])
);

/* ------------------------------- parsing -------------------------------- */

/** RFC-4180-ish CSV: handles quoted fields, embedded commas, newlines, "" escapes */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  // Strip # comment lines BEFORE tokenising: a comment may contain commas
  // (the template's own notes do), which would otherwise split into columns.
  const src = text
    .replace(/^\uFEFF/, '') // BOM from Excel
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
      continue;
    }
    if (c === '"') { inQuotes = true; continue; }
    if (c === ',') { row.push(field); field = ''; continue; }
    if (c === '\r') continue;
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }

  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  return rows
    .slice(1)
    .filter((r) => r.some((v) => String(v).trim() !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/** Pull a letter out of whatever the author typed: B, b, 2, "B", "Option B", or the text */
function resolveAnswer(raw, options) {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim();
  if (!s) return null;

  const letter = s.match(/^(?:option\s*)?([a-d])\b/i);
  if (letter) return letter[1].toUpperCase();

  const number = s.match(/^([1-4])$/);
  if (number) return ['A', 'B', 'C', 'D'][Number(number[1]) - 1];

  // the author pasted the answer text instead of the letter
  const keys = ['A', 'B', 'C', 'D'];
  const hit = keys.find((k) => options[k] && options[k].trim().toLowerCase() === s.toLowerCase());
  return hit || null;
}

/** Accept every reasonable shape an options field could arrive in. */
function normaliseOptions(row) {
  if (Array.isArray(row.options)) {
    const arr = row.options.map((v) => String(v ?? '').trim());
    if (arr.length !== 4) return null;
    return { A: arr[0], B: arr[1], C: arr[2], D: arr[3] };
  }
  if (row.options && typeof row.options === 'object') {
    const out = {};
    for (const k of ['A', 'B', 'C', 'D']) {
      const v = row.options[k] ?? row.options[k.toLowerCase()];
      if (v === undefined) return null;
      out[k] = String(v).trim();
    }
    return out;
  }
  // CSV: separate columns a / b / c / d  (or option_a …)
  const pick = (k) => row[k] ?? row[`option_${k}`] ?? row[`option${k}`];
  if (pick('a') !== undefined) {
    return {
      A: String(pick('a') ?? '').trim(),
      B: String(pick('b') ?? '').trim(),
      C: String(pick('c') ?? '').trim(),
      D: String(pick('d') ?? '').trim(),
    };
  }
  return null;
}

/* ------------------------------ validation ------------------------------- */

function validate(raw, index) {
  const fail = (why) => ({ ok: false, index, why });

  const subjectName = normaliseSubject(raw.subject ?? raw.Subject ?? '');
  if (!subjectName) return fail(`unknown subject "${raw.subject ?? ''}"`);

  const text = String(raw.question ?? raw.Question ?? '').trim();
  if (text.length < 8) return fail('question text is too short');
  if (text.length > 2000) return fail('question text is over 2000 characters');

  const options = normaliseOptions(raw);
  if (!options) return fail('needs exactly 4 options (A–D)');
  const blanks = Object.entries(options).filter(([, v]) => !v.length);
  if (blanks.length) return fail(`empty option(s): ${blanks.map(([k]) => k).join(', ')}`);

  const answer = resolveAnswer(raw.answer ?? raw.Answer ?? raw.correct ?? '', options);
  if (!answer) return fail(`answer "${raw.answer ?? ''}" does not match A/B/C/D or any option text`);

  const norm = text.toLowerCase().replace(/\s+/g, ' ').trim();
  const fingerprint = crypto.createHash('sha256').update(`${subjectName}:${norm}`).digest('hex').slice(0, 16);

  return {
    ok: true,
    index,
    record: {
      id: `${String(SUBJECTS.find((s) => s.name === subjectName).file).slice(0, 4)}-imp${String(fingerprint).slice(0, 6)}`,
      subject: subjectName,
      year: raw.year ? String(raw.year).trim() : null,
      question: text,
      options,
      answer,
      explanation: String(raw.explanation ?? raw.Explanation ?? '').trim() || null,
      source: raw.source || 'imported',
      exam_type: raw.exam_type || 'JAMB UTME',
      _fingerprint: fingerprint,
      _norm: norm,
    },
  };
}

/* --------------------------------- main ---------------------------------- */

function loadBank() {
  const bank = {};       // subject -> array
  const seen = new Map(); // fingerprint -> subject
  const ids = new Set();

  for (const s of SUBJECTS) {
    const file = path.join(DATA, FILE_BY_SUBJECT[s.name]);
    let list = [];
    try { list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { list = []; }
    bank[s.name] = list;
    for (const q of list) {
      ids.add(q.id);
      const norm = String(q.question || '').toLowerCase().replace(/\s+/g, ' ').trim();
      seen.set(crypto.createHash('sha256').update(`${s.name}:${norm}`).digest('hex').slice(0, 16), s.name);
    }
  }
  return { bank, seen, ids };
}

function template() {
  const header = 'subject,year,question,A,B,C,D,answer,explanation';
  const subjectList = SUBJECTS.map((s) => s.name).join(' | ');
  const example =
    'Biology,2024,"The process that brings about the cooling effect on the body of mammals is",' +
    '"sweat excretion",digestion,"urine formation",respiration,A,' +
    '"Sweat evaporates from the skin and carries heat away. Dogs, which have few sweat glands, pant instead."';
  return [
    `# AceUTME question import template`,
    `# Fill one row per question. Do not change the header line.`,
    `# subject must be one of: ${subjectList}`,
    `# answer must be A, B, C or D (or 1-4). explanation is optional but strongly preferred.`,
    header,
    example,
  ].join('\n') + '\n';
}

function main() {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const rebuild = args.includes('--rebuild');
  const tplIdx = args.indexOf('--template');

  if (tplIdx !== -1) {
    const out = args[tplIdx + 1] || 'questions-template.csv';
    fs.writeFileSync(out, template(), 'utf8');
    console.log(`template written → ${out}`);
    console.log('Fill it in (Excel or Google Sheets), then:');
    console.log(`  node scripts/import-questions.js ${out} --write --rebuild`);
    return;
  }

  const input = args.find((a) => !a.startsWith('--'));
  if (!input) {
    console.error('usage: node scripts/import-questions.js <file.csv|file.json> [--write] [--rebuild]');
    console.error('       node scripts/import-questions.js --template questions.csv');
    process.exit(1);
  }
  if (!fs.existsSync(input)) {
    console.error(`no such file: ${input}`);
    process.exit(1);
  }

  const text = fs.readFileSync(input, 'utf8');
  let rawRows;
  if (/\.json$/i.test(input)) {
    const parsed = JSON.parse(text);
    rawRows = Array.isArray(parsed) ? parsed : parsed.questions || [];
  } else {
    rawRows = parseCSV(text);
  }

  if (!rawRows.length) {
    console.error('no rows found in that file');
    process.exit(1);
  }

  const { bank, seen, ids } = loadBank();

  const accepted = [];
  const rejected = [];
  const duplicates = [];

  rawRows.forEach((raw, i) => {
    const res = validate(raw, i + 2); // +2 = 1-indexed row + header line
    if (!res.ok) { rejected.push(res); return; }

    if (seen.has(res.record._fingerprint)) {
      duplicates.push({ index: i + 2, question: res.record.question, subject: res.record.subject });
      return;
    }
    seen.set(res.record._fingerprint, res.record.subject);

    // guarantee a unique id even across repeated imports of different files
    let id = res.record.id;
    let n = 1;
    while (ids.has(id)) id = `${res.record.id}${n++}`.slice(0, 24);
    ids.add(id);
    res.record.id = id;

    accepted.push(res.record);
  });

  console.log('');
  console.log(`read ${rawRows.length} row(s)`);
  console.log(`  ✓ accepted   ${accepted.length}`);
  console.log(`  ⟳ duplicates ${duplicates.length}  (already in the bank — skipped)`);
  console.log(`  ✗ rejected   ${rejected.length}`);

  if (rejected.length) {
    console.log('');
    console.log('rejected rows:');
    for (const r of rejected.slice(0, 30)) console.log(`  row ${r.index}: ${r.why}`);
    if (rejected.length > 30) console.log(`  … and ${rejected.length - 30} more`);
  }
  if (duplicates.length) {
    console.log('');
    console.log('duplicates (first 10):');
    for (const d of duplicates.slice(0, 10)) {
      console.log(`  row ${d.index} [${d.subject}] ${d.question.slice(0, 70)}…`);
    }
  }

  if (!accepted.length) {
    console.log('');
    console.log('nothing to import.');
    return;
  }

  const bySubject = {};
  for (const r of accepted) (bySubject[r.subject] = bySubject[r.subject] || []).push(r);

  console.log('');
  console.log('per subject:');
  for (const [s, list] of Object.entries(bySubject)) {
    console.log(`  ${s.padEnd(30)} +${String(list.length).padStart(4)}  →  ${bank[s].length + list.length}`);
  }

  if (!write) {
    console.log('');
    console.log('DRY RUN — nothing written. Add --write to merge into data/.');
    return;
  }

  for (const [s, list] of Object.entries(bySubject)) {
    const clean = list.map(({ _fingerprint, _norm, ...rest }) => rest);
    bank[s] = [...clean, ...bank[s]];
    const file = path.join(DATA, FILE_BY_SUBJECT[s]);
    fs.writeFileSync(file, JSON.stringify(bank[s], null, 2), 'utf8');
  }

  const total = Object.values(bank).reduce((n, l) => n + l.length, 0);
  console.log('');
  console.log(`written ✓  bank now holds ${total} questions`);

  if (rebuild) {
    console.log('');
    console.log('rebuilding offline packs…');
    try {
      const { execFileSync } = require('node:child_process');
      execFileSync(process.execPath, [path.join(__dirname, 'build-offline.js')], { stdio: 'inherit' });
    } catch (e) {
      console.log(`offline rebuild failed: ${e.message}`);
    }
  }

  console.log('');
  console.log('next: rebuild the bundle and redeploy — see DEPLOY-LIVE.md');
}

if (require.main === module) main();

module.exports = { parseCSV, validate, resolveAnswer, normaliseOptions };
