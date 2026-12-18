#!/usr/bin/env node
'use strict';

/**
 * attach-passages.js — put the reading passage back on the question rows.
 *
 * WHY THIS EXISTS
 *   Candidates were being served comprehension items ("According to the
 *   passage…", "Fill the gap labelled 11") with no text to read. The server
 *   gate already refuses to serve a passage-dependent row that has no
 *   `passage`, which protected them — but it also meant ~600 perfectly good
 *   English comprehension questions, and dozens of Igbo ones, sat hidden while
 *   the texts they refer to were sitting in data/_harvest/passages.json.
 *
 *   The harvest rows carry `passage_id` (the key into passages.json). The bank
 *   rows were built from those same harvest rows but the link was dropped, so
 *   this script re-joins them:
 *
 *     1. by id      — bank `ms-english-14844` is harvest `english-14844`
 *     2. by text    — exact question text, ONLY when every harvest row with
 *                     that text agrees on one passage (ambiguous texts such as
 *                     "A suitable title for this passage is" are skipped, not
 *                     guessed at)
 *
 *   It is deterministic and idempotent: re-running it rewrites the same
 *   passages, and it never touches a row it cannot match.
 *
 * Usage:
 *   node scripts/attach-passages.js            # write
 *   node scripts/attach-passages.js --dry-run  # report only
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const HARVEST = path.join(DATA, '_harvest');
const PASSAGES = path.join(HARVEST, 'passages.json');

const DRY = process.argv.includes('--dry-run');

/** Whitespace- and tag-insensitive key for matching a question across files. */
function normQuestion(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Tidy the passage text for display.
 *
 * The scraper's HTML left `&nbsp` (often with no semicolon at all — `&nbspThe
 * young are…`) in 69 passages. The renderer decodes proper entities, but it
 * cannot decode a missing semicolon, so it is fixed here. Everything else is
 * left exactly as harvested: the renderer handles entities, emphasis, line
 * breaks and maths.
 */
function cleanPassage(raw) {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/&nbsp;?/gi, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function main() {
  if (!fs.existsSync(PASSAGES)) {
    console.error('attach-passages: data/_harvest/passages.json is missing — nothing to attach');
    process.exit(1);
  }
  const passages = JSON.parse(fs.readFileSync(PASSAGES, 'utf8'));

  const harvestFiles = fs
    .readdirSync(HARVEST)
    .filter((f) => f.endsWith('_questions.json'))
    .sort();

  let totalAttached = 0;
  let totalRows = 0;

  for (const hf of harvestFiles) {
    const bankFile = path.join(DATA, hf);
    if (!fs.existsSync(bankFile)) continue;

    const hraw = JSON.parse(fs.readFileSync(path.join(HARVEST, hf), 'utf8'));
    const harvest = Array.isArray(hraw) ? hraw : hraw.questions || [];
    const bank = JSON.parse(fs.readFileSync(bankFile, 'utf8'));
    if (!Array.isArray(bank)) continue;

    const byHarvestId = new Map();
    const textToPids = new Map();
    for (const r of harvest) {
      if (r && r.id) byHarvestId.set(String(r.id), r);
      const pid = r && r.passage_id != null ? String(r.passage_id) : '';
      if (!pid || !passages[pid]) continue;
      const k = normQuestion(r.question);
      if (!k) continue;
      if (!textToPids.has(k)) textToPids.set(k, new Set());
      textToPids.get(k).add(pid);
    }
    if (!textToPids.size) continue;

    let attached = 0;
    let viaId = 0;
    let viaText = 0;
    const byPid = new Map();

    for (const row of bank) {
      if (!row || typeof row.id !== 'string') continue;
      let pid = '';
      let via = '';

      // 1. the row's own harvest record (bank id = "ms-" + harvest id)
      if (row.id.startsWith('ms-')) {
        const hr = byHarvestId.get(row.id.slice(3));
        if (hr && hr.passage_id != null && passages[String(hr.passage_id)]) {
          pid = String(hr.passage_id);
          via = 'id';
        }
      }
      // 2. exact text match, only when unambiguous
      if (!pid) {
        const set = textToPids.get(normQuestion(row.question));
        if (set && set.size === 1) {
          pid = [...set][0];
          via = 'text';
        }
      }

      if (!pid) continue;
      const text = cleanPassage(passages[pid]);
      if (!text) continue;

      if (row.passage !== text) {
        row.passage = text;
        attached += 1;
        if (via === 'id') viaId += 1;
        else viaText += 1;
        totalAttached += 1;
      }
      byPid.set(pid, (byPid.get(pid) || 0) + 1);
    }

    totalRows += bank.length;
    if (!attached && !DRY) {
      console.log(`${hf.padEnd(32)}  nothing new to attach`);
      continue;
    }
    if (!DRY && (viaId || viaText)) {
      fs.writeFileSync(bankFile, JSON.stringify(bank, null, 2));
    }
    console.log(
      `${hf.padEnd(32)}  +${String(attached).padStart(3)} passages ` +
        `(by id ${viaId}, by text ${viaText}) across ${byPid.size} passage(s)` +
        (DRY ? '  [dry run]' : '')
    );
  }

  console.log(`\nattach-passages: ${totalAttached} row(s) gained a passage (of ${totalRows} scanned)` + (DRY ? ' — dry run, nothing written' : ''));
}

main();
