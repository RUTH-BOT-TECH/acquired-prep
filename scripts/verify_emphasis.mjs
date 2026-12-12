import { renderQuestionText } from '../src/lib/mathrender.ts';
import fs from 'node:fs';

const qs = JSON.parse(fs.readFileSync('data/english_questions.json', 'utf8'));
const marked = qs.filter((q) => /(?<![_A-Za-z])__[A-Za-z][A-Za-z ,'-]*__(?![_A-Za-z])/.test(q.question));

let fail = 0;
for (const q of marked.slice(0, 12)) {
  const html = renderQuestionText(q.question);
  const hasU = /<u class="em-target">/.test(html);
  const leftover = /__[A-Za-z]/.test(html);
  if (!hasU || leftover) {
    fail++;
    console.log('FAIL', q.id, JSON.stringify(html.slice(0, 160)));
  } else {
    const m = html.match(/<u class="em-target">([^<]*)<\/u>/);
    console.log('OK  ', m[1].padEnd(14), '|', html.replace(/<[^>]+>/g, '').slice(0, 60));
  }
}

// italics (sound + stress)
const snd = qs.filter((q) => /same (vowel|consonant) sound/i.test(q.question) && q.question.includes('*'));
for (const q of snd.slice(0, 3)) {
  const html = renderQuestionText(q.question);
  const m = html.match(/<i class="em-target">([^<]*)<\/i>/);
  console.log(m ? 'OK i' : 'FAIL i', m ? m[1] : html.slice(0, 80));
  if (!m) fail++;
}

// regression: gap-fill blanks must survive untouched
const gap = qs.find((q) => /_{4,}/.test(q.question));
if (gap) {
  const html = renderQuestionText(gap.question);
  console.log(/_{4,}/.test(html) ? 'OK  gap blank preserved' : 'FAIL gap blank lost', '|', html.slice(0, 70));
  if (!/_{4,}/.test(html)) fail++;
}

console.log(fail === 0 ? '\nALL PASS' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
