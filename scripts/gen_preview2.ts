import fs from 'node:fs';
import { renderQuestionText } from '../src/lib/mathrender';

const cases: [string, string][] = [
  ['math-009569', '16^{-1/2} superscript fraction'],
  ['math-009263', 'nested power fraction'],
  ['math-009264', 'log with nested sub→sup→frac'],
  ['math-009314', 'p^t / s^3'],
  ['math-027343', 'integral with limits'],
  ['math-009292', 'integral limits + sub after }'],
  ['chem-070304', 'chemistry charges Cl^- 2e^-'],
  ['chem-004067', 'NH4NO3 subscript'],
  ['chem-004276', 'C2H3Cl'],
  ['math-070170', '3x3 determinant matrix'],
  ['math-070189', 'pmatrix addition'],
  ['math-067245', 'binary operations (rewritten)'],
  ['phys-074561', 'F_net via text command'],
  ['math-070192', 'S_infinity'],
  ['phys-014266', 'lambda decay constant'],
  ['math-064274', 'sqrt frac'],
  ['math-056826', 'sqrt sum'],
  ['fren-075256', 'french blank'],
  ['igbo-073965', 'igbo quoted word'],
];

const files: Record<string, any[]> = {};
const getFile = (id: string) => {
  const prefix = id.split('-')[0];
  const map: Record<string, string> = {
    math: 'mathematics_questions.json', chem: 'chemistry_questions.json',
    phys: 'physics_questions.json', fren: 'french_questions.json',
    igbo: 'igbo_questions.json', agri: 'agric_questions.json',
    geog: 'geography_questions.json', econ: 'economics_questions.json',
  };
  const f = map[prefix];
  if (!files[f]) files[f] = JSON.parse(fs.readFileSync(`data/${f}`, 'utf8'));
  return files[f].find((q: any) => q.id === id);
};

let html = `<!doctype html><meta charset="utf-8"><style>
body{font:16px/1.6 system-ui,sans-serif;background:#f7f9fc;color:#131212;margin:0;padding:24px}
.card{background:#fff;border:1px solid #dfdede;border-radius:10px;padding:16px 20px;margin:0 0 16px}
h3{margin:0 0 6px;font-size:13px;color:#0b5cab;text-transform:uppercase;letter-spacing:.04em}
.q{margin:0 0 10px}
.opt{display:inline-block;margin:0 12px 6px 0}
.expl{color:#555;font-size:14px;border-top:1px dashed #e6e6e6;padding-top:8px;margin-top:8px}
.math{font-family:"Cambria Math",Georgia,serif}
.frac{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 .18em;line-height:1.1}
.frac-num{border-bottom:1px solid currentColor;padding:0 .25em}
.frac-den{padding:0 .25em}
.sqrt{display:inline-flex;align-items:flex-start}
.sqrt-sign{font-size:1.1em;margin-right:.05em}
.sqrt-body{border-top:1px solid currentColor;padding-left:.15em}
.matrix{display:inline-flex;align-items:center;vertical-align:middle}
.mx-b{font-size:2.2em;font-weight:300}
.mx-body{display:inline-flex;flex-direction:column;padding:0 .2em}
.mx-row{display:flex;gap:1.1em;justify-content:flex-end}
.em-target{text-decoration:underline;text-underline-offset:2px}
sup,sub{font-size:.72em;line-height:0}
</style><h1>Round 2 render check</h1>`;

for (const [id, note] of cases) {
  const q = getFile(id);
  if (!q) { html += `<div class="card"><h3>${id}</h3>NOT FOUND</div>`; continue; }
  html += `<div class="card"><h3>${id} — ${note}</h3>`;
  html += `<div class="q">${renderQuestionText(q.question || '')}</div>`;
  const opts = q.options || {};
  for (const [k, v] of Object.entries(opts)) html += `<span class="opt"><b>${k}.</b> ${renderQuestionText(v as string)}</span>`;
  if (q.explanation) html += `<div class="expl">${renderQuestionText(q.explanation)}</div>`;
  html += `</div>`;
}
fs.writeFileSync('/tmp/prev/round2.html', html);
console.log('wrote /tmp/prev/round2.html');
