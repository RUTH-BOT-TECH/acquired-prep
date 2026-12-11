'use strict';
/**
 * Offline study packs, built on demand.
 *
 * `public/packs/*.json` is fully derivable from `data/*_questions.json` — it is
 * just a slimmed copy. It is 3.6 MB of JSON though, so shipping it inside the
 * deployed bundle wasted both transfer size and gzip time on every deploy.
 *
 * Instead the bundle omits it, and the first request for a pack rebuilds it in
 * memory straight from the question bank that IS deployed. That keeps offline
 * study working with a much smaller bundle.
 *
 * The generated files are cached in memory for the life of the process.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Same subject metadata as scripts/build-offline.js — keep the two in step.
const SUBJECT_META = {
  english: ['English', '📗'], mathematics: ['Mathematics', '📐'], physics: ['Physics', '⚛️'],
  chemistry: ['Chemistry', '🧪'], biology: ['Biology', '🧬'], economics: ['Economics', '💹'],
  government: ['Government', '🏛️'], geography: ['Geography', '🌍'], literature: ['Literature in English', '📖'],
  commerce: ['Commerce', '🛒'], accounts: ['Accounts', '🧾'], agric: ['Agricultural Science', '🌾'],
  history: ['History', '🏺'], crs: ['Christian Religious Studies', '✝️'], irs: ['Islamic Studies', '☪️'],
  computer: ['Computer Studies', '💻'], yoruba: ['Yoruba', '🗣️'], igbo: ['Igbo', '🗣️'],
  hausa: ['Hausa', '🗣️'], french: ['French', '🇫🇷'], arabic: ['Arabic', '🕌'], art: ['Fine Art', '🎨'],
  music: ['Music', '🎵'], home_economics: ['Home Economics', '🏠'],
  physical_education: ['Physical & Health Education', '🏃'],
};

const slim = (q) => {
  const o = {
    id: q.id, s: q.subject, y: q.year || null, q: q.question,
    o: { A: q.options.A, B: q.options.B, C: q.options.C, D: q.options.D },
    a: q.answer, e: q.explanation || '',
  };
  if (q.image) o.i = q.image;
  if (q.answer_image) o.ai = q.answer_image;
  return o;
};

let cache = null;   // { 'physics.json': Buffer, 'index.json': Buffer }

function build(dataDir) {
  const out = {};
  const index = [];
  let totalQ = 0;
  let totalGz = 0;

  for (const [slug, [name, emoji]] of Object.entries(SUBJECT_META)) {
    const file = path.join(dataDir, `${slug}_questions.json`);
    if (!fs.existsSync(file)) continue;
    let questions;
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      questions = Array.isArray(raw) ? raw : raw.questions || [];
    } catch {
      continue;
    }
    if (!questions.length) continue;

    const pack = { subject: name, slug, emoji, count: questions.length, questions: questions.map(slim) };
    const json = JSON.stringify(pack);
    out[`${slug}.json`] = Buffer.from(json);
    const gz = zlib.gzipSync(Buffer.from(json), { level: 9 }).length;
    totalQ += questions.length;
    totalGz += gz;
    index.push({ slug, subject: name, emoji, count: questions.length, kb: Math.round(gz / 1024) });
  }

  out['index.json'] = Buffer.from(JSON.stringify({
    built: new Date().toISOString(),
    totalQuestions: totalQ,
    totalKB: Math.round(totalGz / 1024),
    subjects: index.sort((a, b) => b.count - a.count),
  }));

  return out;
}

/** A pack by filename, or null if it isn't one we know. */
function get(name, dataDir) {
  if (!/^[a-z_]+\.json$/.test(name)) return null;
  if (!cache) {
    try {
      cache = build(dataDir);
      const n = Object.keys(cache).length - 1;
      console.log(`[packs] rebuilt ${n} subject packs from data/`);
    } catch (e) {
      console.error('[packs] rebuild failed:', e.message);
      return null;
    }
  }
  return cache[name] || null;
}

module.exports = { get, build, SUBJECT_META };
