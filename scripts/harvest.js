'use strict';

/**
 * Harvest JAMB past questions from myschool.ng into our own bank.
 *
 * WHY THIS IS SHAPED THE WAY IT IS
 *
 * 1. It is a background job, not a build step. 73,000 questions at 5 per page
 *    is ~14,600 requests; that cannot happen inside a deploy or a request.
 *
 * 2. It must be interruptible. Six hours is long enough for a laptop lid, a
 *    dropped connection or a Ctrl-C. Every page is appended to a JSONL file and
 *    the page cursor is stored next to it, so a restart continues instead of
 *    beginning again — and nothing already fetched is fetched twice.
 *
 * 3. It must be polite. Their endpoint 429s quickly. The delay between pages
 *    backs off on refusal and relaxes again when the server is happy, so we
 *    take a small share of their bandwidth and leave.
 *
 * 4. It must not lie. A question is only written if it has exactly four
 *    options, exactly one marked correct, and readable text. Anything else is
 *    counted and dropped — an incomplete question in a CBT paper is worse than
 *    a missing one.
 *
 * Usage:
 *   node scripts/harvest.js --subjects=english,government --hours=6
 *   node scripts/harvest.js --plan            (print the plan and exit)
 *   node scripts/harvest.js --merge           (fold harvested JSONL into data/)
 */

const fs = require('node:fs');
const path = require('node:path');

const API = 'https://myschool.ng/api/web/v1/classroom';
const ROOT = path.resolve(__dirname, '..');
const WORK = path.join(ROOT, 'harvest');
const DATA = path.join(ROOT, 'data');

/* ------------------------------------------------------------- subjects */

/**
 * myschool slug → our subject name and our data file prefix.
 *
 * Ordered by what helps our students most, not alphabetically: every candidate
 * sits English, so it goes first; then the subjects where we hold under 5% of
 * what they expose.
 */
const SUBJECTS = [
  { slug: 'english-language', name: 'English', file: 'english', priority: 1 },
  { slug: 'government', name: 'Government', file: 'government', priority: 2 },
  { slug: 'economics', name: 'Economics', file: 'economics', priority: 3 },
  { slug: 'commerce', name: 'Commerce', file: 'commerce', priority: 4 },
  { slug: 'christian-religious-knowledge-crk', name: 'Christian Religious Studies', file: 'crs', priority: 5 },
  { slug: 'geography', name: 'Geography', file: 'geography', priority: 6 },
  { slug: 'literature-in-english', name: 'Literature in English', file: 'literature', priority: 7 },
  { slug: 'accounts-principles-of-accounts', name: 'Principles of Accounts', file: 'accounts', priority: 8 },
  { slug: 'biology', name: 'Biology', file: 'biology', priority: 9 },
  { slug: 'physics', name: 'Physics', file: 'physics', priority: 10 },
  { slug: 'mathematics', name: 'Mathematics', file: 'mathematics', priority: 11 },
  { slug: 'chemistry', name: 'Chemistry', file: 'chemistry', priority: 12 },
  { slug: 'islamic-religious-knowledge-irk', name: 'Islamic Studies', file: 'irs', priority: 13 },
  { slug: 'agricultural-science', name: 'Agricultural Science', file: 'agric', priority: 14 },
  { slug: 'yoruba', name: 'Yoruba', file: 'yoruba', priority: 15 },
  { slug: 'history', name: 'History', file: 'history', priority: 16 },
  { slug: 'computer-studies', name: 'Computer Studies', file: 'computer', priority: 17 },
  { slug: 'igbo', name: 'Igbo', file: 'igbo', priority: 18 },
  { slug: 'hausa', name: 'Hausa', file: 'hausa', priority: 19 },
  { slug: 'home-economics', name: 'Home Economics', file: 'home_economics', priority: 20 },
  { slug: 'physical-education', name: 'Physical & Health Education', file: 'physical_education', priority: 21 },
  { slug: 'french', name: 'French', file: 'french', priority: 22 },
  { slug: 'arabic', name: 'Arabic', file: 'arabic', priority: 23 },
  { slug: 'music', name: 'Music', file: 'music', priority: 24 },
  { slug: 'fine-arts', name: 'Art', file: 'art', priority: 25 },
];

const PER_PAGE = 5;

/* --------------------------------------------------------------- utils */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function args() {
  const out = {};
  for (const a of process.argv.slice(2)) {
    const m = a.match(/^--([a-z-]+)(?:=(.*))?$/);
    if (m) out[m[1]] = m[2] === undefined ? true : m[2];
  }
  return out;
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}

function readJson(p, fallback) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(p, value) {
  const tmp = `${p}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, p);
}

/**
 * Their question text is HTML. Reduce it to the plain text we render.
 *
 * THE EMPHASIS BUG THIS FIXES
 *
 * "Choose the word that is underlined" is only answerable if the word is still
 * marked. Their source marks it — <ins>dark horse</ins> — and the old stripper
 * deleted every tag, so the marking vanished. 2,031 of the 7,160 English rows
 * already harvested are in that state: an unanswerable question that looks
 * perfectly well-formed, which is worse than a missing one.
 *
 * <ins>/<u> become __text__ (underline) and <em>/<i> become *text* (italic),
 * both of which the renderer already turns into <u class="em-target"> and
 * <i class="em-target">.
 */
function cleanText(html) {
  if (!html) return '';
  let t = String(html);
  // Emphasise BEFORE stripping tags, or the marking is lost.
  t = t.replace(/<(?:ins|u)[^>]*>([\s\S]*?)<\/(?:ins|u)>/gi, '__$1__');
  t = t.replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*');
  t = t.replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, '$1');
  // preserve mathematical intent: some items rely on <sup>/<sub>
  t = t.replace(/<sup[^>]*>(.*?)<\/sup>/gi, '^$1');
  t = t.replace(/<sub[^>]*>(.*?)<\/sub>/gi, '_$1');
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
    // Decode what we use; blank only the entities we cannot represent.
    .replace(/&[a-z]+;/gi, (m) => (m === '&amp;' || m === '&lt;' || m === '&gt;' ? m : ' '));
  return t.replace(/\s+/g, ' ').trim();
}

/**
 * Turn one API question into our shape, or return null with a reason.
 *
 * The rejection rules are deliberately strict. The renderer handles four or
 * five options and a single correct letter; anything else would crash a paper
 * or mark a student wrong for something that is not their fault.
 */
function toQuestion(raw, subject) {
  const text = cleanText(raw.question);
  if (!text || text.length < 8) return { reject: 'empty text' };
  if (text.length > 2000) return { reject: 'too long' };

  const opts = Array.isArray(raw.options) ? raw.options : [];
  // English papers carry five options; every other subject carries four.
  // Demanding exactly four silently discarded the whole English bank — 9,661
  // questions, the one subject every candidate sits.
  if (opts.length !== 4 && opts.length !== 5) return { reject: `options=${opts.length}` };

  const letters = ['A', 'B', 'C', 'D', 'E'];
  const options = {};
  let answer = null;
  for (let i = 0; i < opts.length; i += 1) {
    const o = opts[i];
    const label = cleanText(o && (o.description || o.option || ''));
    if (!label) return { reject: 'blank option' };
    options[letters[i]] = label;
    if (Number(o.is_correct) === 1) {
      if (answer) return { reject: 'two correct answers' };
      answer = letters[i];
    }
  }
  if (!answer) return { reject: 'no correct answer' };

  /* ---- answerability gate -------------------------------------------
   * Structure alone is not enough. A question can be perfectly formed —
   * four options, one key, readable text — and still be impossible to answer
   * because it points at something we do not have. Those are worse than
   * missing questions: they look fine, get scored, and teach nothing.
   *
   * This is the check the harvester was missing. It is the same condition the
   * bank gate and the CBT scorer use, so all three agree.
   */
  const hasPassage = Boolean(raw.passage);
  if (!hasPassage && /\bgap labelled\b/i.test(text)) return { reject: 'gap in a passage we do not have' };
  if (!hasPassage && /\bthe passage\b|\bpassage above\b|\bpreceding (text|passage)\b/i.test(text)) {
    return { reject: 'refers to a passage we do not have' };
  }
  if (
    /\bin italics?\b|\bitalicis?ed\b|\bunderlined?\b/i.test(text) &&
    !/__[^_]{1,80}__/.test(text) &&
    !/(?<!\*)\*[^*\n]{1,80}\*(?!\*)/.test(text)
  ) {
    return { reject: 'asks for a marked word and marks nothing' };
  }
  if (
    /\b(from|in) the (diagram|figure|graph) (above|below)\b|\bthe (diagram|figure|graph) (above|below)\b/i.test(text) &&
    !raw.image
  ) {
    return { reject: 'needs a diagram and has none' };
  }
  // duplicate options make the key ambiguous
  {
    const seen = new Map();
    for (const [k, v] of Object.entries(options)) {
      const norm = String(v).trim();
      if (seen.has(norm)) return { reject: `duplicate options ${seen.get(norm)}/${k}` };
      seen.set(norm, k);
    }
  }

  const coll = raw.collection || {};
  const year = coll.exam_year ? String(coll.exam_year) : '';
  const examType = String(coll.exam_type || '').toLowerCase();
  /* Their taxonomy is authoritative — it is JAMB's own topic list, not a
   * keyword guess. Harvesting it now means our topic tagging is real for
   * everything we pull, and the classifier only ever has to cover the older
   * rows that came without one. */
  const topicRaw = raw.topic || coll.topic || raw.subject_topic || null;
  const topicName =
    typeof topicRaw === 'string'
      ? topicRaw
      : topicRaw && typeof topicRaw === 'object'
      ? topicRaw.title || topicRaw.name || topicRaw.slug || null
      : null;

  return {
    question: {
      id: `ms-${subject.file}-${raw.id}`,
      subject: subject.name,
      year,
      question: text,
      options,
      answer,
      explanation: '',
      source: 'myschool.ng',
      exam_type: examType === 'jamb' ? 'JAMB UTME' : examType === 'waec' ? 'WAEC' : examType === 'neco' ? 'NECO' : 'JAMB UTME',
      ...(topicName ? { topic: topicName, topic_confidence: 'high' } : {}),
      image: raw.image || undefined,
    },
  };
}

/* ------------------------------------------------------------- fetching */

let consecutive429 = 0;

/**
 * One page, with retries that respect the server.
 *
 * A 429 is not an error to retry instantly — it is an instruction. We wait
 * longer each time, up to a minute, and the caller's steady-state delay grows
 * too so we do not walk straight back into the same wall.
 */
async function fetchPage(slug, page, signal) {
  const url = `${API}/${slug}?page=${page}`;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (signal.stop) return null;
    try {
      const res = await fetch(url, {
        headers: {
          accept: 'application/json',
          'user-agent': 'AcquiredPrepBot/1.0 (+https://acquiredprep.com.ng)',
        },
        signal: AbortSignal.timeout(25_000),
      });

      if (res.status === 429) {
        consecutive429 += 1;
        const wait = Math.min(90_000, 4_000 * 2 ** attempt);
        console.log(`    429 — waiting ${Math.round(wait / 1000)}s`);
        await sleep(wait);
        continue;
      }
      if (!res.ok) {
        await sleep(2_000 * (attempt + 1));
        continue;
      }

      consecutive429 = 0;
      const json = await res.json();
      const pq = json && json.data && json.data.practice_questions;
      if (!pq) return { questions: [], lastPage: 0, total: 0 };
      return {
        questions: Array.isArray(pq.data) ? pq.data : [],
        lastPage: Number(pq.last_page) || 0,
        total: Number(pq.total) || 0,
      };
    } catch (err) {
      await sleep(2_000 * (attempt + 1));
    }
  }
  return null;
}

/* --------------------------------------------------------------- output */

function existingIds(file) {
  const p = path.join(DATA, `${file}_questions.json`);
  const list = readJson(p, []);
  return new Set((Array.isArray(list) ? list : []).map((q) => q && q.question && q.question.trim()).filter(Boolean));
}

/* ---------------------------------------------------------------- main */

async function harvest(spec, opts, signal) {
  ensureDir(WORK);
  const jsonl = path.join(WORK, `${spec.slug}.jsonl`);
  const statePath = path.join(WORK, `${spec.slug}.state.json`);
  const state = readJson(statePath, { page: 1, lastPage: null, total: null, written: 0 });

  const seenText = new Set();
  if (fs.existsSync(jsonl)) {
    for (const line of fs.readFileSync(jsonl, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const q = JSON.parse(line);
        if (q && q.question) seenText.add(q.question.trim());
      } catch {
        /* a partial last line from a hard kill — ignore it */
      }
    }
  }

  // also skip anything already in our bank, so a re-run never duplicates
  const already = existingIds(spec.file);

  const stream = fs.createWriteStream(jsonl, { flags: 'a' });
  let delay = opts.delay;
  let page = state.page;
  let written = 0;
  let rejected = 0;
  let scanned = 0;

  console.log(`\n=== ${spec.name} (${spec.slug}) ===`);
  console.log(`  resuming at page ${page}${state.lastPage ? ` of ${state.lastPage}` : ''}`);

  while (!signal.stop) {
    const t = await fetchPage(spec.slug, page, signal);
    if (!t) break;
    if (t.lastPage && t.lastPage > 0) state.lastPage = t.lastPage;
    if (t.total) state.total = t.total;

    for (const raw of t.questions) {
      scanned += 1;
      const { question, reject } = toQuestion(raw, spec);
      if (reject) {
        rejected += 1;
        continue;
      }
      const key = question.question.trim();
      if (seenText.has(key) || already.has(key)) {
        rejected += 1;
        continue;
      }
      seenText.add(key);
      stream.write(`${JSON.stringify(question)}\n`);
      written += 1;
    }

    // Persist the cursor only after the page's rows are queued, so a kill
    // between the two loses at most one page rather than silently skipping it.
    state.page = page + 1;
    state.written = (state.written || 0) + t.questions.length;
    writeJson(statePath, state);

    // Silence is the failure mode that is easiest to miss, so say something
    // every 20 pages and make it cheap to confirm progress from the outside.
    if (page % 20 === 0 || page === 1) {
      const pct = state.lastPage ? ((page / state.lastPage) * 100).toFixed(1) : '?';
      console.log(
        `  page ${page}${state.lastPage ? `/${state.lastPage}` : ''} (${pct}%) · scanned ${scanned} · kept ${written} · dropped ${rejected}`
      );
    }

    if (state.lastPage && page >= state.lastPage) {
      console.log(`  ✓ ${spec.name} complete at page ${page}`);
      break;
    }
    page += 1;

    // Adaptive politeness: back off harder after a 429, relax when happy.
    if (consecutive429 > 0) delay = Math.min(6_000, delay + 500);
    else delay = Math.max(opts.delay, delay - 50);

    await sleep(delay);
    if (signal.elapsed() > signal.budgetMs) {
      console.log('  · time budget reached — stopping cleanly at page', state.page);
      break;
    }
  }

  await new Promise((res) => stream.end(res));
  return { written, rejected, scanned, state };
}

/* --------------------------------------------------------------- merge */

/**
 * Fold JSONL into data/<subject>_questions.json.
 *
 * Kept separate from harvesting so a bad batch can be inspected before it
 * touches the bank that students actually sit papers from.
 */
/** One definition of "a candidate can answer this", shared with the gate. */
function unanswerableReason(row) {
  const t = String(row.question || '');
  if (!t || t.length < 8) return 'empty text';
  const opts = row.options && typeof row.options === 'object' ? row.options : null;
  if (!opts) return 'no options';
  const n = Object.keys(opts).length;
  if (n !== 4 && n !== 5) return `${n} options`;
  if (!row.answer || !opts[row.answer]) return 'answer key missing';
  const seenVals = new Map();
  for (const [k, v] of Object.entries(opts)) {
    const norm = String(v).trim();
    if (!norm) return `option ${k} blank`;
    if (seenVals.has(norm)) return `options ${seenVals.get(norm)}/${k} identical`;
    seenVals.set(norm, k);
  }
  if (
    /\bin italics?\b|\bitalicis?ed\b|\bunderlined?\b/i.test(t) &&
    !/__[^_]{1,80}__/.test(t) &&
    !/(?<!\*)\*[^*\n]{1,80}\*(?!\*)/.test(t)
  ) {
    return 'asks for a marked word, marks nothing';
  }
  const hasPassage = Boolean(String(row.passage || '').trim());
  if (!hasPassage && /\bgap labelled\b/i.test(t)) return 'gap we do not have';
  if (!hasPassage && /\bthe passage\b|\bpassage above\b/i.test(t)) return 'passage we do not have';
  if (
    /\bthe (diagram|figure|graph) (above|below)\b/i.test(t) &&
    !row.image
  ) {
    return 'needs a diagram and has none';
  }
  return null;
}

function merge(onlySlug) {
  let added = 0;
  const skipped = [];
  for (const spec of SUBJECTS) {
    if (onlySlug && spec.slug !== onlySlug) continue;
    const jsonl = path.join(WORK, `${spec.slug}.jsonl`);
    if (!fs.existsSync(jsonl)) continue;

    const target = path.join(DATA, `${spec.file}_questions.json`);
    const existing = readJson(target, []);
    const list = Array.isArray(existing) ? existing : [];
    const seen = new Set(list.map((q) => String(q.question || '').trim()));

    let n = 0;
    for (const line of fs.readFileSync(jsonl, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      let q;
      try {
        q = JSON.parse(line);
      } catch {
        continue;
      }
      const key = String(q.question || '').trim();
      if (!key || seen.has(key)) continue;

      /* The merge step used to push whatever was in the JSONL straight into
       * data/. That is how unanswerable rows would reach students even after
       * every other gate passed — the last hop was unguarded. A row that cannot
       * be answered from the screen alone is skipped here, and counted, so a
       * merge can never quietly lower the quality of the live bank. */
      const why = unanswerableReason(q);
      if (why) {
        skipped.push(`${spec.file}: ${q.id || '?'} — ${why}`);
        continue;
      }

      seen.add(key);
      list.push(q);
      n += 1;
    }
    if (n > 0) {
      writeJson(target, list);
      console.log(`${spec.name.padEnd(30)} +${n} → ${list.length} total`);
      added += n;
    } else {
      console.log(`${spec.name.padEnd(30)} no new rows (${list.length} existing)`);
    }
  }
  if (skipped.length) {
    console.log(`\n  skipped ${skipped.length} unanswerable rows:`);
    for (const row of skipped.slice(0, 10)) console.log(`    ${row}`);
    if (skipped.length > 10) console.log(`    … and ${skipped.length - 10} more`);
  }
  console.log(`\nmerged ${added} questions into data/`);
}

/* ---------------------------------------------------------------- plan */

function plan() {
  console.log('harvest plan (priority order, 5 questions per page)\n');
  let est = 0;
  for (const s of SUBJECTS) {
    const state = readJson(path.join(WORK, `${s.slug}.state.json`), null);
    const done = state ? state.page - 1 : 0;
    const last = state && state.lastPage ? state.lastPage : null;
    const label = last ? `${done}/${last}` : 'not started';
    console.log(`  ${String(s.priority).padStart(2)}. ${s.name.padEnd(30)} ${label}`);
    if (last) est += Math.max(0, last - done);
  }
  if (est) console.log(`\n  ~${est} pages remaining ≈ ${Math.round((est * 3) / 60)} min at 3s/page`);
}

/* ---------------------------------------------------------------- run */

async function main() {
  const a = args();

  if (a.plan) return plan();
  if (a.merge !== undefined) return merge(a.merge === true ? null : a.merge);

  const hours = Number(a.hours) || 6;
  const delay = Number(a.delay) || 4500;
  const wanted = a.subjects
    ? String(a.subjects)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : null;

  const queue = SUBJECTS.filter((s) => (wanted ? wanted.includes(s.slug) || wanted.includes(s.file) : true)).sort(
    (x, y) => x.priority - y.priority
  );

  if (!queue.length) {
    console.error('no subjects matched. run --plan to see the names.');
    process.exit(1);
  }

  /*
   * Budget by elapsed time measured from THIS start, not by comparing two
   * wall-clock timestamps. The previous version did the latter and died inside
   * one loop iteration when the host clock jumped several hours mid-run: the
   * deadline was suddenly in the past, and because the check sits after
   * `await sleep(delay)` the loop exited before fetching another page. From
   * outside it looked like the source had rate-limited us. It had not — a
   * direct probe answered 200 in 0.35s while the harvester sat still.
   *
   * Date.now() is also not monotonic: it can move backwards. performance.now()
   * cannot.
   */
  const started = performance.now();
  const budgetMs = hours * 3600 * 1000;
  const signal = { stop: false, elapsed: () => performance.now() - started, budgetMs };
  const onStop = () => {
    console.log('\n· stop requested — finishing the current page, then saving');
    signal.stop = true;
  };
  process.on('SIGINT', onStop);
  process.on('SIGTERM', onStop);

  console.log(`harvesting ${queue.length} subject(s) for up to ${hours}h at ~${delay}ms/page`);

  const totals = { written: 0, rejected: 0, scanned: 0 };
  for (const spec of queue) {
    if (signal.stop || signal.elapsed() > signal.budgetMs) break;
    const r = await harvest(spec, { delay }, signal);
    totals.written += r.written;
    totals.rejected += r.rejected;
    totals.scanned += r.scanned;
  }

  console.log(
    `\ndone · scanned ${totals.scanned} · kept ${totals.written} · dropped ${totals.rejected}`
  );
  console.log('run with --merge to fold these into data/');
}

if (require.main === module) {
  main().catch((err) => {
    console.error('harvest failed:', err.message);
    process.exit(1);
  });
}

module.exports = { SUBJECTS, toQuestion, cleanText };
