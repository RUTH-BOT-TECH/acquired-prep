import { renderQuestionText } from '../src/lib/mathrender';
import fs from 'node:fs';

const ids = ['phys-070486','phys-060776','chem-074394','chem-070245','phys-074358'];
const qs = [];
for (const subj of ['physics','chemistry']) {
  const d = JSON.parse(fs.readFileSync(`data/${subj}_questions.json`,'utf8'));
  for (const q of d) if (ids.includes(q.id)) qs.push(q);
}
const rows = qs.map(q => `
<div class="q">
  <div class="id">${q.id}${q.image ? ' · has image' : ''}</div>
  ${q.image ? `<img src=".${q.image}" alt="">` : ''}
  <div class="qt">${renderQuestionText(q.question)}</div>
  ${Object.entries(q.options).map(([k,v])=>`<div class="opt"><b>${k})</b> ${renderQuestionText(v)}</div>`).join('')}
</div>`).join('');

const html = `<!doctype html><html><head><meta charset="utf-8">
<style>
body{font:16px/1.6 system-ui,-apple-system,sans-serif;padding:18px;max-width:560px;margin:0 auto}
.q{margin-bottom:30px;padding-bottom:20px;border-bottom:1px solid #ddd}
.id{color:#888;font-size:11px;margin-bottom:6px}
.qt{margin-bottom:10px}
.opt{margin:5px 0}
img{max-width:100%;border-radius:8px;margin:8px 0;display:block}
sup{font-size:.72em;vertical-align:super}sub{font-size:.72em;vertical-align:sub}
.frac{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;font-size:.9em}
.frac-num{border-bottom:1px solid currentColor;padding:0 3px}
.frac-den{padding:0 3px}
</style></head><body>${rows}</body></html>`;
fs.writeFileSync('/home/user/shots/render-check.html', html);
console.log('wrote preview with', qs.length, 'questions');
