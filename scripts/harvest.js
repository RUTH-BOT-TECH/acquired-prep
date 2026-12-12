#!/usr/bin/env node
/**
 * ACQUIRED PREP — question harvester (myschool.ng classroom API)
 * ------------------------------------------------------------
 * Two things the first scraper got wrong, both fixed here.
 *
 * 1. THE PASSAGE WAS NEVER MISSING.
 *    43 "gap labelled N" questions arrived with nothing to read. Every such
 *    question carries `ref_id`, and the API returns `ref.description` — the
 *    passage that every sibling gap question in the group shares. We now
 *    store it once in data/_harvest/passages.json keyed by ref_id and point
 *    each question at it with `passage_id`.
 *
 * 2. THE DETAIL CALL WAS NEVER NEEDED.
 *    A list row already carries question, options, is_correct, image, ref and
 *    the passage. The old scraper fetched all ~37,000 questions one at a time
 *    for the same data (plus the explanation), which is what drew the 429s.
 *    We now harvest from list pages alone — ~1,000 calls for the whole bank.
 *    Only subjects flagged EXPLAIN=1 pay for detail calls.
 *
 * Resumable (every response cached under .harvest-cache/), polite (single
 * in-flight request with escalating backoff), and it never touches the live
 * bank — output goes to data/_harvest/ for a separate, deliberate merge.
 *
 * Usage
 *   node scripts/harvest.js                      # all 25 subjects
 *   node scripts/harvest.js english physics      # just these
 *   MAX_PER_SUBJECT=500 node scripts/harvest.js  # cap the run
 *   EXPLAIN=1 node scripts/harvest.js english    # also fetch explanations
 */
'use strict';

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { SUBJECTS } = require('../server/lib/subjects');

const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(ROOT, '.harvest-cache');
const OUT = path.join(ROOT, 'data', '_harvest');
const BASE = 'https://myschool.ng/api/web/v1/classroom';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const MAX_PER_SUBJECT = Number(process.env.MAX_PER_SUBJECT || 0); // 0 = everything
const MIN_GAP_MS = Number(process.env.MIN_GAP_MS || 220);
const MAX_RETRIES = 10;
const WANT_EXPLANATIONS = process.env.EXPLAIN === '1';

/* ------------------------------------------------------------------ */
/* pacing — one request at a time, and a 429 pauses everybody          */
/* ------------------------------------------------------------------ */

let nextSlot = 0;
let penalty = 0;
let backoffUntil = 0;
let rateLimitHits = 0;
let requests = 0;
let inFlight = 0;
let okSinceBackoff = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pace() {
  let spins = 0;
  while (inFlight > 0) {
    await sleep(50);
    if (++spins > 2400) { // 2 minutes stuck = a lost release; take the lock back
      log('  ! lock watchdog: recovering a lost release');
      inFlight = 0;
      break;
    }
  }
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now, backoffUntil - now);
  nextSlot = Math.max(nextSlot, now) + MIN_GAP_MS + penalty + Math.random() * 100;
  inFlight = 1;
  if (wait > 0) await sleep(wait);
}

function release() { inFlight = 0; }

async function getJSON(url, cacheFile) {
  if (cacheFile && fs.existsSync(cacheFile)) {
    try {
      const c = JSON.parse(await fsp.readFile(cacheFile, 'utf8'));
      if (c && c.__ok) { release(); return c.data; }
    } catch { /* refetch */ }
  }

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    await pace();
    requests++;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });

      if (res.status === 429 || res.status === 503 || res.status === 502) {
        release(); // must release BEFORE sleeping, or pace() waits on itself
        rateLimitHits++;
        okSinceBackoff = 0;
        const ra = Number(res.headers.get('retry-after'));
        const base = Number.isFinite(ra) && ra > 0 ? ra * 1000 : 6000;
        const wait = Math.min(base * Math.pow(2, Math.floor(rateLimitHits / 3)), 180000);
        penalty = Math.min(penalty + 250, 3000);
        backoffUntil = Math.max(backoffUntil, Date.now() + wait);
        log(`  ${res.status} — pausing ${Math.round(wait / 1000)}s (hit #${rateLimitHits})`);
        await sleep(wait);
        continue;
      }

      if (!res.ok) {
        release();
        if (attempt === MAX_RETRIES) return null;
        await sleep(1500 * (attempt + 1));
        continue;
      }

      const json = await res.json();
      release();
      okSinceBackoff++;
      if (okSinceBackoff > 30) penalty = Math.max(0, penalty - 10);
      if (cacheFile) {
        await fsp.mkdir(path.dirname(cacheFile), { recursive: true });
        await fsp.writeFile(cacheFile, JSON.stringify({ __ok: 1, data: json }));
      }
      return json;
    } catch {
      release();
      if (attempt === MAX_RETRIES) return null;
      await sleep(2000 * (attempt + 1));
    }
  }
  return null;
}

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/* ------------------------------------------------------------------ */
/* html → text                                                         */
/* ------------------------------------------------------------------ */

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
  '&#39;': "'", '&apos;': "'", '&rsquo;': '’', '&lsquo;': '‘',
  '&ldquo;': '“', '&rdquo;': '”', '&ndash;': '–', '&mdash;': '—',
  '&hellip;': '…', '&frac12;': '½', '&frac14;': '¼', '&frac34;': '¾',
  '&times;': '×', '&divide;': '÷', '&deg;': '°', '&plusmn;': '±',
  '&rarr;': '→', '&larr;': '←', '&harr;': '↔', '&there4;': '∴',
  '&alpha;': 'α', '&beta;': 'β', '&gamma;': 'γ', '&delta;': 'δ',
  '&theta;': 'θ', '&lambda;': 'λ', '&mu;': 'μ', '&pi;': 'π',
  '&rho;': 'ρ', '&sigma;': 'σ', '&tau;': 'τ', '&phi;': 'φ',
  '&omega;': 'ω', '&Omega;': 'Ω', '&Sigma;': 'Σ', '&Delta;': 'Δ',
  '&infin;': '∞', '&ne;': '≠', '&le;': '≤', '&ge;': '≥', '&asymp;': '≈',
  '&micro;': 'μ', '&sup2;': '²', '&sup3;': '³', '&prime;': '′',
  '&int;': '∫', '&sum;': '∑', '&radic;': '√', '&isin;': '∈',
};

function stripTags(html) {
  if (!html) return '';
  let s = String(html);
  s = s.replace(/<sub>(.*?)<\/sub>/gis, '__SUB__$1__ENDSUB__');
  s = s.replace(/<sup>(.*?)<\/sup>/gis, '__SUP__$1__ENDSUP__');
  s = s.replace(/<\s*br\s*\/?>/gi, '\n');
  s = s.replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, '\n');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/__SUB__(.*?)__ENDSUB__/gis, (_, x) => `_${stripTags(x)}_`);
  s = s.replace(/__SUP__(.*?)__ENDSUP__/gis, (_, x) => `^${stripTags(x)}^`);
  s = s.replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
  s = s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  for (const [e, c] of Object.entries(ENTITIES)) s = s.split(e).join(c);
  s = s.replace(/\r/g, '');
  s = s.replace(/[ \t\u00a0]+/g, ' ');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

/* ------------------------------------------------------------------ */
/* one question from a list row                                        */
/* ------------------------------------------------------------------ */

function buildOptions(raw) {
  const clean = (raw || []).filter((o) => o && (o.description || '').trim());
  if (clean.length < 2) return null;
  const correct = clean.filter((o) => Number(o.is_correct) === 1);
  if (correct.length !== 1) return null;

  let picked;
  if (clean.length <= 4) picked = clean;
  else picked = [...clean.filter((o) => Number(o.is_correct) !== 1).slice(0, 3), correct[0]];
  if (picked.length !== 4) return null;

  const letters = ['A', 'B', 'C', 'D'];
  const options = {};
  let answer = null;
  picked.forEach((o, i) => {
    options[letters[i]] = stripTags(o.description);
    if (Number(o.is_correct) === 1) answer = letters[i];
  });
  return answer ? { options, answer } : null;
}

function fromListRow(row, subject) {
  if (!row || !row.id) return null;
  const coll = row.collection || {};
  if (coll.exam_type && coll.exam_type !== 'jamb') return null;

  const questionText = stripTags(row.question);
  if (!questionText) return null;

  const built = buildOptions(row.options);
  if (!built) return null;

  let passageId = null;
  let passageText = null;
  const ref = row.ref;
  if (ref && (ref.description || '').trim()) {
    const text = stripTags(ref.description);
    if (text && text.length > 40) {
      passageId = String(ref.id ?? row.ref_id ?? '');
      passageText = text;
    }
  } else if (row.ref_id) {
    passageId = String(row.ref_id); // referenced but not inlined — detail pass can fill it
  }

  return {
    question: {
      id: `${subject.file}-${row.id}`,
      subject: subject.file,
      year: coll.exam_year ?? null,
      question: questionText,
      options: built.options,
      answer: built.answer,
      explanation: '',
      source: 'myschool.ng',
      exam_type: 'jamb',
      passage_id: passageId,
      image: row.image || null,
      collection_id: row.collection_id ?? coll.id ?? null,
    },
    passageText,
  };
}

/* ------------------------------------------------------------------ */
/* subject run                                                         */
/* ------------------------------------------------------------------ */

async function listPage(slug, page) {
  const file = path.join(CACHE, 'list', slug, `${page}.json`);
  const json = await getJSON(`${BASE}/${slug}?page=${page}&exam_type=jamb`, file);
  const pq = json?.data?.practice_questions;
  if (!pq) return null;
  return { total: pq.total ?? 0, last_page: pq.last_page ?? 0, rows: pq.data || [] };
}

async function fetchExplanation(id) {
  const file = path.join(CACHE, 'detail', `${id}.json`);
  const json = await getJSON(`${BASE}/questions/${id}`, file);
  const d = json?.data;
  if (!d || !d.question) return '';
  return stripTags(d.question.explanation) || '';
}

async function runSubject(subject) {
  log(`━━ ${subject.name} (${subject.slug})`);
  const first = await listPage(subject.slug, 1);
  if (!first) { log('  skipped: no data'); return null; }

  const target = MAX_PER_SUBJECT > 0 ? Math.min(first.total, MAX_PER_SUBJECT) : first.total;
  const pagesNeeded = Math.max(1, Math.ceil(target / 5));
  const lastPage = Math.min(first.last_page, pagesNeeded);
  log(`  ${subject.slug}: ${first.total} available → ${target} (${lastPage} pages)`);

  const questions = [];
  const passages = {};
  let gapCount = 0, withPassage = 0, dropped = 0;
  const needDetail = [];

  const absorb = (rows) => {
    for (const row of rows || []) {
      const built = fromListRow(row, subject);
      if (!built) { dropped++; continue; }
      const q = built.question;
      if (built.passageText) {
        passages[q.passage_id] = built.passageText;
        withPassage++;
      } else if (q.passage_id && !passages[q.passage_id]) {
        needDetail.push(q.passage_id); // ref referenced but not inlined
      }
      if (/gap labelled|fill in the gap|passage below/i.test(q.question)) gapCount++;
      if (WANT_EXPLANATIONS) needDetail.push(row.id);
      questions.push(q);
    }
  };

  absorb(first.rows);

  let done = 1;
  for (let p = 2; p <= lastPage; p++) {
    const res = await listPage(subject.slug, p);
    done++;
    if (res) absorb(res.rows);
    if (done % 50 === 0) log(`    pages ${done}/${lastPage} · ${questions.length} questions`);
  }

  // Only if the passage was referenced but not inlined do we pay for details.
  const missingRefs = [...new Set(needDetail)];
  if (missingRefs.length) {
    log(`  ${missingRefs.length} follow-up fetches (passage/explanation)`);
    for (let i = 0; i < missingRefs.length; i++) {
      const key = missingRefs[i];
      const before = questions.length;
      if (WANT_EXPLANATIONS) {
        const ex = await fetchExplanation(key);
        const q = questions.find((x) => String(x.id).endsWith(`-${key}`));
        if (q) q.explanation = ex;
      }
      if (!WANT_EXPLANATIONS) {
        const file = path.join(CACHE, 'detail', `${key}.json`);
        const json = await getJSON(`${BASE}/questions/${key}`, file);
        const ref = json?.data?.question?.ref;
        if (ref && ref.description) {
          const text = stripTags(ref.description);
          if (text) { passages[String(ref.id ?? key)] = text; withPassage++; }
        }
      }
      if (i % 25 === 0 && i) log(`    follow-up ${i}/${missingRefs.length}`);
      if (before === questions.length && !WANT_EXPLANATIONS) { /* nothing else to do */ }
    }
  }

  // de-duplicate identical question+options
  const seen = new Set();
  const unique = [];
  for (const q of questions) {
    const key = q.question.slice(0, 180) + '||' + Object.values(q.options).join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(q);
  }
  unique.sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || String(a.id).localeCompare(String(b.id)));

  await fsp.writeFile(
    path.join(OUT, `${subject.file}_questions.json`),
    JSON.stringify({ subject: subject.name, file: subject.file, harvested_at: new Date().toISOString(), questions: unique })
  );

  log(`  ✓ ${unique.length} questions (${questions.length - unique.length} dupes, ${dropped} unusable) · ${gapCount} gap · ${withPassage} passage-linked`);
  return { name: subject.name, file: subject.file, count: unique.length, gaps: gapCount, withPassage, passages };
}

/* ------------------------------------------------------------------ */
/* main                                                                */
/* ------------------------------------------------------------------ */

(async () => {
  const args = process.argv.slice(2).map((a) => a.toLowerCase());
  const wanted = args.length
    ? SUBJECTS.filter((s) => args.some((a) => s.name.toLowerCase().includes(a) || s.file.includes(a) || s.slug.includes(a)))
    : SUBJECTS;

  if (!wanted.length) {
    console.error('No subject matched. Available:\n' + SUBJECTS.map((s) => `  ${s.file}  (${s.slug})`).join('\n'));
    process.exit(1);
  }

  await fsp.mkdir(OUT, { recursive: true });
  await fsp.mkdir(CACHE, { recursive: true });

  log(`Harvesting ${wanted.length} subject(s) · cap ${MAX_PER_SUBJECT || 'none'} · explanations ${WANT_EXPLANATIONS ? 'yes' : 'no'}`);
  const allPassages = {};
  const summary = [];
  const started = Date.now();

  for (const s of wanted) {
    const res = await runSubject(s).catch((e) => { log(`  ✗ ${s.name}: ${e.message}`); return null; });
    if (!res) continue;
    Object.assign(allPassages, res.passages);
    summary.push({ name: res.name, file: res.file, questions: res.count, gaps: res.gaps, passage_linked: res.withPassage });
    await fsp.writeFile(path.join(OUT, 'passages.json'), JSON.stringify(allPassages, null, 0));
    await fsp.writeFile(
      path.join(OUT, 'summary.json'),
      JSON.stringify({ harvested_at: new Date().toISOString(), summary }, null, 2)
    );
  }

  const total = summary.reduce((n, s) => n + s.questions, 0);
  log('');
  log(`DONE · ${total} questions · ${Object.keys(allPassages).length} passages · ${rateLimitHits} rate-limit hits · ${requests} requests · ${Math.round((Date.now() - started) / 1000)}s`);
  for (const s of summary) log(`  ${String(s.questions).padStart(5)}  ${s.name}`);
})();
