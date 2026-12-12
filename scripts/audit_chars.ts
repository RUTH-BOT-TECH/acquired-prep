/**
 * Rendered-output sweep for characters that should never reach a student:
 * '^', '_' (when not part of a fill-in blank), '$', '\', plus leftover
 * TeX words. Complements audit_caret.ts (caret only) and audit2.ts (glyphs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderQuestionText } from '../src/lib/mathrender';

const dir = path.join(process.cwd(), 'data');
let scanned = 0;
const hits: { file: string; id: string; field: string; ch: string; ctx: string }[] = [];

const strip = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  let data: any;
  try { data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
  if (!Array.isArray(data)) continue;
  for (const q of data) {
    const fields: [string, unknown][] = [['question', q.question], ['explanation', q.explanation]];
    const o = q.options;
    if (Array.isArray(o)) o.forEach((v, i) => fields.push([`option${i}`, v]));
    else if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => fields.push([`option${k}`, v]));
    for (const [field, raw] of fields) {
      if (typeof raw !== 'string' || !raw) continue;
      scanned++;
      const out = strip(renderQuestionText(raw));
      // fill-in blanks are legitimate underscores
      const checks: [string, RegExp][] = [
        ['^', /\^/],
        ['_', /_(?!_)/],
        ['$', /\$/],
        ['\\', /\\/],
        // Only flag TeX words that cannot be ordinary English: a backslash,
        // or a command glued to a digit/sign. 'the right one' must not trip it.
        ['texword', /\\(frac|sqrt|times|circ|theta|alpha|beta|pi|int)|\b(frac|sqrt)\s*[({]/i],
      ];
      for (const [ch, re] of checks) {
        if (!re.test(out)) continue;
        // a lone underscore between long runs is a blank line, not a bug
        if (ch === '_') {
          const cleaned = out.replace(/_{2,}/g, '');
          if (!/_(?!_)/.test(cleaned)) continue;
        }
        const m = out.match(re)!;
        const i = m.index ?? 0;
        const ctx = out.slice(Math.max(0, i - 45), i + 45).replace(/\n/g, ' ');
        hits.push({ file: f, id: q.id ?? '?', field, ch, ctx });
        break;
      }
    }
  }
}

console.log(`scanned ${scanned} strings — ${hits.length} flagged\n`);
const byKind: Record<string, typeof hits> = {};
for (const h of hits) (byKind[h.ch] ||= []).push(h);
console.log('by kind:', Object.entries(byKind).map(([k, v]) => `${k}=${v.length}`).join('  '), '\n');
for (const [kind, list] of Object.entries(byKind)) {
  console.log(`--- ${kind} (${list.length}) ---`);
  for (const h of list.slice(0, 12)) console.log(`${h.id} [${h.field}]  ${h.ctx}`);
  if (list.length > 12) console.log(`  ... ${list.length - 12} more`);
  console.log('');
}
