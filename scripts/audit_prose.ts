/**
 * Prose-level defects in rendered question text: doubled punctuation, missing
 * spaces, stray brackets, all-caps function names and doubled words.
 * These are visible to a student even when every glyph renders correctly.
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderQuestionText } from '../src/lib/mathrender';

const strip = (h: string) =>
  h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
   .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
   .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');

const RULES: [string, RegExp][] = [
  ['double punct', /[.,;:]{2,}|\.\s*,/],
  ['space before punct', /\s+[.,;:](?!\d)/],
  ['missing space', /[a-z]{2}[,.;][A-Za-z]/],
  ['closing bracket', /[)\]][a-z]/],
  ['uppercase fn', /\b(Tan|Cos|Sin|Log|Ln|Sec|Cosec|Cot)\b/],
  ['doubled word', /\b(\w{3,})\s+\1\b/i],
  ['bare equals', /=\s*[.,;:]/],
];

let scanned = 0;
const hits: Record<string, string[]> = {};
const dir = path.join(process.cwd(), 'data');

for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  let data: any;
  try { data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
  if (!Array.isArray(data)) continue;
  for (const q of data) {
    const fields: [string, unknown][] = [['q', q.question], ['e', q.explanation]];
    const o = q.options;
    if (Array.isArray(o)) o.forEach((v, i) => fields.push([`o${i}`, v]));
    else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => fields.push([`o${k}`, v]));
    for (const [field, raw] of fields) {
      if (typeof raw !== 'string' || !raw) continue;
      scanned++;
      const out = strip(renderQuestionText(raw));
      for (const [name, re] of RULES) {
        const m = out.match(re);
        if (!m) continue;
        const i = m.index ?? 0;
        (hits[name] ||= []).push(`${q.id}[${field}] …${out.slice(Math.max(0, i - 35), i + 35).replace(/\n/g, ' ')}…`);
        break;
      }
    }
  }
}

console.log(`scanned ${scanned} strings`);
for (const [name, list] of Object.entries(hits)) {
  console.log(`\n--- ${name} (${list.length}) ---`);
  for (const h of list.slice(0, 10)) console.log('  ' + h);
  if (list.length > 10) console.log(`  … ${list.length - 10} more`);
}
