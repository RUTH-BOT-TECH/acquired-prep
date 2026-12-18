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
  '&there4;': '∴', '&therefor;': '∴', '&ang;': '∠', '&perp;': '⊥',
  '&Delta;': 'Δ', '&mu;': 'μ', '&Omega;': 'Ω', '&sup1;': '¹', '&micro;': 'µ',
  /* Accented Latin. These are not decoration: in Yoruba ì / ò / á are TONE
   * MARKS that change the word, and French and Portuguese depend on them
   * equally. 56 entity names were missing from this map, most of them vowels
   * with accents, so a Yoruba candidate was reading
   *     "&Egrave;wo n&iacute;n&uacute; àwọn ọ̀rọ̀"
   * where the paper says
   *     "Èwo nínú àwọn ọ̀rọ̀"
   * — an unreadable question in the subject with the most of them (567). */
  '&iacute;': 'í', '&igrave;': 'ì', '&icirc;': 'î', '&iuml;': 'ï',
  '&aacute;': 'á', '&agrave;': 'à', '&acirc;': 'â', '&atilde;': 'ã', '&auml;': 'ä',
  '&uacute;': 'ú', '&ugrave;': 'ù', '&ucirc;': 'û', '&uuml;': 'ü',
  '&oacute;': 'ó', '&ograve;': 'ò', '&ocirc;': 'ô', '&otilde;': 'õ', '&ouml;': 'ö',
  '&eacute;': 'é', '&egrave;': 'è', '&ecirc;': 'ê', '&euml;': 'ë',
  '&ntilde;': 'ñ', '&ccedil;': 'ç', '&yacute;': 'ý', '&yuml;': 'ÿ',
  '&aelig;': 'æ', '&oslash;': 'ø', '&thorn;': 'þ', '&eth;': 'ð', '&szlig;': 'ß',
  '&oeelig;': 'œ', '&oelig;': 'œ',
  '&Iacute;': 'Í', '&Igrave;': 'Ì', '&Icirc;': 'Î', '&Iuml;': 'Ï',
  '&Aacute;': 'Á', '&Agrave;': 'À', '&Acirc;': 'Â', '&Atilde;': 'Ã', '&Auml;': 'Ä',
  '&Uacute;': 'Ú', '&Ugrave;': 'Ù', '&Ucirc;': 'Û', '&Uuml;': 'Ü',
  '&Oacute;': 'Ó', '&Ograve;': 'Ò', '&Ocirc;': 'Ô', '&Otilde;': 'Õ', '&Ouml;': 'Ö',
  '&Eacute;': 'É', '&Egrave;': 'È', '&Ecirc;': 'Ê', '&Euml;': 'Ë',
  '&Ntilde;': 'Ñ', '&Ccedil;': 'Ç', '&Yacute;': 'Ý', '&OElig;': 'Œ',
  '&Oslash;': 'Ø', '&Aring;': 'Å', '&aring;': 'å',
  /* Greek and maths that also turned up in the bank. */
  '&chi;': 'χ', '&rho;': 'ρ', '&epsilon;': 'ε', '&omicron;': 'ο', '&Phi;': 'Φ',
  '&prop;': '∝', '&equiv;': '≡', '&cong;': '≅', '&oplus;': '⊕', '&otimes;': '⊗',
  '&sdot;': '⋅', '&forall;': '∀', '&prime;': '′', '&darr;': '↓', '&hArr;': '⇔',
  '&middot;': '·', '&bull;': '•', '&cent;': '¢', '&shy;': '',
};
function decodeEntities(str) {
  return String(str)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    // Entity names may contain digits (&there4;, &frac12;) — the old
    // [a-zA-Z]+ pattern silently skipped those and students saw the raw
    // '&there4;' in the explanation text.
    .replace(/&[a-zA-Z][a-zA-Z0-9]*;/g, (m) => ENTITIES[m] ?? ENTITIES[m.toLowerCase()] ?? m);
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
      // capture the pending text BEFORE flushing — flushText() clears buf,
      // and we need to know whether a script group was left open ('F_{').
      const pendingText = buf;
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

      // 'F_{\text{net}}' arrives as tokens ['F_{', '\text{net}']. Mark the
      // text token so the join below can attach it to the script before it,
      // instead of printing the underscore raw.
      // The group may already hold symbols — '^{&minus;\frac{1}{3}}' leaves
      // '^{&minus;' in the pending text — so keep whatever precedes the command
      // and put it inside the same <sup>/<sub>.
      const open = /([_^])\{([^{}]*)$/.exec(pendingText);
      const script = open ? (open[1] === '^' ? 'sup' : 'sub') : null;
      const prefix = open ? open[2] : null;
      if (open) {
        const last = tokens[tokens.length - 1];
        last.raw = last.raw.slice(0, open.index);
        if (!last.raw) tokens.pop();
      }
      tokens.push({ type: 'op', cmd, index: extra, args: [first.content, second ? second.content : null], script, prefix });
      i = second ? second.next : first.next;
      // the group that opened before the command closes here; it belongs to the
      // wrapper, not to the page
      if (open && s[i] === '}') i++;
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
/**
 * Wrap the markup that follows a caret or underscore in sup/sub, matching
 * nested tags. A regex cannot do this: the body is a tree, e.g.
 *   ^<span class="frac"><span class="frac-num">-1</span>…</span>
 * Walking characters and counting <tag>/</tag> pairs is the only reliable way.
 */
function wrapScriptTags(str, marker, open, close) {
  let out = '';
  let i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch !== marker) { out += ch; i++; continue; }

    // only act when the very next thing is a tag
    if (str[i + 1] !== '<') { out += ch; i++; continue; }

    // consume the balanced tag run starting at i+1
    let j = i + 1;
    let depth = 0;
    let consumed = false;
    while (j < str.length) {
      if (str[j] === '<') {
        const isClose = str[j + 1] === '/';
        const end = str.indexOf('>', j);
        if (end === -1) break;
        const tag = /^<\/?([a-zA-Z0-9]+)/.exec(str.slice(j, end + 1));
        const selfClosing = /\/>$/.test(str.slice(j, end + 1));
        if (tag && !selfClosing) depth += isClose ? -1 : 1;
        j = end + 1;
        consumed = true;
        if (depth === 0) break;
        continue;
      }
      if (depth === 0) break;
      j++;
    }
    if (consumed && depth === 0) {
      out += open + str.slice(i + 1, j) + close;
      i = j;
    } else {
      out += ch; i++;
    }
  }
  return out;
}

function textToHtml(raw) {
  let t = decodeEntities(raw)
    // Word boundary is essential: without it this also eats the 'right' inside
    // \rightarrow and \rightleftharpoons, leaving a bare 'arrow' for students.
    .replace(/\\(left|right|displaystyle|textstyle|limits|nolimits)(?![a-zA-Z])/g, '')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\\,/g, ' ')
    .replace(/~/g, ' ')
    // '80\%' — an escaped percent kept its backslash in the output
    .replace(/\\(?=[%&$#_])/g, '');

  // ^{...} and _{...} may contain nested \frac / \sqrt — render recursively
  // '^\circ' (no braces) is a degree sign, not a superscripted command.
  t = t.replace(/\^\s*\\?circ/g, '^{\\circ}');
  // '^°' — a bare degree sign. Must be rewritten before the text is
  // escaped, or the match runs against an escaped entity instead.
  t = t.replace(/\^\s*([°º])/g, '^{\\circ}');
  // ^{...} and _{...} may contain nested \frac / \sqrt — render recursively
  // Currency delimiters sometimes survive inside a script group
  // ('^{$$\frac{3}{2}$$}'), which breaks the group match and leaves the
  // caret raw. Strip them here — inside a group they are never money.
  t = t.replace(/\$\$/g, '');
  // 'F_{\\text{net}}' — a text command inside a script body arrived as
  // 'net' inside an HTML attribute, so the underscore never matched. Flatten
  // the inner command to its text first.
  t = t.replace(/([_^]\{)((?:[^{}]|\{[^{}]*\})*)\}/g, (m, lead, body) =>
    /\\text|\\mathrm/.test(body)
      ? lead + body.replace(/\\(?:text|mathrm)\s*\{([^{}]*)\}/g, '$1') + '}'
      : m);
  t = t.replace(/\\?\^\{/g, '^{').replace(/\\?_\{/g, '_{');
  // The tokeniser splits a \frac out of the text first, so a script group that
  // contains one arrives here as '^{' with its closing brace in a later chunk.
  // Left alone, that dangling brace stops replaceScript matching and the caret
  // is printed raw — '16^{\frac{1}{2}}' came out as '16^½'. Dropping the brace
  // lets the caret survive as a marker for the markup wrapper further down.
  t = t.replace(/\^\{\s*$/, '^').replace(/_\{\s*$/, '_');
  // inner maths is already wrapped in <span class="math"> — drop that
  // outer wrapper so the <sup>/<sub> contain bare inline markup
  const innerHtml = (tex) =>
    texToHtml(tex).replace(/^<span class="math">([\s\S]*)<\/span>$/, '$1');
  t = replaceScript(t, '^', (inner) => `\u0001SUP${innerHtml(inner)}\u0001`);
  t = replaceScript(t, '_', (inner) => `\u0002SUB${innerHtml(inner)}\u0002`);

  t = symbolise(t);            // \alpha → α (safe on raw text)
  // A brace right after '_' or '^' is a script brace, not a grouping one:
  // 'F_{\text{net}}' must keep its underscores. Only strip the rest.
  t = t
    .split(/([_^]\{[^{}]*\})/g)
    .map((seg, i) => (i % 2 === 1 ? seg : seg.replace(/[{}]/g, '')))
    .join('');

  // Escape only the RAW text; script bodies (between \u0001 / \u0002
  // markers) are already safe HTML and must survive untouched.
  t = t.split(/([\u0001\u0002])/).map((seg) =>
    seg === '\u0001' || seg === '\u0002' ? seg : esc(seg)
  ).join('');

  // A bare sign is the most common superscript in these papers — H^+, OH^-,
  // 10^-11. The \w class alone never matched it, so '^+' stayed literal.
  t = t.replace(/\^([+\-\u2212])/g, (_, g) => `<sup>${g === '-' ? '\u2212' : g}</sup>`);
  // 'Cl^-' and '2e^-' — chemistry writes the charge sign after the caret.
  t = t.replace(/\^-(?![\w\d])/g, '<sup>\u2212</sup>');
  t = t.replace(/\^\+(?![\w\d])/g, '<sup>+</sup>');
  // 'p^ t' — a stray space after the caret means the source meant a
  // superscript; printing the ^ raw is worse than swallowing the space.
  t = t.replace(/\^\s+([\w.]+)/g, (_, g) => `<sup>${g}</sup>`);
  // Note: \w includes '_', so the old class swallowed an entire formula —
  // '_4NO_3' became one subscript containing the second underscore, and the
  // student saw 'NO_3' with a literal underscore. A subscript body is letters,
  // digits and dots only; a following '_' starts a new subscript.
  // A digit-led body takes digits only — 'NH_4NO_3' means NH₄NO₃, not a
  // subscript spanning '4NO'. A letter-led body may run on (a_n, x_rel).
  t = t.replace(/\^(\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9.]*|[\u221e\u00b0])/g, (_, g) => `<sup>${g}</sup>`);
  t = t.replace(/_(\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9.]*|[\u221e\u00b0])/g, (_, g) => `<sub>${g}</sub>`);

  // restore recursive sup/sub content (markers survived escaping as ESC chars)
  t = t.replace(/\u0001SUP([\s\S]*?)\u0001/g, (_, inner) => `<sup>${inner}</sup>`);
  t = t.replace(/\u0002SUB([\s\S]*?)\u0002/g, (_, inner) => `<sub>${inner}</sub>`);

  // A superscript whose body is generated markup (a fraction, a root) has no
  // word characters to match, so the plain rules earlier skip it and print the
  // caret raw. This must run AFTER the recursive bodies are restored, because
  // until then they are still opaque marker characters.
  t = wrapScriptTags(t, '^', '<sup>', '</sup>');
  t = wrapScriptTags(t, '_', '<sub>', '</sub>');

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
  /* Split rows on row separators — and ONLY on row separators.
   *
   * Sources in this corpus sometimes lose one backslash, so both '\\' and a
   * lone '\' occur. But a backslash is also how every LaTeX command starts,
   * and the previous version treated any single backslash as a row break. That
   * tore every command in half:
   *
   *   2 & -\frac{3}{2}   →  row 1: '2 & -'    row 2: 'frac{3}{2}'
   *
   * so a 2x2 matrix came out as four garbled rows and every element with a
   * fraction in it was unreadable.
   *
   * A backslash is a row separator only when it is doubled, or when the next
   * character is not a letter. '\f' is \frac; '\ ' is a lost separator.
   */
  const parts: string[] = [];
  let cell = '';
  for (let i = 0; i < m[2].length; i++) {
    const ch = m[2][i];
    if (ch === '\\') {
      const next = m[2][i + 1];
      const isPair = next === '\\';
      const isCommand = next !== undefined && /[a-zA-Z]/.test(next);
      if (isPair) {
        i += 1;                    // consume both of '\\'
        parts.push(cell);
        cell = '';
        continue;
      }
      if (isCommand) {
        cell += ch;                // part of \frac, \sqrt, \text, ...
        continue;
      }
      // a lone backslash before '&', whitespace, '-' or end of body
      parts.push(cell);
      cell = '';
      continue;
    }
    cell += ch;
  }
  parts.push(cell);
  const rows = parts.map((r) => r.trim()).filter(Boolean);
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
  // Some rows lost the command braces entirely: '\begin {bmatrix}' with a
  // space, or a bare 'begin bmatrix'. Put the brace back before any other pass
  // looks for a matrix environment.
  t = t.replace(/\\(begin|end)\s*\{?\s*((?:b|p|v)?matrix)\s*\}?/g, '\\\\$1{$2}');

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
  // '\sqrt \frac{a}{b}' — an unbraced body silently dropped the fraction and
  // left '√$frac3vπh' on screen. Give the root its argument explicitly.
  t = t.replace(/\\sqrt\s*\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,
                (_, a, b) => `\\sqrt{\\frac{${a}}{${b}}}`);
  // '\sqrt\sum (x - x)^2' — same problem with a bare command body: the root
  // swallowed nothing and '√sum' reached the page.
  t = t.replace(/\\sqrt\s*(\\sum)/g, '\\sqrt{$1}');
  // '1\5' / 'one-fifth (1\5)' — a lone backslash between digits is a
  // fraction bar that lost its division sign. Inside a matrix it is the row
  // separator, so split the string and only repair the parts outside one.
  t = t
    .split(/(\\begin\{(?:b|p|v)?matrix\}[\s\S]*?\\end\{(?:b|p|v)?matrix\})/g)
    .map((chunk, i) => (i % 2 === 1 ? chunk : chunk.replace(/(\d)\\(\d)/g, '$1/$2')))
    .join('');
  // "1/x2" → "1/x^{2}"
  t = t.replace(/\/x([23])\b/g, '/x^{$1}');
  // An angle in the source was typeset with the letter o instead of a degree
  // sign — "If angle θ is 135o" and "cos 90o cos 45o". A student reads that as
  // a variable and the working turns to mush. Only a number followed by a lone
  // o, and only where no word continues (so "video" is never touched).
  // (A following apostrophe blocks it too: "12 o'clock" is a time, not an angle.)
  t = t.replace(/(\d)\s*o(?![\p{L}\p{N}'’])/gu, '$1°');
  // Worked steps were also written with no gap at all —
  // "= cos90ocos45o - sin90osin45o" — where the o is only visible as a degree
  // sign once the next function name has been split off. Do the split first,
  // then the same repair catches the o.
  t = t.replace(/\b(cos|sin|tan|cot|sec|cosec|log)(?=\d)/g, '$1 ');
  t = t.replace(/(\d)\s*o(?=\s*(?:cos|sin|tan|cot|sec|cosec|log))/g, '$1° ');
  // 'Cos(90 + 45)o' — the bracket sits between the number and the o.
  t = t.replace(/(\d\s*[)])o(?![\p{L}'])/gu, '$1°');
  return t;
}

function texToHtml(tex) {
  const decoded = decodeEntities(repairPseudoLatex(String(tex)));
  const mat = renderMatrix(decoded);
  if (mat) return `<span class="math">${mat}</span>`;
  const tokens = tokenise(decoded);
  // remember which pieces came from a \text command that filled a script body
  const scriptKind: (string | null)[] = tokens.map((tk: any) => tk.script ?? null);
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
  });

  // The tokeniser splits a \frac out of the surrounding text, so a script group
  // that contains one ends up as a text token ending in '^' followed by a
  // markup token. Joining them blindly printed the caret: 16^{\frac{1}{2}}
  // came out as "16^½". Walk the tokens and put the caret's token inside a
  // <sup> when the very next token is generated markup.
  let html = '';
  for (let i = 0; i < out.length; i++) {
    let piece = out[i];
    const next = out[i + 1];
    const isMarkup =
      next !== undefined && (next.startsWith('<span class="frac"') || next.startsWith('<span class="sqrt"'));
    const scriptWord = out[i] && /^<span class="math-text">[\s\S]*<\/span>$/.test(out[i]) ? scriptKind[i] : null;
    if (scriptWord) {
      const lead = scriptWord === 'sup' ? /\^\s*$/ : /_\s*$/;
      if (lead.test(html)) {
        html = html.replace(lead, '');
        html += scriptWord === 'sup' ? `<sup>${out[i]}</sup>` : `<sub>${out[i]}</sub>`;
        continue;
      }
    }
    // A script group that already held symbols before its \frac — the source
    // writes '^{&minus;\frac{1}{3}}' — arrives as the markup token itself.
    const selfPrefix = tokens[i] && (tokens[i] as any).script && (tokens[i] as any).prefix;
    if (selfPrefix) {
      const body = `${textToHtml((tokens[i] as any).prefix)}${piece}`;
      html += (tokens[i] as any).script === 'sup' ? `<sup>${body}</sup>` : `<sub>${body}</sub>`;
      continue;
    }
    if (isMarkup) {
      const sup = /\^\s*$/.test(piece);
      const sub = !sup && /_\s*$/.test(piece);
      if (sup) { html += piece.replace(/\^\s*$/, '') + '<sup>' + next + '</sup>'; i++; continue; }
      if (sub) { html += piece.replace(/_\s*$/, '') + '<sub>' + next + '</sub>'; i++; continue; }
    }
    html += piece;
  }
  return `<span class="math">${html.trim()}</span>`;
}

function symbolise(s) {
  let out = s;
  // Longest command first, and never let \in eat the start of \int.
  // (Object key order put \in before \int, so every integral became '∈t'.)
  const cmds = Object.keys(SYMBOLS).sort((a, b) => b.length - a.length);
  for (const cmd of cmds) {
    out = out.replace(new RegExp(cmd.replace(/\\/g, '\\\\') + '(?![a-zA-Z])', 'g'), SYMBOLS[cmd]);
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
  // A numbered gap in a cloze passage (`__6__`) is a blank to fill, not
  // emphasis. Turn it into a visible blank carrying its number, otherwise the
  // student sees italic "6" and cannot tell where the gap is.
  out = out.replace(/_{2,}(\d{1,2})_{2,}/g, '<span class="cloze-gap">$1</span>');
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

  // A caller that reaches formatPlain directly — a bare option, a caption, a
  // card that is not a question — never went through render(), so a TeX pair
  // still sitting in it was escaped with the rest of the prose and the student
  // read literally '$$½$$'. Typeset those through the stash, or the escape
  // pass below turns the markup into entities; anything that is only a number
  // is money, and its dollars simply go.
  if (s.includes('$$')) {
    s = s.split(/(\$\$[\s\S]*?\$\$)/g).map((part) => {
      if (!(part.startsWith('$$') && part.endsWith('$$'))) return part;
      const body = part.slice(2, -2);
      return looksLikeTex(body) ? keep(texToHtml(tidyTex(body))) : esc(symbolise(body));
    }).join('');
  }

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
    .replace(/\\[a-zA-Z]+/g, '')                // orphaned commands
    .replace(/\\(?=[%&$#_{}])/g, '');           // '80\%' → '80%'

  // escape the remaining literal text first (tokens are safe ASCII)
  s = esc(s);

  // then substitute the tokens with real <sup>/<sub> containing the stashed HTML
  s = s.replace(/\u0003(\d+)\u0003\^/g, (_, i) => `<sup>${stash[Number(i)]}</sup>`);
  s = s.replace(/\u0003(\d+)\u0003_/g, (_, i) => `<sub>${stash[Number(i)]}</sub>`);
  // a bare stash is a fraction produced by the repair pass — it has no
  // trailing ^/_ marker, so restore it on its own
  s = s.replace(/\u0003(\d+)\u0003/g, (_, i) => stash[Number(i)]);

  // (\w matches '_', so it must not be used for a script body — see textToHtml)
  s = s.replace(/\^\s+(?!<sup)([A-Za-z0-9.]+)/g, '<sup>$1</sup>');
  s = s.replace(/\^(?!<sup)((\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9.]*|[∞°]))/g, '<sup>$1</sup>');
  /* Put the space back around inline maths.
   *
   * A converter that met a delimiter mid-sentence dropped one leading and one
   * trailing space, because whitespace inside /.../ is not significant in
   * maths. So 'angle θ is' was stored as 'angle$$\theta$$is' and reached the
   * student as 'angleθis' — the exact shape reported against
   * "If angle θ is 135°, evaluate cos θ".
   *
   * Only touch a gap when the tag genuinely opens or closes a maths group.
   * The guard matters both ways: a sup/sub really is a suffix of the word
   * before it, so 'x$$^2$$' (repaired to 'x^2') must stay glued; and a
   * letter or brace closing a fraction is an operand, not prose —
   * 'a$$\frac12$$b' means a·½·b and should stay tight.
   */

  // Charge signs written after the caret: 'Cl^-', '2e^-', 'Na^+'. The word
  // rule above cannot see these because a sign is not a word character, so
  // they reached the student as raw text.
  s = s.replace(/\^\s*-/g, '<sup>\u2212</sup>');
  s = s.replace(/\^\s*\+/g, '<sup>+</sup>');
  // Order matters here, and getting it wrong breaks two different features:
  //   1. emphasis first, so __word__ is still intact when its regex runs;
  //   2. then protect runs of 2+ underscores — those are fill-in-the-gap
  //      blanks, and the subscript rule below would otherwise shrink a
  //      '_____' into a floating dash and make the question unreadable;
  //   3. then the subscript rule, which can no longer see either one.
  // A lone '_' between spaces is an answer blank ('Je _ que…'). Give it
  // width so it reads as fill-in-the-gap, not as a stray glyph.
  s = s.replace(/(^|[\s(])_(?=[\s.,;:!?)])/g, '$1______');
  s = applyEmphasis(s);
  s = s.replace(/_{2,}/g, '\u0004');
  s = s.replace(/_(\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9.]*|[∞°])(?!<\/sup>)/g, '<sub>$1</sub>');
  s = s.replace(/\u0004/g, '____');
  /* Fill-in-the-gap blanks arrive in every shape the scrapers ever produced:
   *   '..................... is the highest body'   answer line of dots
   *   'not ….16…. eyes' / 'not ....16.... eyes'     numbered gap in a passage
   *   'the carefully chosen -19- [A. dialect'        numbered gap, dashes
   *   'called ---------- entry'                      answer line of dashes
   *   '__11__'  numbered gap, underscores (already a cloze-gap in applyEmphasis)
   * The punctuation-noise rules below collapse repeated characters
   * ('debit..' → 'debit.'), which deleted the dot-run blanks outright —
   * '..................... is the highest body in ECOWAS organogram' reached
   * the student as '. is the highest body…' with the blank gone. Normalise
   * every blank BEFORE that pass. A numbered gap keeps its number in a
   * cloze-gap box (same treatment __6__ gets). The trailing guards keep dates
   * ('1 - 1 - 2007', '31-08-2007') and chemistry names
   * ('2-methylprop-1-ene') intact: a real gap is never followed by a year or
   * by a word glued to its dash.
   */
  s = s.replace(/([.…]{2,})\s*(\d{1,2})\s*([.…]{2,})/g, (m, a, n, b, off, str) => {
    // A date ('… 1. 1. 2007') continues into the year; a run glued alnum on
    // both sides is part of a bigger token, not a blank.
    if (/^[ \t]*\d/.test(str.slice(off + m.length))) return m;
    const before = str[off - 1] || '';
    const after = str[off + m.length] || '';
    if (/[A-Za-z0-9]/.test(before) && /[A-Za-z0-9]/.test(after)) return m;
    return `<span class="cloze-gap">${n}</span>`;
  });
  s = s.replace(/([-–—]{1,})\s*(\d{1,2})\s*([-–—]{1,})/g, (m, a, n, b, off, str) => {
    // '1 - 1 - 2007' / '31-08-2007' are dates (they continue into the year);
    // '2-methylprop-1-ene' is a hyphenated word glued alnum on both sides.
    // Everything else with dashes around a small number is a cloze gap —
    // including '-12-than' (source glued the next word to the closing dash)
    // and 'highly-16-[A.' (source glued the gap to the word before it).
    if (/^[ \t]*\d/.test(str.slice(off + m.length))) return m;
    const before = str[off - 1] || '';
    const after = str[off + m.length] || '';
    if (/[A-Za-z0-9]/.test(before) && /[A-Za-z0-9]/.test(after)) return m;
    return `<span class="cloze-gap">${n}</span>`;
  });
  s = s.replace(/[.…]{4,}/g, '____');
  s = s.replace(/[-–—]{3,}/g, '____');
  // Scraper punctuation noise. These are the shapes that are unambiguously
  // wrong in English prose; anything ambiguous is left alone.
  s = s.replace(/([.,;:!?])\1+/g, '$1');          // 'debit..' → 'debit.'
  s = s.replace(/\s+([.,;:!?])(?=\s|$)/g, '$1');   // 'soil? .' → 'soil?'
  s = s.replace(/([?!])\./g, '$1');                // 'soil?.' → 'soil?'
  s = s.replace(/,([A-Za-z])/g, ', $1');           // 'iron,aluminum' → 'iron, aluminum'
  s = s.replace(/\.([A-Z][a-z])/g, '. $1');        // 'nitrification.Nitrosomonas'
  s = s.replace(/\bthe the\b/g, 'the');            // doubled article
  // Collapse runs of SPACES only. \s includes \n, so the old pattern ate the
  // line breaks and then the <br> pass below had nothing left to convert —
  // which is why options, worked steps and numbered lists arrived as one line.
  s = s.replace(/[ \t]{2,}/g, ' ');
  s = s.replace(/^[ \t]+|[ \t]+$/gm, '');
  s = s.replace(/\n{3,}/g, '\n\n');
  s = s.replace(/\r\n?/g, '\n');                 // belt and braces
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
const looksLikeTex = (body) => /\\[a-zA-Z]+|[\^_{}$]/.test(body);
/** Clean up stray delimiters that survive from malformed source markup. */
const tidyTex = (body) => {
  // A matrix row separator is a backslash before '&', '-', a digit — exactly
  // what the "lone backslash" cleanup below deletes. Strip only OUTSIDE a
  // matrix environment, or rows silently merge ('-1\\-1' became '-1-1').
  const MATRIX = /(\\begin\{(?:b|p|v)?matrix\}[\s\S]*?\\end\{(?:b|p|v)?matrix\})/g;
  return String(body)
    .split(MATRIX)
    .map((chunk, i) =>
      i % 2 === 1 // an odd index is a matrix environment, left untouched
        ? chunk
        : chunk
            .replace(/\\\)/g, '')               // unmatched \)
            .replace(/\\(?=[^a-zA-Z0-9(])/g, '') // lone backslash before punctuation
            .replace(/,([a-zA-Z]+[_^])/g, ' $1'),
    )
    .join('')
    .trim();
};

function render(text) {
  if (!text) return '';
  // A display-math pair glued to a script marker ('9^$$\frac{3}{2}$$') has its
  // caret on one side of the split and its body on the other, so the two never
  // meet and the caret prints raw. Pull the body back into the script group
  // before splitting. Same for a subscript ('log$$_9$$x').
  let src = String(text)
    // Windows line endings first. `\r` is not matched by the `\s{2,}` collapse
    // (that runs per-part in formatPlain) but it IS left in place, so '\r\n'
    // survived into the escape pass and every numbered list —
    //   '1. Alpha\r\n2. Beta'  →  '1. Alpha 2. Beta'
    // — printed as one run-on sentence. Normalise before anything else.
    .replace(/\r\n?/g, '\n')
    .replace(/\^(\s*)\$\$([\s\S]*?)\$\$/g, (m, sp, body) => `^{${body}}`)
    .replace(/_\$\$([\s\S]*?)\$\$/g, (m, body) => `_{${body}}`)
    .replace(/\$\$_([\w.]+)\$\$/g, (m, body) => `_{${body}}`);
  const parts = src.split(/(\$\$[\s\S]*?\$\$)/g);
  return parts
    .map((part, idx) => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const body = part.slice(2, -2);
        const html = looksLikeTex(body) ? texToHtml(tidyTex(body)) : esc(symbolise(body));
        // Whitespace touching a delimiter was treated as part of the maths and
        // dropped, so 'angle θ is' was stored 'angle$$\theta$$is' and reached
        // the student as 'angleθis'. Put the gap back — but only where it was
        // prose. The parts still record which side had a space, and formatPlain
        // will trim any prose part's edges, so decide here:
        //   · a space in the source           → re-add it (trim would eat it)
        //   · glued to a letter               → it was prose: 'cos θ', 'θ is'
        //   · glued to a digit                → coefficient: '9½', '125^-⅓'
        //   · glued to '^'/'_'                → a script tail: 'x^2', keep tight
        const prev = parts[idx - 1];
        const next = parts[idx + 1];
        const scriptBody = /^[\^_]/.test(body);
        const prevTight = prev !== undefined && /[^ \t]$/.test(prev);
        const nextTight = next !== undefined && /^[^ \t]/.test(next);
        const prevChar = (prev || '').slice(-1);
        const nextChar = (next || '').charAt(0);
        // In the source the gap sat next to the delimiter, so the prose part
        // ends in ' ' / starts with ' '. Once glued, it ends in a letter or a
        // digit. That distinction is all the signal needed: a trailing space
        // means prose, a trailing letter or '_' means prose, a trailing digit
        // means a coefficient ('9½', '125^-⅓').
        const prevProse = prev !== undefined && prev.trim() !== '' &&
          (!prevTight || /[A-Za-z_]$/.test(prevChar));
        const nextProse = next !== undefined && next.trim() !== '' &&
          (!nextTight || /[A-Za-z]$/.test(nextChar));
        const padBefore = prevProse && !scriptBody;
        const padAfter = nextProse && !scriptBody && !/^[.,;:!?%)\]]/.test(next);
        return `${padBefore ? ' ' : ''}${html}${padAfter ? ' ' : ''}`;
      }
      // stray delimiters left over from odd source markup. A SINGLE pair of $
      // around a short word is the source's way of marking a quotation
      // ('$na$', '$akpụ$') — drop the dollars, keep the word.
      return formatPlain(
        part
          .replace(/\$\$+/g, '')
          .replace(/\$([^$\n]{1,60})\$/g, '$1')
      );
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
