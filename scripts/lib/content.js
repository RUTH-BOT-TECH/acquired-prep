'use strict';

/**
 * Content transformation for scraped questions.
 *
 * Three jobs:
 *  1. Strip HTML but PRESERVE LaTeX so the site can render real maths
 *     (\frac{√2}{x+√2} must not become "fracsqrt2x+sqrt2").
 *  2. Fix broken scraped LaTeX (e.g. `\sqrt{2}` with a stray backslash, or
 *     unbalanced braces) using conservative repairs.
 *  3. Resolve diagram URLs (myschool stores them in the `classroom` bucket).
 */

const IMAGE_BASE = 'https://myschool.ng/storage/classroom/';

/* ---------------------------- HTML → text --------------------------- */

const ENTITIES = {
  '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
  '&#039;': "'", '&#39;': "'", '&apos;': "'", '&rsquo;': '’', '&lsquo;': '‘',
  '&ldquo;': '“', '&rdquo;': '”', '&ndash;': '–', '&mdash;': '—', '&hellip;': '…',
  '&times;': '×', '&divide;': '÷', '&plusmn;': '±', '&deg;': '°', '&micro;': 'µ',
  '&alpha;': 'α', '&beta;': 'β', '&gamma;': 'γ', '&delta;': 'δ', '&theta;': 'θ',
  '&lambda;': 'λ', '&mu;': 'μ', '&pi;': 'π', '&sigma;': 'σ', '&omega;': 'ω',
  '&Delta;': 'Δ', '&Omega;': 'Ω', '&sum;': '∑', '&prod;': '∏', '&radic;': '√',
  '&infin;': '∞', '&le;': '≤', '&ge;': '≥', '&ne;': '≠', '&asymp;': '≈',
  '&rarr;': '→', '&larr;': '←', '&harr;': '↔', '&rArr;': '⇒',
  '&frac12;': '½', '&frac14;': '¼', '&frac34;': '¾', '&sup2;': '²', '&sup3;': '³',
  '&eacute;': 'é', '&agrave;': 'à', '&Aacute;': 'Á', '&ccedil;': 'ç', '&ouml;': 'ö',
  '&int;': '∫', '&partial;': '∂', '&isin;': '∈', '&notin;': '∉', '&empty;': '∅',
  '&sub;': '⊂', '&cup;': '∪', '&cap;': '∩', '&there4;': '∴',
};

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&[a-zA-Z]+;|&#\d+;/g, (m) => ENTITIES[m] ?? m);
}

/** Protect LaTeX spans so the HTML stripper cannot mangle them. */
function htmlToText(input) {
  if (!input) return '';
  let s = String(input);

  s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ');

  // <sup>2</sup> / <sub>1</sub> → keep readable (they often sit inside maths)
  s = s.replace(/<sup[^>]*>\s*([^<]{1,20}?)\s*<\/sup>/gi, '^{$1}');
  s = s.replace(/<sub[^>]*>\s*([^<]{1,20}?)\s*<\/sub>/gi, '_{$1}');

  s = s.replace(/<\/?(p|div|br|li|tr|h[1-6]|table|tbody|ul|ol|blockquote)\b[^>]*>/gi, ' ');
  s = s.replace(/<[^>]+>/g, '');
  s = decodeEntities(s);

  // normalise the many ways LaTeX arrives from the CMS
  s = s.replace(/\\\(([\s\S]*?)\\\)/g, (_, tex) => `$$${tex.trim()}$$`);     // \( \)  → $$ $$
  s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, tex) => `$$${tex.trim()}$$`);     // \[ \]  → $$ $$
  s = s.replace(/\$\$([\s\S]*?)\$\$/g, (_, tex) => `$$${repairLatex(tex)}$$`);

  return s.replace(/[ \t\u00a0]+/g, ' ').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Conservative LaTeX repairs for scraped content.
 * Only touches clearly-broken constructs; valid LaTeX passes through untouched.
 */
function repairLatex(tex) {
  let t = String(tex).trim();

  // \sqrt{2} sometimes arrives as \sqrt2 or \sqrt 2
  t = t.replace(/\\sqrt\s+?(\d|[a-zA-Z])/g, '\\sqrt{$1}');
  // \frac{a}{b} arriving as \frac a b (rare but happens)
  t = t.replace(/\\frac\s*(\d|[a-zA-Z])\s*(\d|[a-zA-Z])(?![{]|})/g, '\\frac{$1}{$2}');
  // stray double backslashes from JSON escaping
  t = t.replace(/\\\\/g, '\\');
  // \left( ... \right) with no matching pair is the most common breakage
  const lefts = (t.match(/\\left/g) || []).length;
  const rights = (t.match(/\\right/g) || []).length;
  if (lefts !== rights) {
    t = t.replace(/\\left/g, '').replace(/\\right/g, '');
  }
  // unbalanced braces → drop the whole span (safer than rendering garbage)
  const opens = (t.match(/{/g) || []).length;
  const closes = (t.match(/}/g) || []).length;
  if (opens !== closes) return t.replace(/[{}]/g, '');
  return t;
}

/* --------------------------- image handling ------------------------- */

const CLASSROOM_BUCKET = `${IMAGE_BASE}`;

/** A scraped `image` field may already be a full URL or a bare filename. */
function resolveImage(filename) {
  if (!filename || typeof filename !== 'string') return null;
  const f = filename.trim();
  if (!f) return null;
  if (/^https?:\/\//i.test(f)) return f;
  return CLASSROOM_BUCKET + f.replace(/^\/+/, '');
}

/** Pull <img src> out of a question's HTML (some questions embed them inline). */
function extractInlineImages(html) {
  const out = [];
  const re = /<img[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) out.push(m[1]);
  return out;
}

/* ------------------------------ options ----------------------------- */

function cleanOption(description) {
  const text = htmlToText(description);
  return text.replace(/^[A-Ea-e][).:\-]\s*/, '').trim();
}

module.exports = {
  htmlToText,
  repairLatex,
  resolveImage,
  extractInlineImages,
  cleanOption,
  decodeEntities,
  IMAGE_BASE,
};
