/**
 * Full-bank render audit — every subject, every question, rendered through the
 * real renderer and inspected for output a candidate cannot read.
 *
 * The previous audits tested the data. This one tests what the STUDENT SEES.
 *
 *   node scripts/audit-full.mjs [--verbose]
 */
import { renderQuestionText as render } from '/tmp/mr_audit.mjs';
import fs from 'node:fs';
import path from 'node:path';

/* The renderer emits escaped HTML on purpose — `&amp;` in the OUTPUT is the
 * character '&' on SCREEN, not a bug. Judging findings against raw output
 * produced 1,612 false "htmlEntity" alarms. Every check below therefore runs on
 * the string a student would actually see, after tags and entities are
 * resolved. */
const visible = (html) =>
  String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');

const DATA = 'data';
const VERBOSE = process.argv.includes('--verbose');

const files = fs.readdirSync(DATA).filter((f) => f.endsWith('_questions.json'));

const checks = {
  rawLatex: {
    hit: (out) => /\\[a-zA-Z]{2,}\{|\\[a-zA-Z]{2,}\b/.test(out),
    why: 'LaTeX command survived to the screen',
    ex: (out) => (out.match(/\\[a-zA-Z]{2,}[^{ ]*/) || [''])[0],
  },
  rawMathSymbols: {
    hit: (out) => /\$[^$]{1,40}\$/.test(out),
    why: 'unrendered $…$ math',
    ex: (out) => (out.match(/\$[^$]{1,40}\$/) || [''])[0],
  },
  htmlEntity: {
    hit: (out) => /&(?:amp|lt|gt|quot|frac\d\d|nbsp|frac12|frac14|frac34|deg|times|divide|plusmn|micro|alpha|beta|pi|theta|sqrt|sum|int|ne|le|ge|infin|rightarrow|leftarrow|ndash|mdash|hellip|rsquo|lsquo|ldquo|rdquo|sup\d|sub\d);/.test(out),
    why: 'HTML entity shown as literal text',
    ex: (out) => (out.match(/&[a-z]+\d*;/) || [''])[0],
  },
  /* A trailing run of underscores is a printed BLANK TO FILL, not broken
   * markup — "...is posted to a __" is exactly how the paper prints it. And
   * `||` in a Music option is a double barline, not a table. Both were
   * reported as failures until checked against the rows; neither is a bug.
   * What IS a bug is emphasis markup whose value never resolved, which shows
   * as a long run of underscores over words, or doubled asterisks. */
  strayMarkup: {
    hit: (out) => /\*\*[^*\n]+\*\*/.test(out) || /_{3,}[A-Za-z]/.test(out),
    why: 'emphasis markup shown as literal text',
    ex: (out) => (out.match(/\*\*[^*\n]{1,20}\*\*|_{3,}[A-Za-z]{1,12}/) || [''])[0],
  },
  emptyTag: {
    hit: (out) => /<(sub|sup|i|u|em|b)>(\s|&nbsp;)*<\/\1>/.test(out),
    why: 'empty formatting tag',
    ex: (out) => (out.match(/<(sub|sup|i|u|em|b)>\s*<\/\1>/) || [''])[0],
  },
  brokenMatrix: {
    hit: (out) => /\\begin\{|\\end\{|&amp;.*&amp;/.test(out),
    why: 'matrix/LaTeX environment not rendered',
    ex: (out) => (out.match(/\\begin\{[a-z]+\}|\\end\{[a-z]+\}/) || [''])[0],
  },
  unrenderedFraction: {
    hit: (out) => /\\?frac\s*\{|\bfrac\{/.test(out),
    why: 'fraction not rendered',
    ex: (out) => (out.match(/\\?frac\{[^}]*\}\{[^}]*\}/) || [''])[0],
  },
  doubleSpaceInMath: {
    hit: () => false,
    why: '—',
    ex: () => '',
  },
  /* Narrow on purpose. "null" and "undefined" are ordinary English words and
   * appear legitimately: engl-070069 tests the phrase "null and void", and an
   * explanation reads "uncertain or undefined". A bare-word match reported both
   * as leaked placeholders. Only sentinel SHAPES count: a value standing alone,
   * or the classic [object Object]. */
  /* A bare "undefined" in an OPTION is a legitimate distractor word — two
   * antonym items offer it as the opposite of "concrete"/"far-fetched". A
   * leaked value would have to be the whole QUESTION or EXPLANATION, because
   * the harvester already rejects blank options. So the sentinel is only
   * suspicious in those two fields, which the caller signals by `where`. */
  placeholder: {
    hit: (out, where) =>
      /\[object Object\]/.test(out) ||
      (!where.startsWith('option') && /^\s*(undefined|null|NaN)\s*$/.test(out)),
    why: 'placeholder leaked into text',
    ex: (out) => (out.match(/\[object Object\]|^\s*(undefined|null|NaN)\s*$/) || [''])[0],
  },
  strayBackslash: {
    hit: (out) => /(^|[\s(])\\[^a-zA-Z\s]/.test(out),
    why: 'lone backslash',
    ex: (out) => out.slice(Math.max(0, out.search(/(^|[\s(])\\[^a-zA-Z\s]/) - 10), 40),
  },
  unbalancedTag: {
    hit: (out) => {
      const open = (out.match(/<(sub|sup|i|u|em|b)>/g) || []).length;
      const close = (out.match(/<\/(sub|sup|i|u|em|b)>/g) || []).length;
      return open !== close;
    },
    why: 'unclosed formatting tag',
    ex: (out) => '',
  },
};

const findings = [];
const bySubject = {};
let totalRows = 0;
let totalQuestions = 0;

for (const file of files.sort()) {
  const raw = JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.questions || raw;
  const subject = rows[0]?.subject || file.replace('_questions.json', '');

  for (const row of rows) {
    totalRows++;
    const fields = [
      ['question', row.question],
      ['option', ...Object.values(row.options || {})],
      ['explanation', row.explanation],
    ];

    // options is a map — normalise to a flat list of [label, text]
    const parts = [['question', row.question]];
    for (const [k, v] of Object.entries(row.options || {})) parts.push(['option ' + k, v]);
    if (row.explanation) parts.push(['explanation', row.explanation]);

    for (const [where, text] of parts) {
      if (!text) continue;
      let out;
      try {
        out = render(String(text));
      } catch (e) {
        findings.push({ subject, id: row.id, check: 'render-threw', where, ex: e.message.slice(0, 60) });
        continue;
      }
      // strip tags to look for leftovers that only exist as visible text
      for (const [name, c] of Object.entries(checks)) {
        if (name === 'doubleSpaceInMath') continue;
        if (c.hit(visible(out), where)) {
          findings.push({ subject, id: row.id, check: name, where, why: c.why, ex: c.ex(visible(out)) });
        }
      }
    }
    totalQuestions++;
  }
}

// tally
const tally = {};
for (const f of findings) {
  const key = `${f.check}`;
  tally[key] = (tally[key] || 0) + 1;
  bySubject[f.subject] = (bySubject[f.subject] || 0) + 1;
}

console.log(`\n  rows rendered : ${totalQuestions}`);
console.log(`  findings      : ${findings.length}\n`);

console.log('  by check:');
for (const [k, v] of Object.entries(tally).sort((a, b) => b[1] - a[1])) {
  console.log(`    ${String(v).padStart(5)}  ${k}  (${checks[k]?.why || ''})`);
}

console.log('\n  by subject:');
for (const [s, v] of Object.entries(bySubject).sort((a, b) => b[1] - a[1])) {
  console.log(`    ${String(v).padStart(5)}  ${s}`);
}

if (VERBOSE) {
  console.log('\n  samples:');
  const seen = new Set();
  for (const f of findings) {
    const key = f.check;
    if (seen.has(key) && seen.size > 2) continue;
    seen.add(key);
    if (findings.filter((x) => x.check === key).indexOf(f) > 2) continue;
    console.log(`\n   [${f.check}] ${f.id} (${f.subject}) in ${f.where}`);
    console.log(`     → ${JSON.stringify(f.ex)}`);
  }
}

// dump the worst offenders to a file for fixing
fs.writeFileSync('/tmp/full-audit.json', JSON.stringify(findings, null, 1));
console.log('\n  full findings → /tmp/full-audit.json\n');
