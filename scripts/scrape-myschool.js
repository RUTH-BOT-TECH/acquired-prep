#!/usr/bin/env node
/**
 * AceUTME — JAMB past-question scraper (myschool.ng classroom API)
 * ---------------------------------------------------------------
 * Polite by design:
 *   • adaptive pacing — slows down automatically when the server pushes back
 *   • 429 handling with `Retry-After` + exponential backoff (never crashes the run)
 *   • every response cached under .cache/ → the run is fully resumable
 *
 * Usage:
 *   node scripts/scrape-myschool.js                 # all 25 subjects
 *   node scripts/scrape-myschool.js biology physics # just these
 *   CONCURRENCY=6 node scripts/scrape-myschool.js   # gentler
 */
'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { SUBJECTS, BY_FILE, normaliseSubject } = require('../server/lib/subjects');
const content = require('./lib/content');

const ROOT = path.resolve(__dirname, '..');
// optional tuning file (see scripts/config.json); env vars still win
let SCRAPE_CFG = {};
try { SCRAPE_CFG = require('./config.json'); } catch { SCRAPE_CFG = {}; }
const CACHE = path.join(ROOT, '.cache');
const OUT = path.join(ROOT, 'data');

const BASE = 'https://myschool.ng/api/web/v1/classroom';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const CONCURRENCY = Number(process.env.CONCURRENCY || 4);
// Breadth beats depth: cap each subject so ALL 25 files get real content.
const MAX_PER_SUBJECT = Number(process.env.MAX_PER_SUBJECT || SCRAPE_CFG.maxPerSubject || 200);
const KEEP_IMAGE_QUESTIONS = process.env.KEEP_IMAGES !== '0';
const MIN_GAP_MS = Number(process.env.MIN_GAP_MS || 120); // global spacing between requests
const MAX_RETRIES = 8;

/* ------------------------------------------------------------------ */
/* pacing                                                              */
/* ------------------------------------------------------------------ */

let nextSlot = 0;
let penalty = 0; // extra ms added when the server complains
let backoffUntil = 0;
let rateLimitHits = 0;

async function pace() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now, backoffUntil - now);
  nextSlot = Math.max(nextSlot, now) + MIN_GAP_MS + penalty + Math.random() * 60;
  if (wait > 0) await sleep(wait);
}

function penalise(ms) {
  rateLimitHits++;
  penalty = Math.min(penalty + 150, 2500);
  backoffUntil = Math.max(backoffUntil, Date.now() + ms);
}

function relax() {
  if (penalty > 0) penalty = Math.max(0, penalty - 5);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ */
/* http                                                                */
/* ------------------------------------------------------------------ */

async function getJSON(url) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    await pace();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'en-NG,en;q=0.9',
          Referer: 'https://myschool.ng/classroom',
        },
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after') || 0) * 1000;
        const wait = retryAfter || Math.min(6000 * Math.pow(2, attempt), 90000);
        penalise(wait);
        lastErr = new Error('HTTP 429');
        await sleep(wait);
        continue;
      }
      if (res.status >= 500) {
        lastErr = new Error('HTTP ' + res.status);
        await sleep(1000 * Math.pow(2, Math.min(attempt, 5)));
        continue;
      }
      if (!res.ok) return null; // 404 etc. → skip this item
      relax();
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      await sleep(500 * Math.pow(2, Math.min(attempt, 4)));
    }
  }
  return { __error: lastErr ? lastErr.message : 'unknown' };
}

/* ------------------------------------------------------------------ */
/* concurrency pool                                                    */
/* ------------------------------------------------------------------ */

async function pool(items, worker, concurrency, onProgress) {
  let next = 0;
  let done = 0;
  const results = new Array(items.length);
  async function runner() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
      done++;
      if (onProgress && (done % 100 === 0 || done === items.length)) onProgress(done, items.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runner));
  return results;
}

/* ------------------------------------------------------------------ */
/* html → text                                                         */
/* ------------------------------------------------------------------ */

const stripHtml = content.htmlToText;
const hasImgTag = (html) => /<img/i.test(String(html || ''));

/**
 * Normalise to exactly A–D, keeping the correct option wherever it falls.
 * Diagram questions are kept — the image becomes a URL the website renders.
 */
function normaliseOptions(options) {
  if (!Array.isArray(options) || options.length < 2) return null;
  const sorted = [...options].sort((a, b) => String(a.tag || '').localeCompare(String(b.tag || '')));
  const clean = sorted
    .map((o) => ({ text: content.cleanOption(o.description), correct: o.is_correct === 1 || o.is_correct === '1' }))
    .filter((o) => o.text.length > 0 && o.text.length < 600);

  const correctIdx = clean.findIndex((o) => o.correct);
  if (correctIdx === -1) return null;
  if (clean.filter((o) => o.correct).length > 1) return null;

  let picked;
  if (clean.length <= 4) picked = clean;
  else picked = [...clean.filter((o) => !o.correct).slice(0, 3), clean[correctIdx]];
  if (picked.length !== 4) return null;

  const letters = ['A', 'B', 'C', 'D'];
  const opts = {};
  let answer = null;
  picked.forEach((o, i) => {
    opts[letters[i]] = o.text;
    if (o.correct) answer = letters[i];
  });
  return answer ? { options: opts, answer } : null;
}

/* ------------------------------------------------------------------ */
/* stages                                                              */
/* ------------------------------------------------------------------ */

async function fetchListPage(slug, page, year = null) {
  const dir = path.join(CACHE, 'list', slug + (year ? `-y${year}` : ''));
  await fsp.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${page}.json`);
  if (fs.existsSync(file)) {
    try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { /* refetch */ }
  }
  const yearParam = year ? `&exam_year=${year}` : '';
  const json = await getJSON(`${BASE}/${slug}?page=${page}&exam_type=jamb${yearParam}`);
  if (!json || json.__error) return { __error: json?.__error || 'no data' };
  const pq = json?.data?.practice_questions;
  if (!pq) return null;

  const slim = {
    total: pq.total,
    last_page: pq.last_page,
    data: (pq.data || []).map((q) => ({
      id: q.id,
      exam_year: q.collection?.exam_year ?? null,
      exam_type: q.collection?.exam_type ?? null,
    })),
  };
  await fsp.writeFile(file, JSON.stringify(slim));
  return slim;
}

async function collectIds(subject, year = null) {
  const first = await fetchListPage(subject.slug, 1, year);
  if (!first || first.__error) return { ids: new Map(), error: first?.__error || 'empty' };
  if (first === null) return { ids: new Map(), error: 'no-jamb-questions' };
  if (!first.last_page) return { ids: new Map(), error: 'no-jamb-questions' };

  const available = first.total;
  const needIds = Math.min(available, MAX_PER_SUBJECT);
  // 5 questions per page → only walk the pages we actually need
  const pagesNeeded = Math.max(1, Math.ceil(needIds / 5));
  const lastPage = Math.min(first.last_page, pagesNeeded);
  log(`${subject.name}: ${available} JAMB questions available → target ${needIds} (${lastPage} pages)`);

  const pages = Array.from({ length: Math.max(lastPage - 1, 0) }, (_, i) => i + 2);
  const rest = await pool(pages, (p) => fetchListPage(subject.slug, p, year).catch(() => null), CONCURRENCY,
    (d, t) => log(`  list ${subject.name}: ${d}/${t}`));

  const byId = new Map();
  const push = (rows) => {
    for (const r of rows || []) {
      if (!r || !r.id) continue;
      if (r.exam_type && r.exam_type !== 'jamb') continue;
      byId.set(r.id, r.exam_year);
    }
  };
  push(first.data);
  for (const p of rest) if (p && p.data) push(p.data);

  log(`${subject.name}: ${byId.size} unique ids`);
  return { ids: byId };
}

async function fetchDetail(id) {
  const dir = path.join(CACHE, 'detail');
  await fsp.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${id}.json`);
  if (fs.existsSync(file)) {
    try {
      const raw = JSON.parse(await fsp.readFile(file, 'utf8'));
      if (raw && raw.__cached) return raw.data;
    } catch { /* refetch */ }
  }
  const json = await getJSON(`${BASE}/questions/${id}`);
  const d = json?.data;
  if (!d || !d.question) {
    if (json?.__error) return undefined; // do not cache transient failures
    await fsp.writeFile(file, JSON.stringify({ __cached: 1, data: null }));
    return null;
  }
  const slim = {
    id: d.question.id,
    question: d.question.question,
    image: d.question.image,
    answer_image: d.question.answer_image,
    editor_images: d.question.editor_images,
    type: d.question.type,
    explanation: d.question.explanation,
    options: (d.question.options || []).map((o) => ({
      tag: o.tag, description: o.description, is_correct: o.is_correct,
    })),
    year: d.question.collection?.exam_year ?? null,
    exam_type: d.question.collection?.exam_type ?? null,
  };
  await fsp.writeFile(file, JSON.stringify({ __cached: 1, data: slim }));
  return slim;
}

function toRecord(subject, d) {
  if (!d) return null;
  if (d.type && d.type !== 'obj') return null;
  if (d.exam_type && d.exam_type !== 'jamb') return null;

  const qText = stripHtml(d.question);
  if (qText.length < 8) return null;

  // diagrams — resolve direct fields first, then any inline <img> in the HTML
  const inline = content.extractInlineImages(d.question);
  const imageUrl = content.resolveImage(d.image) || (inline[0] ? content.resolveImage(inline[0]) : null);
  const answerImageUrl = content.resolveImage(d.answer_image) || null;
  if ((imageUrl || answerImageUrl) && !KEEP_IMAGE_QUESTIONS) return null;

  const norm = normaliseOptions(d.options);
  if (!norm) return null;

  const explanation = stripHtml(d.explanation);
  const record = {
    id: `${subject.file.slice(0, 4)}-${String(d.id).padStart(6, '0')}`,
    subject: subject.name,
    year: d.year ? String(d.year) : null,
    question: qText,
    options: norm.options,
    answer: norm.answer,
    explanation: explanation || null,
    source: 'myschool.ng',
    exam_type: 'JAMB UTME',
  };
  if (imageUrl) record.image = imageUrl;
  if (answerImageUrl) record.answer_image = answerImageUrl;
  if (/\$\$/.test(qText) || /\$\$/.test(explanation)) record.has_math = true;
  if (!explanation) {
    record.needs_explanation = true;
    record.explanation =
      `The correct answer is *${norm.answer}. ${norm.options[norm.answer]}*. ` +
      'Read the question again and compare it with this answer — on exam day, ' +
      'the option that best matches what is asked is always the right one.';
  }
  return record;
}

const dedupeKey = (r) => `${r.subject}|${r.question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;

/* ------------------------------------------------------------------ */
/* per-subject run                                                     */
/* ------------------------------------------------------------------ */

/**
 * Pick `n` ids spread evenly across the subject's history instead of taking the
 * first n (which are all from the oldest sittings).
 */
function sampleSpread(ids, n) {
  if (ids.length <= n) return ids;
  const step = ids.length / n;
  const out = [];
  for (let i = 0; i < n; i++) out.push(ids[Math.floor(i * step)]);
  return [...new Set(out)];
}

const T0 = Date.now();
function log(msg) {
  const s = ((Date.now() - T0) / 1000).toFixed(0).padStart(5);
  console.log(`[${s}s] ${msg}`);
}

async function runSubject(subject, report, opts = {}) {
  const t = Date.now();
  const { year = null } = opts;
  const file = path.join(OUT, `${subject.file}_questions.json`);
  const tag = year ? `${subject.name} [${year}]` : subject.name;

  // how many do we already have?
  let existingRecords = [];
  if (fs.existsSync(file)) {
    try { existingRecords = JSON.parse(await fsp.readFile(file, 'utf8')); } catch { existingRecords = []; }
  }
  if (!year && existingRecords.length >= MAX_PER_SUBJECT) {
    log(`${subject.name}: already complete (${existingRecords.length}) — skipping`);
    report.subjects[subject.name] = { ...(report.subjects[subject.name] || {}), status: 'ok', kept: existingRecords.length, cached: true };
    return;
  }

  const { ids, error } = await collectIds(subject, year);
  if (error || ids.size === 0) {
    report.subjects[subject.name] = { status: error || 'empty', kept: 0 };
    log(`${subject.name}: SKIPPED (${error || 'empty'})`);
    return;
  }

  const allIds = [...ids.keys()];
  const idList = sampleSpread(allIds, MAX_PER_SUBJECT);
  log(`${subject.name}: fetching ${idList.length} question details`);
  const details = await pool(idList, (id) => fetchDetail(id).catch(() => null), CONCURRENCY,
    (d, t2) => log(`  detail ${subject.name}: ${d}/${t2}`));

  const seen = new Set();
  const fresh = [];
  let dropped = 0;

  for (const d of details) {
    const rec = toRecord(subject, d);
    if (!rec) { dropped++; continue; }
    const key = dedupeKey(rec);
    if (seen.has(key)) { dropped++; continue; }
    seen.add(key);
    fresh.push(rec);
  }

  // merge: new records first (they carry recent years), then what we already had
  const merged = [];
  const mergedKeys = new Set();
  for (const rec of [...fresh, ...existingRecords]) {
    const key = dedupeKey(rec);
    if (mergedKeys.has(key)) continue;
    mergedKeys.add(key);
    merged.push(rec);
  }

  merged.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
  const records = merged.slice(0, Math.max(MAX_PER_SUBJECT, year ? fresh.length : 0));

  await fsp.writeFile(file, JSON.stringify(records, null, 2));
  const noExplanation = records.filter((r) => r.needs_explanation).length;

  const prev = report.subjects[subject.name] || {};
  report.subjects[subject.name] = {
    status: 'ok',
    ids: idList.length,
    scraped: (prev.scraped || 0) + details.filter((d) => d !== undefined).length,
    kept: records.length,
    dropped: (prev.dropped || 0) + dropped,
    withoutExplanation: noExplanation,
    years: Object.fromEntries(
      Object.entries(
        records.reduce((a, r) => { a[r.year || 'unknown'] = (a[r.year || 'unknown'] || 0) + 1; return a; }, {})
      ).sort((a, b) => Number(b[0]) - Number(a[0]))
    ),
    seconds: Math.round((Date.now() - t) / 1000),
    file: `data/${subject.file}_questions.json`,
  };
  log(`${tag}: this pass kept ${fresh.length}; file now ${records.length} questions (no-expl ${noExplanation})`);
}

async function main() {
  await fsp.mkdir(OUT, { recursive: true });

  const args = process.argv.slice(2);
  let todo = SUBJECTS;
  if (args.length) {
    todo = args.map((a) => {
      const n = normaliseSubject(a) || Object.values(BY_FILE).find((s) => s.file === a)?.name;
      return SUBJECTS.find((s) => s.name === n) || null;
    }).filter(Boolean);
    if (!todo.length) { console.error('No matching subjects for:', args.join(', ')); process.exit(1); }
  }

  const reportFile = path.join(OUT, 'scrape-report.json');
  let report = { subjects: {} };
  if (fs.existsSync(reportFile)) {
    try { report = JSON.parse(await fsp.readFile(reportFile, 'utf8')); } catch { report = { subjects: {} }; }
  }
  report.subjects = report.subjects || {};
  report.startedAt = new Date().toISOString();

  log(`AceUTME scraper — ${todo.length} subject(s), concurrency ${CONCURRENCY}, cap ${MAX_PER_SUBJECT}/subject`);

  const YEARS = [2025, 2024, 2023, 2022, 2021, 2020];

  for (const subject of todo) {
    try {
      // Pass 1: recent sittings, newest first — the most valuable practice material
      for (const year of YEARS) {
        const existingFile = path.join(OUT, `${subject.file}_questions.json`);
        let have = 0;
        if (fs.existsSync(existingFile)) {
          try { have = JSON.parse(await fsp.readFile(existingFile, 'utf8')).length; } catch { have = 0; }
        }
        if (have >= MAX_PER_SUBJECT) break;
        await runSubject(subject, report, { year, remaining: MAX_PER_SUBJECT });
      }
      // Pass 2: top up from the whole history if still short
      await runSubject(subject, report);
    } catch (err) {
      log(`${subject.name}: FAILED — ${err.message}`);
      report.subjects[subject.name] = { status: 'error', error: err.message, kept: report.subjects[subject.name]?.kept || 0 };
    }
    // persist progress after every subject so nothing is ever lost
    await fsp.writeFile(reportFile, JSON.stringify(report, null, 2));
  }

  const totals = Object.values(report.subjects).reduce(
    (a, s) => ({ kept: a.kept + (s.kept || 0), withoutExplanation: a.withoutExplanation + (s.withoutExplanation || 0) }),
    { kept: 0, withoutExplanation: 0 }
  );
  report.totals = totals;
  report.rateLimitHits = rateLimitHits;
  report.finishedAt = new Date().toISOString();
  await fsp.writeFile(reportFile, JSON.stringify(report, null, 2));
  log(`DONE — ${totals.kept} questions (${totals.withoutExplanation} without explanation), 429 hits: ${rateLimitHits}`);
}

main().catch((err) => { console.error('FATAL', err); process.exit(1); });
