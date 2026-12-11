const { JSDOM } = require('jsdom');
const path = require('path');
const fs = require('fs');
const DATA = path.join(__dirname, '..', '..', 'data');
const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(__dirname,'..','..','public','js','mathrender.js'),'utf8'));
const R = dom.window.MathRender;
const files = fs.readdirSync(DATA).filter(f=>f.endsWith('_questions.json'));
const found = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync('/home/user/aceutme/data/'+f,'utf8'));
  const arr = Array.isArray(d)?d:d.questions||[];
  for (const q of arr) {
    for (const [k, v] of Object.entries({ q: q.question, e: q.explanation, ...q.options })) {
      if (!v) continue;
      const html = R.render(v);
      const m = html.match(/\\[a-zA-Z]+|\$\$|\^\{|_\{/);
      if (m) found.push({ file: f, field: k, match: m[0], src: String(v).slice(0, 200) });
    }
  }
}
console.log('total leaking fields:', found.length);
const byPattern = {};
found.forEach(x => { byPattern[x.match] = (byPattern[x.match]||0)+1; });
console.log('\npatterns:', byPattern);
console.log('\n--- samples ---');
found.slice(0, 6).forEach(x => console.log('['+x.file+' '+x.field+'] match='+x.match+'\n   '+JSON.stringify(x.src)+'\n'));
