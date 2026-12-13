#!/usr/bin/env node
'use strict';

/**
 * repair-harvest.js — re-fetch and rebuild harvested rows that were damaged by
 * the old tag stripper, without re-harvesting the subject from scratch.
 *
 * THE DAMAGE
 *   cleanText() stripped every HTML tag before the emphasis was captured, so
 *   <ins>dark horse</ins> became bare text and the question "choose the word
 *   that is underlined" arrived with nothing underlined. 2,059 of the 7,335
 *   English rows already on disk are in that state. They are structurally
 *   valid — four options, one key — and impossible to answer.
 *
 * WHY REPAIR AND NOT RE-HARVEST
 *   Re-harvesting English is ~1,933 pages at 5 questions each. The broken rows
 *   are scattered through the file, so the only safe re-harvest is all of it.
 *   Repair walks the same pages but only REWRITES the rows that need it, and
 *   every rewrite is re-checked with the same gate the harvester now uses.
 *
 * HOW IT MATCHES
 *   The API gives each question a numeric `id`, and the harvested row keeps it
 *   as `ms-english-<id>`. A page returns 5 questions, so we sweep the pages
 *   once, keep a map of id -> fixed row, and then apply it to the JSONL.
 *   Nothing is written for a page that produced nothing.
 *
 * Usage:
 *   node scripts/repair-harvest.js --plan
 *   node scripts/repair-harvest.js --subject=english-language --hours=2
 *   node scripts/repair-harvest.js --subject=english-language --apply-only
 */

const fs = require('node:fs');
const path = require('node:path');

const API = 'https://myschool.ng/api/web/v1/classroom';
const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, 'harvest');

const args = process.argv.slice(2);
const PLAN = args.includes('--plan');
const APPLY_ONLY = args.includes('--apply-only');
const argOf = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=').slice(1).join('=') : fallback;
};
const SLUG = argOf('slug', 'english-language');
const HOURS = Number(argOf('hours', '2'));

const JSONL = path.join(WORK, `${SLUG}.jsonl`);
const REPAIRED = path.join(WORK, `${SLUG}.repaired.jsonl`);
const MAP = path.join(WORK, `${SLUG}.repair-map.json`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ the gate */

/** Text that needs a marking to be answerable, but has none. */
function needsMarking(text) {
  const asks = /\bin italics?\b|\bitalicis?ed\b|\bunderlined?\b/i.test(text);
  const marked = /__[^_]{1,80}__/.test(text) || /(?<!\*)\*[^*\n]{1,80}\*(?!\*)/.test(text);
  return asks && !marked;
}
function needsPassage(text) {
  return /\bgap labelled\b|\bthe passage\b|\bpassage above\b|\bpreceding (text|passage)\b/i.test(text);
}

/** Is this row fit to serve? Same rules as the harvester and the bank gate. */
function answerable(row) {
  const text = String(row.question || '');
  if (needsMarking(text)) return 'asks for a marked word, marks nothing';
  if (needsPassage(text)) return 'refers to a passage we do not have';
  if (
    /\b(from|in) the (diagram|figure|graph) (above|below)\b|\bthe (diagram|figure|graph) (above|below)\b/i.test(text) &&
    !row.image
  ) {
    return 'needs a diagram and has none';
  }
  return null;
}

/* --------------------------------------------------------- their HTML */

/**
 * The corrected converter. Mirrors cleanText in harvest.js: emphasis is
 * captured BEFORE tags are stripped, which is the whole point of the repair.
 */
function cleanText(html) {
  if (!html) return '';
  let t = String(html);
  t = t.replace(/<(?:ins|u)[^>]*>([\s\S]*?)<\/(?:ins|u)>/gi, '__$1__');
  t = t.replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*');
  t = t.replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '$1');
  t = t.replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, '^$1');
  t = t.replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, '_$1');
  t = t.replace(/<br\s*\/?>/gi, ' ');
  t = t.replace(/<[^>]+>/g, ' ');
  t = t
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&hellip;/gi, '…')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&[a-z]+;/gi, (m) => (m === '&amp;' || m === '&lt;' || m === '&gt;' ? m : ' '));
  return t.replace(/\s+/g, ' ').trim();
}

/* ------------------------------------------------------------- fetching */

let delayMs = 220;

async function fetchPage(page) {
  const url = `${API}/${SLUG}?page=${page}`;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { accept: 'application/json', 'user-agent': 'AcquiredPrep/1.0 (question repair)' },
      });
      if (res.status === 429) {
        delayMs = Math.min(6000, delayMs + 600);
        await sleep(4000 + attempt * 3000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      const data = body && body.data;
      const pq = data && data.practice_questions;
      const rows = (pq && pq.data) || [];
      return {
        questions: rows,
        lastPage: (pq && pq.last_page) || null,
        total: (pq && pq.total) || null,
      };
    } catch (err) {
      if (attempt === 4) {
        console.warn(`  ! page ${page} failed: ${err.message}`);
        return null;
      }
      await sleep(1200 * (attempt + 1));
    }
  }
  return null;
}

/* --------------------------------------------------------------- main */

function loadJsonl() {
  if (!fs.existsSync(JSONL)) {
    console.error(`  no ${JSONL}`);
    process.exit(1);
  }
  const rows = [];
  for (const line of fs.readFileSync(JSONL, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      rows.push(JSON.parse(line));
    } catch {
      /* partial last line */
    }
  }
  return rows;
}

async function main() {
  const rows = loadJsonl();
  const broken = rows.filter((r) => answerable(r) !== null);
  const brokenIds = new Set(broken.map((r) => r.id));

  console.log(`\n  ${SLUG}`);
  console.log(`  rows on disk      : ${rows.length}`);
  console.log(`  need repair       : ${broken.length}`);
  const reasons = {};
  for (const r of broken) reasons[answerable(r)] = (reasons[answerable(r)] || 0) + 1;
  for (const [k, v] of Object.entries(reasons)) console.log(`      ${String(v).padStart(5)}  ${k}`);

  if (PLAN) {
    console.log('\n  --plan: nothing fetched. Run without --plan to repair.\n');
    process.exit(0);
  }

  /* ---- rebuild the damaged rows from source -------------------------- */

  let fixes = {};
  if (fs.existsSync(MAP)) {
    try {
      fixes = JSON.parse(fs.readFileSync(MAP, 'utf8'));
      console.log(`\n  resuming — ${Object.keys(fixes).length} rows already rebuilt`);
    } catch {
      fixes = {};
    }
  }

  if (!APPLY_ONLY) {
    const statePath = path.join(WORK, `${SLUG}.repair-state.json`);
    let state = { page: 1 };
    try {
      state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    } catch {
      /* fresh */
    }

    const started = Date.now();
    const budgetMs = HOURS * 3600 * 1000;
    let page = state.page;
    let lastPage = state.lastPage || null;
    let rebuilt = 0;
    let scanned = 0;

    console.log(`  resuming sweep at page ${page}${lastPage ? ` of ${lastPage}` : ''}\n`);

    while (Date.now() - started < budgetMs) {
      const t = await fetchPage(page);
      if (!t) {
        page += 1;
        continue; // a lost page is not fatal; the next sweep can retry it
      }
      if (t.lastPage) lastPage = t.lastPage;

      for (const raw of t.questions) {
        scanned += 1;
        const rid = `ms-${SLUG === 'english-language' ? 'english' : SLUG}-${raw.id}`;
        /* Rebuild every row, not only the ones we already know are broken: a row
         * that looks fine may still be missing its topic, which this pass also
         * fills in. `fixes` then holds the authoritative version. */
        const text = cleanText(raw.question);
        const opts = Array.isArray(raw.options) ? raw.options : [];
        if (opts.length !== 4 && opts.length !== 5) continue;
        const letters = ['A', 'B', 'C', 'D', 'E'];
        const options = {};
        let answer = null;
        let bad = false;
        for (let i = 0; i < opts.length; i += 1) {
          const label = cleanText(opts[i] && (opts[i].description || opts[i].option || ''));
          if (!label) { bad = true; break; }
          options[letters[i]] = label;
          if (Number(opts[i].is_correct) === 1) {
            if (answer) { bad = true; break; }
            answer = letters[i];
          }
        }
        if (bad || !answer) continue;

        const coll = raw.collection || {};
        const topicRaw = raw.topic || coll.topic || null;
        const topicName =
          typeof topicRaw === 'string'
            ? topicRaw
            : topicRaw && typeof topicRaw === 'object'
            ? topicRaw.title || topicRaw.name || topicRaw.slug || null
            : null;

        fixes[rid] = {
          question: text,
          options,
          answer,
          year: coll.exam_year ? String(coll.exam_year) : '',
          exam_type:
            String(coll.exam_type || '').toLowerCase() === 'waec'
              ? 'WAEC'
              : String(coll.exam_type || '').toLowerCase() === 'neco'
              ? 'NECO'
              : 'JAMB UTME',
          ...(topicName ? { topic: topicName } : {}),
          image: raw.image || undefined,
        };
        rebuilt += 1;
      }

      page += 1;
      fs.writeFileSync(statePath, JSON.stringify({ page, lastPage, rebuilt }, null, 2));
      fs.writeFileSync(MAP, JSON.stringify(fixes));

      if (page % 25 === 0 || page === 1) {
        const pct = lastPage ? ((page / lastPage) * 100).toFixed(1) : '?';
        const mins = ((Date.now() - started) / 60000).toFixed(1);
        console.log(
          `  page ${page}${lastPage ? `/${lastPage}` : ''} (${pct}%) · scanned ${scanned} · rebuilt ${rebuilt} · ${mins}m`
        );
      }

      await sleep(delayMs);
      if (lastPage && page > lastPage) break;
    }
    console.log(`\n  sweep done: ${Object.keys(fixes).length} rows rebuilt into the map`);
  }

  /* ---- apply the map to the JSONL ------------------------------------ */

  const out = [];
  let replaced = 0;
  let dropped = 0;
  let untouched = 0;

  for (const row of rows) {
    const fix = fixes[row.id];
    if (!fix) {
      // No source row for this id — keep it only if it is already answerable.
      if (answerable(row)) { dropped += 1; continue; }
      out.push(row);
      untouched += 1;
      continue;
    }
    const merged = { ...row, ...fix };
    const why = answerable(merged);
    if (why) {
      // The source itself gives us something unanswerable — drop it rather than
      // serve a question nobody can answer.
      dropped += 1;
      continue;
    }
    if (JSON.stringify(merged.question) !== JSON.stringify(row.question)) replaced += 1;
    else untouched += 1;
    out.push(merged);
  }

  fs.writeFileSync(REPAIRED, out.map((r) => JSON.stringify(r)).join('\n') + '\n');

  console.log(`\n  ── result ──`);
  console.log(`  rows in  : ${rows.length}`);
  console.log(`  rewritten: ${replaced}`);
  console.log(`  unchanged: ${untouched}`);
  console.log(`  dropped  : ${dropped}  (still unanswerable after repair)`);
  console.log(`  rows out : ${out.length}`);
  console.log(`  written  → ${path.relative(ROOT, REPAIRED)}\n`);
  console.log(`  Next: swap it in, then re-run the gate:`);
  console.log(`    mv ${path.relative(ROOT, REPAIRED)} ${path.relative(ROOT, JSONL)}`);
  console.log(`    node scripts/gate-content.js\n`);

}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
