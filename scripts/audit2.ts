import { renderQuestionText } from '../src/lib/mathrender';
import fs from 'node:fs';
import path from 'node:path';

// Only flag things a student would actually choke on.
const RULES: [string, RegExp][] = [
  ['caret before unit/degree', /\^\s*[°)CF]/],
  ['raw \\frac / \\sqrt visible', /\\\\(frac|sqrt|text|mathrm)/],
  ['double dollar survived', /\$\$/],
  ['spaced exponent sign', /<sup>\s*[-−+]\s+\d/],
  ['stray tilde', /~/],
];

const files = fs.readdirSync('data').filter(f => f.endsWith('_questions.json'));
const hits: Record<string, { id: string; text: string }[]> = {};
let total = 0, bad = 0;

for (const f of files) {
  for (const q of JSON.parse(fs.readFileSync(path.join('data', f), 'utf8'))) {
    for (const p of [q.question, ...Object.values(q.options || {})]) {
      if (!p) continue;
      total++;
      const html = renderQuestionText(String(p));
      for (const [name, re] of RULES) {
        const raw = re.source.includes('<sup>') ? html : html.replace(/<[^>]+>/g, '');
        if (re.test(raw)) {
          (hits[name] ||= []).push({ id: q.id, text: String(p).slice(0, 70) });
          bad++;
        }
      }
    }
  }
}
console.log(`scanned ${total} strings, ${bad} flagged\n`);
for (const [k, v] of Object.entries(hits)) {
  console.log(`${k}: ${v.length}`);
  for (const h of v.slice(0, 5)) console.log(`   ${h.id}  ${JSON.stringify(h.text)}`);
  console.log();
}
