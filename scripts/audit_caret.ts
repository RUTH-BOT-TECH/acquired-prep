import { renderQuestionText } from '../src/lib/mathrender';
import fs from 'node:fs';
import path from 'node:path';

const files = fs.readdirSync('data').filter(f => f.endsWith('_questions.json'));
const hits: { id: string; where: string; src: string; out: string }[] = [];
let scanned = 0;

for (const f of files) {
  for (const q of JSON.parse(fs.readFileSync(path.join('data', f), 'utf8'))) {
    const parts: [string, string][] = [['question', q.question]];
    for (const [k, v] of Object.entries(q.options || {})) parts.push(['opt ' + k, String(v)]);
    if (q.explanation) parts.push(['explanation', q.explanation]);
    for (const [where, txt] of parts) {
      if (!txt) continue;
      scanned++;
      const html = renderQuestionText(txt);
      const plain = html.replace(/<[^>]+>/g, '');
      if (plain.includes('^')) hits.push({ id: q.id, where, src: String(txt).slice(0, 90), out: plain.slice(0, 90) });
    }
  }
}
console.log(`scanned ${scanned} strings — ${hits.length} still show a caret\n`);
for (const h of hits.slice(0, 25)) {
  console.log(`${h.id} [${h.where}]`);
  console.log(`   IN : ${JSON.stringify(h.src)}`);
  console.log(`   OUT: ${JSON.stringify(h.out)}\n`);
}
