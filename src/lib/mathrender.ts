// @ts-nocheck — ported, battle-tested JS. Types would only add noise.

const MathRender = (() => {

const ENTITIES = {
  '&minus;': '−', '&plus;': '+', '&times;': '×', '&divide;': '÷', '&deg;': '°',
  '&ordm;': 'º', '&ordf;': 'ª', '&nbsp;': ' ', '&amp;': '&', '&lt;': '<',
  '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&le;': '≤',
  '&ge;': '≥', '&ne;': '≠', '&asymp;': '≈', '&infin;': '∞', '&pi;': 'π',
  '&alpha;': 'α', '&beta;': 'β', '&theta;': 'θ', '&micro;': 'µ', '&radic;': '√',
  '&sum;': '∑', '&int;': '∫', '&rarr;': '→', '&larr;': '←', '&frac12;': '½',
  '&frac14;': '¼', '&frac34;': '¾', '&sup2;': '²', '&sup3;': '³',
};
function decodeEntities(str) {
  return String(str)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&[a-zA-Z]+;/g, (m) => ENTITIES[m] ?? ENTITIES[m.toLowerCase()] ?? m);
}

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

/* ------------------------- LaTeX → HTML ------------------------- */

const SYMBOLS = {
  '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\epsilon': 'ε',
  '\\theta': 'θ', '\\lambda': 'λ', '\\mu': 'μ', '\\pi': 'π', '\\rho': 'ρ',
  '\\sigma': 'σ', '\\tau': 'τ', '\\phi': 'φ', '\\omega': 'ω', '\\Delta': 'Δ',
  '\\Omega': 'Ω', '\\Sigma': 'Σ', '\\infty': '∞', '\\times': '×', '\\div': '÷',
  '\\pm': '±', '\\mp': '∓', '\\cdot': '·', '\\le': '≤', '\\leq': '≤', '\\ge': '≥',
  '\\geq': '≥', '\\ne': '≠', '\\neq': '≠', '\\approx': '≈', '\\equiv': '≡',
  '\\to': '→', '\\rightarrow': '→', '\\leftarrow': '←', '\\Rightarrow': '⇒',
  '\\rightleftharpoons': '⇌', '\\leftharpoons': '⇌', '\\rightleftharpoonup': '⇀',
  '\\xrightarrow': '→', '\\longrightarrow': '→', '\\uparrow': '↑', '\\downarrow': '↓',
  '\\in': '∈', '\\notin': '∉', '\\subset': '⊂', '\\cup': '∪', '\\cap': '∩',
  '\\emptyset': '∅', '\\sum': '∑', '\\prod': '∏', '\\int': '∫', '\\partial': '∂',
  '\\therefore': '∴', '\\because': '∵', '\\angle': '∠', '\\perp': '⊥',
  '\\parallel': '∥', '\\circ': '°', '\\degree': '°', '\\prime': '′',
  '\\ldots': '…', '\\dots': '…', '\\quad': ' ', '\\qquad': '  ',
  '\\%': '%', '\\$': '$', '\\#': '#', '\\&': '&', '\\_': '_', '\\{': '{', '\\}': '}',
};

const TOKEN_RE = /\\frac|\\dfrac|\\tfrac|\\sqrt|\\text|\\mathrm/g;

/**
 * Split LaTeX into {type:'op', raw} and {type:'text', raw} tokens so that
 * HTML we generate for operators is never re-processed by later passes.
 */
function tokenise(s) {
  const tokens = [];
  let i = 0;
  let buf = '';
  const flushText = () => { if (buf) { tokens.push({ type: 'text', raw: buf }); buf = ''; } };

  let guard = 0;
  while (i < s.length && guard++ < 8000) {
    const rest = s.slice(i);
    const m = /^\\frac|^\\dfrac|^\\tfrac|^\\sqrt|^\\text|^\\mathrm/.exec(rest);
    if (m) {
      flushText();
      const cmd = m[0];
      let j = i + cmd.length;
      let extra = null;

      if (cmd === '\\sqrt' && s[j] === '[') {
        const close = s.indexOf(']', j);
        if (close !== -1) { extra = s.slice(j + 1, close); j = close + 1; }
      }
      while (s[j] === ' ') j++;

      const first = readGroup(s, j);
      let second = null;
      if (cmd.includes('frac')) {
        let k = first.next;
        while (s[k] === ' ') k++;
        second = readGroup(s, k);
      }

      tokens.push({ type: 'op', cmd, index: extra, args: [first.content, second ? second.content : null] });
      i = second ? second.next : first.next;
      continue;
    }
    buf += s[i];
    i++;
  }
  flushText();
  return tokens;
}

/** Same balanced-brace matcher, returns a marker string instead of HTML. */
function replaceBraceGroup(str, marker, build) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    if (str[i] === marker && str[i + 1] === '{') {
      let depth = 0;
      let end = -1;
      for (let j = i + 1; j < str.length; j++) {
        if (str[j] === '{') depth += 1;
        else if (str[j] === '}') { depth -= 1; if (depth === 0) { end = j; break; } }
      }
      if (end !== -1) { out += build(str.slice(i + 2, end)); i = end + 1; continue; }
    }
    out += str[i];
    i += 1;
  }
  return out;
}

/**
 * Replace `X{ ... }` with balanced-brace matching, so nested groups like
 * ^{&minus;\frac{1}{3}} are captured whole instead of stopping at the first }.
 */
function replaceScript(str, marker, build) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    if (str[i] === marker && str[i + 1] === '{') {
      let depth = 0;
      let end = -1;
      for (let j = i + 1; j < str.length; j++) {
        if (str[j] === '{') depth++;
        else if (str[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
      }
      if (end !== -1) {
        out += build(str.slice(i + 2, end));
        i = end + 1;
        continue;
      }
    }
    out += str[i];
    i++;
  }
  return out;
}

/**
 * Convert one text token. Order matters: escape FIRST, then build
 * sup/sub HTML from the escaped string so nothing is double-escaped.
 */
function textToHtml(raw) {
  let t = decodeEntities(raw)
    // Word boundary is essential: without it this also eats the 'right' inside
    // \rightarrow and \rightleftharpoons, leaving a bare 'arrow' for students.
    .replace(/\\(left|right|displaystyle|textstyle|limits|nolimits)(?![a-zA-Z])/g, '')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\\,/g, ' ')
    .replace(/~/g, ' ');

  // ^{...} and _{...} may contain nested \frac / \sqrt — render recursively
  // '^\circ' (no braces) is a degree sign, not a superscripted command.
  t = t.replace(/\^\s*\\circ/g, '^{\\circ}');
  // ^{...} and _{...} may contain nested \frac / \sqrt — render recursively
  t = t.replace(/\\?\^\{/g, '^{').replace(/\\?_\{/g, '_{');
  // inner maths is already wrapped in <span class="math"> — drop that
  // outer wrapper so the <sup>/<sub> contain bare inline markup
  const innerHtml = (tex) => texToHtml(tex).replace(/^<span class="math">([\s\S]*)<\/span>$/, '$1');
  t = replaceScript(t, '^', (inner) => `\u0001SUP${innerHtml(inner)}\u0001`);
  t = replaceScript(t, '_', (inner) => `\u0002SUB${innerHtml(inner)}\u0002`);

  t = symbolise(t);            // \alpha → α (safe on raw text)
  t = t.replace(/[{}]/g, '');  // leftover grouping braces

  // Escape only the RAW text; script bodies (between \u0001 / \u0002
  // markers) are already safe HTML and must survive untouched.
  t = t.split(/([\u0001\u0002])/).map((seg) =>
    seg === '\u0001' || seg === '\u0002' ? seg : esc(seg)
  ).join('');

  // A bare sign is the most common superscript in these papers — H^+, OH^-,
  // 10^-11. The \w class alone never matched it, so '^+' stayed literal.
  t = t.replace(/\^([+\-\u2212])/g, (_, g) => `<sup>${g === '-' ? '\u2212' : g}</sup>`);
  t = t.replace(/\^([\w.]+)/g, (_, g) => `<sup>${g}</sup>`);
  t = t.replace(/_([\w.]+)/g, (_, g) => `<sub>${g}</sub>`);

  // restore recursive sup/sub content (markers survived escaping as ESC chars)
  t = t.replace(/\u0001SUP([\s\S]*?)\u0001/g, (_, inner) => `<sup>${inner}</sup>`);
  t = t.replace(/\u0002SUB([\s\S]*?)\u0002/g, (_, inner) => `<sub>${inner}</sub>`);

  // spacing around operators — never touch the tags we just created
  t = t.split(/(<sup>[\s\S]*?<\/sup>|<sub>[\s\S]*?<\/sub>)/).map((seg) => {
    if (seg.startsWith('<sup') || seg.startsWith('<sub')) return seg;
    // Do not put a space between a leading sign and its number: '-11'
    // inside a superscript means negative eleven, not "minus, eleven".
    return seg.replace(/([=+\-\u2212])(?!\d)/g, ' $1 ');
  }).join('');
  t = t.replace(/\s{2,}/g, ' ');
  return t;
}

function renderMatrix(tex) {
  // \begin{bmatrix} 1 & 2 \\ 3 & 5 \end{bmatrix}
  const m = String(tex).match(/\\begin\{(b|p|v)?matrix\}([\s\S]*?)\\end\{(b|p|v)?matrix\}/);
  if (!m) return null;
  const rows = m[2].split(/\\\\/).map((r) => r.trim()).filter(Boolean);
  const cells = rows.map((r) => r.split('&').map((c) => texToHtml(c.trim())));
  const bracket = m[1] === 'p' ? ['(', ')'] : m[1] === 'v' ? ['|', '|'] : ['[', ']'];
  const body = cells.map((r) => `<span class="mx-row">${r.map((c) => `<span class="mx-cell">${c}</span>`).join('')}</span>`).join('');
  return `<span class="matrix"><span class="mx-b">${bracket[0]}</span><span class="mx-body">${body}</span><span class="mx-b">${bracket[1]}</span></span>`;
}

/**
 * Repair pseudo-LaTeX that was never converted when the question was scraped.
 *
 * Real examples from the bank:
 *   "4x^{3} - 2 - ^{2}/_{x^{3}}"
 * The reference was floated above a subscript, and the two collided into
 * unreadable mush on screen. A fraction written as ^{a}/_{b} is unambiguous,
 * so it is rebuilt as a proper \\frac — this must happen BEFORE tokenising,
 * otherwise the inserted command is never seen by the tokeniser.
 */
function repairPseudoLatex(input) {
  let t = String(input);

  const readBrace = (str, openIdx) => {
    let depth = 0;
    for (let i = openIdx; i < str.length; i++) {
      if (str[i] === '{') depth++;
      else if (str[i] === '}') {
        depth--;
        if (depth === 0) return [str.slice(openIdx + 1, i), i + 1];
      }
    }
    return [null, str.length];
  };

  let out = '';
  let i = 0;
  while (i < t.length) {
    if (t[i] === '^' && t[i + 1] === '{') {
      const [num, afterNum] = readBrace(t, i + 1);
      if (num !== null) {
        let j = afterNum;
        while (j < t.length && t[j] === ' ') j++;
        if (t[j] === '/') {
          j++;
          while (j < t.length && t[j] === ' ') j++;
          if (t[j] === '_' && t[j + 1] === '{') {
            const [den, afterDen] = readBrace(t, j + 1);
            if (den !== null) {
              out += `\\frac{${num}}{${den}}`;
              i = afterDen;
              continue;
            }
          } else if (t[j] === '_' && /[A-Za-z0-9]/.test(t[j + 1] || '')) {
            out += `\\frac{${num}}{${t[j + 1]}}`;
            i = j + 2;
            continue;
          }
        }
      }
    }
    out += t[i];
    i++;
  }
  t = out;

  // unbraced variants
  t = t.replace(/\^([A-Za-z0-9]+)\s*\/\s*_\{([^{}]+)\}/g, (_, n, d) => `\\frac{${n}}{${d}}`);
  t = t.replace(/\^\{([^{}]+)\}\s*\/\s*_([A-Za-z0-9]+)/g, (_, n, d) => `\\frac{${n}}{${d}}`);
  // "1/x2" → "1/x^{2}"
  t = t.replace(/\/x([23])\b/g, '/x^{$1}');
  return t;
}

function texToHtml(tex) {
  const decoded = decodeEntities(repairPseudoLatex(String(tex)));
  const mat = renderMatrix(decoded);
  if (mat) return `<span class="math">${mat}</span>`;
  const tokens = tokenise(decoded);
  const out = tokens.map((tk) => {
    if (tk.type === 'text') return textToHtml(tk.raw);
    if (tk.cmd.includes('frac')) {
      return `<span class="frac"><span class="frac-num">${texToHtml(tk.args[0])}</span>` +
             `<span class="frac-den">${texToHtml(tk.args[1] || '')}</span></span>`;
    }
    if (tk.cmd === '\\sqrt') {
      const idx = tk.index ? `<span class="sqrt-index">${texToHtml(tk.index)}</span>` : '';
      return `<span class="sqrt">${idx}<span class="sqrt-sign">√</span>` +
             `<span class="sqrt-body">${texToHtml(tk.args[0])}</span></span>`;
    }
    // \text / \mathrm — fix any ^{} / _{} inside, but keep it upright
    return `<span class="math-text">${textToHtml(tk.args[0] || '')}</span>`;
  }).join('');
  return `<span class="math">${out.trim()}</span>`;
}

function symbolise(s) {
  let out = s;
  for (const [cmd, ch] of Object.entries(SYMBOLS)) {
    out = out.split(cmd).join(ch);
  }
  // leftovers: \command → command (never show raw backslashes to students)
  out = out.replace(/\\([a-zA-Z]+)/g, (_, name) => name);
  return out;
}

/** Read a balanced {…} group starting at index i. */
function readGroup(s, i) {
  if (s[i] !== '{') return { content: s[i] || '', next: i + 1 };
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '{') depth++;
    else if (s[j] === '}') {
      depth--;
      if (depth === 0) return { content: s.slice(i + 1, j), next: j + 1 };
    }
  }
  return { content: s.slice(i + 1), next: s.length };
}

/* ---------------------- plain-text formatting -------------------- */
/**
 * Formats non-LaTeX text that still contains ^ and _ markers
 * (e.g. "100^{o}C", "H_{2}O") and keeps newlines.
 */
/* ---------------------- emphasis (underline / italic) ---------------------- */

/**
 * JAMB English papers mark the words being asked about. "Choose the option
 * nearest in meaning to the word in italics" is unanswerable if the word is not
 * visibly set apart — the student cannot tell which word the question is about.
 *
 * Source data arrives with the marking stripped, so the target has to be
 * recovered from the sentence. Three markers are supported:
 *
 *   __text__   underline   (what the cleaned data uses)
 *   *text*     italic
 *   **text**   bold
 *
 * `formatPlain` escapes everything, so this runs afterwards on the escaped
 * string and only ever emits tags it created itself.
 */
const EMPHASIS = [
  [/\*\*([^*\n]+?)\*\*/g, 'b'],   // bold first: ** before *
  [/__([^_\n]+?)__/g, 'u'],          // underline
  [/\*([^*\n]+?)\*/g, 'i'],         // italic
];

function applyEmphasis(html) {
  let out = html;
  for (const [re, tag] of EMPHASIS) {
    out = out.replace(re, (_, inner) => {
      // The opening/closing marks sit outside the capture, so they must be
      // consumed here — otherwise "__remain__" renders with its underscores
      // still visible underneath the underline.
      if (tag === 'u') return `<u class="em-target">${inner}</u>`;
      if (tag === 'i') return `<i class="em-target">${inner}</i>`;
      return `<b>${inner}</b>`;
    });
  }
  return out;
}

function formatPlain(text) {
  // Options and prose go through here, not texToHtml — so the pseudo-LaTeX
  // repair has to run on this path too, or fraction references stay garbled.
  let s = decodeEntities(repairPseudoLatex(text));

  // superscript/subscript groups may contain \frac or \sqrt → balanced capture
  const stash = [];
  const keep = (html) => { stash.push(html); return `\u0003${stash.length - 1}\u0003`; };
  const mk = (inner) => /\\/.test(inner) ? texToHtml(inner) : esc(symbolise(inner));

  // A `\\frac{}{}` produced by the repair above must be typeset, not escaped
  // as literal braces. Swap each one for its rendered HTML before the
  // generic brace-group pass runs.
  s = s.replace(/\\frac\{([^{}]*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g,
    (_, a, b) => keep(`<span class="frac"><span class="frac-num">${texToHtml(a)}</span>` +
                      `<span class="frac-den">${texToHtml(b)}</span></span>`));
  s = replaceBraceGroup(s, '^', (inner) => `${keep(mk(inner))}^`);
  s = replaceBraceGroup(s, '_', (inner) => `${keep(mk(inner))}_`);

  // sweep stray TeX delimiters/commands left in plain prose
  s = s
    .replace(/\\\)/g, '')                       // dangling \)
    .replace(/\\\(/g, '')                       // dangling \(
    .replace(/\\,|\\;|\\!/g, ' ')              // spacing commands
    .replace(/\\(?:mathrm|text)\s*\{([^{}]*)\}/g, '$1') // \text{X} → X
    .replace(/\\[a-zA-Z]+/g, '');              // orphaned commands

  // escape the remaining literal text first (tokens are safe ASCII)
  s = esc(s);

  // then substitute the tokens with real <sup>/<sub> containing the stashed HTML
  s = s.replace(/\u0003(\d+)\u0003\^/g, (_, i) => `<sup>${stash[Number(i)]}</sup>`);
  s = s.replace(/\u0003(\d+)\u0003_/g, (_, i) => `<sub>${stash[Number(i)]}</sub>`);
  // a bare stash is a fraction produced by the repair pass — it has no
  // trailing ^/_ marker, so restore it on its own
  s = s.replace(/\u0003(\d+)\u0003/g, (_, i) => stash[Number(i)]);

  s = s.replace(/\^(?!<sup)([\w.]+)/g, '<sup>$1</sup>');
  // Order matters here, and getting it wrong breaks two different features:
  //   1. emphasis first, so __word__ is still intact when its regex runs;
  //   2. then protect runs of 2+ underscores — those are fill-in-the-gap
  //      blanks, and the subscript rule below would otherwise shrink a
  //      '_____' into a floating dash and make the question unreadable;
  //   3. then the subscript rule, which can no longer see either one.
  s = applyEmphasis(s);
  s = s.replace(/_{2,}/g, '\u0004');
  s = s.replace(/_([\w.]+)(?!<\/sup>)/g, '<sub>$1</sub>');
  s = s.replace(/\u0004/g, '____');
  s = s.replace(/\n/g, '<br>');
  return s;
}

/* -------------------------- public API -------------------------- */

/** Render question/explanation text → safe HTML string. */
/**
 * Does this display-math body look like real LaTeX rather than a
 * currency amount such as "$$36"?  Requires a TeX command or a
 * grouping/script construct — plain numbers are money, not maths.
 */
const looksLikeTex = (body) => /\\[a-zA-Z]+|[\^_{}]/.test(body);

/** Clean up stray delimiters that survive from malformed source markup. */
const tidyTex = (body) =>
  String(body)
    .replace(/\\\)/g, '')          // unmatched \)
    .replace(/\\(?=[^a-zA-Z0-9(])/g, '') // lone backslash before punctuation/space
    .replace(/,([a-zA-Z]+[_^])/g, ' $1')
    .trim();

function render(text) {
  if (!text) return '';
  const parts = String(text).split(/(\$\$[\s\S]*?\$\$)/g);
  return parts
    .map((part) => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const body = part.slice(2, -2);
        // real LaTeX → typeset it; otherwise it's money like $$36 → show "36"
        return looksLikeTex(body) ? texToHtml(tidyTex(body)) : formatPlain(body);
      }
      // stray delimiters left over from odd source markup
      return formatPlain(part.replace(/\$\$/g, ''));
    })
    .join('');
}

/** Image with click-to-zoom lightbox. */
function imageTag(url, alt = 'Diagram for this question') {
  if (!url) return '';
  return `
    <figure class="q-figure">
      <img src="${esc(url)}" alt="${esc(alt)}" loading="lazy"
           onerror="this.closest('figure').classList.add('img-broken')">
      <figcaption>Tap the diagram to enlarge</figcaption>
    </figure>`;
}

function installLightbox() {
  if (window.__aceLightbox) return;
  window.__aceLightbox = true;
  document.addEventListener('click', (e) => {
    const img = e.target.closest('.q-figure img');
    if (!img) return;
    const overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.innerHTML = `<img src="${img.src}" alt="${esc(img.alt)}"><button class="lightbox-close" aria-label="Close">✕</button>`;
    overlay.addEventListener('click', () => overlay.remove());
    document.body.appendChild(overlay);
  });
}


  return { render, texToHtml, imageTag, formatPlain, installLightbox, esc };
})();

export const renderQuestionText = MathRender.render;
export const texToHtml = MathRender.texToHtml;
export const formatPlain = MathRender.formatPlain;
export const imageTag = MathRender.imageTag;
export const installLightbox = MathRender.installLightbox;
export const escapeHtml = MathRender.esc;
