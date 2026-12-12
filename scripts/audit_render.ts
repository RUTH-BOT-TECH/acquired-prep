import { renderQuestionText } from '../src/lib/mathrender';
import fs from 'node:fs';
import path from 'node:path';

const files = fs.readdirSync('data').filter(f => f.endsWith('_questions.json'));
const problems: Record<string, string[]> = {};
const bump = (k: string, ex: string) => { (problems[k] ||= []).length < 4 && problems[k].push(ex); };
let total = 0;

for (const f of files) {
  const qs = JSON.parse(fs.readFileSync(path.join('data', f), 'utf8'));
  for (const q of qs) {
    total++;
    const parts = [q.question, ...Object.values(q.options || {}), q.explanation || ''];
    for (const p of parts) {
      if (!p) continue;
      const h = renderQuestionText(String(p));
      const plain = h.replace(/<[^>]+>/g, '');
      if (/\$/.test(plain))       bump('leftover $', plain.slice(0, 80));
      if (/\\/.test(plain))       bump('leftover backslash', plain.slice(0, 80));
      if (/\^/.test(plain))       bump('leftover caret', plain.slice(0, 80));
      if (/(?<!\w)_{2,}(?!\w)/.test(plain) === false && /__[A-Za-z]/.test(plain)) bump('raw emphasis marks', plain.slice(0, 80));
      if (/\b(arrow|leftharpoons|frac|sqrt|times|right|left)\b/.test(plain) && /(arrow|leftharpoons)/.test(plain)) bump('command leaked as word', plain.slice(0, 80));
    }
  }
}

console.log('questions scanned:', total);
for (const [k, v] of Object.entries(problems)) {
  console.log(`\n${k} -> ${v.length ? v.length + '+ examples' : 'none'}`);
  for (const e of v) console.log('   ', JSON.stringify(e));
}
if (!Object.keys(problems).length) console.log('\nclean');
