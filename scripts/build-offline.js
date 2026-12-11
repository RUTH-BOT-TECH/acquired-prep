#!/usr/bin/env node
'use strict';

/**
 * Build the offline study pack.
 *
 * Writes public/offline/<subject>.json — a slimmed copy of each subject's
 * question bank (drops scraping metadata, keeps everything marked or
 * rendered) plus public/offline/index.json describing what's available.
 *
 * The whole pack is ~700 KB gzipped for all 25 subjects. Students download
 * it once and then practise with no connection at all.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'public', 'packs');

// keep only what the client renders; drop scrape bookkeeping
const slim = (q) => {
  const o = {
    id: q.id,
    s: q.subject,
    y: q.year || null,
    q: q.question,
    o: { A: q.options.A, B: q.options.B, C: q.options.C, D: q.options.D },
    a: q.answer,
    e: q.explanation || '',
  };
  if (q.image) o.i = q.image;
  if (q.answer_image) o.ai = q.answer_image;
  return o;
};

const SUBJECT_META = {
  english: ['English', '📗'], mathematics: ['Mathematics', '📐'], physics: ['Physics', '⚛️'],
  chemistry: ['Chemistry', '🧪'], biology: ['Biology', '🧬'], economics: ['Economics', '💹'],
  government: ['Government', '🏛️'], geography: ['Geography', '🌍'], literature: ['Literature in English', '📖'],
  commerce: ['Commerce', '🛒'], accounts: ['Accounts', '🧾'], agric: ['Agricultural Science', '🌾'],
  history: ['History', '🏺'], crs: ['Christian Religious Studies', '✝️'], irs: ['Islamic Studies', '☪️'],
  computer: ['Computer Studies', '💻'], yoruba: ['Yoruba', '🗣️'], igbo: ['Igbo', '🗣️'],
  hausa: ['Hausa', '🗣️'], french: ['French', '🇫🇷'], arabic: ['Arabic', '🕌'], art: ['Fine Art', '🎨'],
  music: ['Music', '🎵'], home_economics: ['Home Economics', '🏠'], physical_education: ['Physical & Health Education', '🏃'],
};

function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const index = [];
  let totalQ = 0;
  let totalBytes = 0;

  for (const [slug, [name, emoji]] of Object.entries(SUBJECT_META)) {
    const file = path.join(DATA, `${slug}_questions.json`);
    if (!fs.existsSync(file)) continue;

    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const list = Array.isArray(raw) ? raw : raw.questions || [];
    if (!list.length) continue;

    const pack = { subject: name, slug, emoji, count: list.length, questions: list.map(slim) };
    const json = JSON.stringify(pack);
    fs.writeFileSync(path.join(OUT, `${slug}.json`), json);

    const gz = require('zlib').gzipSync(Buffer.from(json), { level: 9 }).length;
    totalQ += list.length;
    totalBytes += gz;

    index.push({ slug, subject: name, emoji, count: list.length, kb: Math.round(gz / 1024) });
  }

  fs.writeFileSync(
    path.join(OUT, 'index.json'),
    JSON.stringify({
      built: new Date().toISOString(),
      totalQuestions: totalQ,
      totalKB: Math.round(totalBytes / 1024),
      subjects: index.sort((a, b) => b.count - a.count),
    })
  );

  console.log(`offline pack: ${index.length} subjects, ${totalQ} questions, ${(totalBytes / 1024).toFixed(0)} KB gzipped`);
  console.log(`written to public/packs/`);
}

main();
