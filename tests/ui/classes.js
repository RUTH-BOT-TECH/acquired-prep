/** Audit: every design-system class used by pages must exist in app.css. */
const path = require('path');
const fs = require('fs');
const PUBLIC = path.join(__dirname, '..', '..', 'public');
const css = fs.readFileSync(path.join(__dirname,'..','..','public','css','app.css'), 'utf8');
const defined = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));

// inline <style> blocks also count as "defined"
const files = fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.html'));
const localDefs = new Set();
const usage = new Map();

for (const f of files) {
  const html = fs.readFileSync(path.join(PUBLIC, f), 'utf8');
  // collect classes defined inside the page's own <style>
  for (const block of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
    for (const m of block[1].matchAll(/\.([a-zA-Z][\w-]*)/g)) localDefs.add(m[1]);
  }
  // collect classes actually used in markup + template strings
  const body = html.replace(/<style>[\s\S]*?<\/style>/g, '');
  for (const m of body.matchAll(/class="([^"]+)"/g)) {
    for (const c of m[1].split(/\s+/)) {
      if (!c || /\$\{|[{}]/.test(c)) continue;
      usage.set(c, (usage.get(c) || new Set()).add(f));
    }
  }
}

const missing = [];
for (const [cls, where] of usage) {
  if (!defined.has(cls) && !localDefs.has(cls)) missing.push([cls, [...where].join(',')]);
}

console.log('classes used:', usage.size, '| defined in app.css:', defined.size, '| page-local:', localDefs.size);
if (missing.length) {
  console.log('\nUNSTYLED CLASSES (' + missing.length + '):');
  missing.sort((a, b) => a[0].localeCompare(b[0])).forEach(([c, w]) => console.log(`  .${c.padEnd(22)} used in ${w}`));
} else {
  console.log('\n✓ every class used by the pages has styles');
}
