'use strict';

/**
 * ACQUIRED PREP subject registry — the single source of truth for all 25 UTME subjects.
 * `slug` is what the myschool.ng classroom API uses.
 */
const SUBJECTS = [
  // ── SCIENCES ──────────────────────────────────────────────
  { name: 'English', file: 'english', slug: 'english-language', group: 'Science', compulsory: true, emoji: '🔤' },
  { name: 'Mathematics', file: 'mathematics', slug: 'mathematics', group: 'Science', emoji: '🔢' },
  { name: 'Physics', file: 'physics', slug: 'physics', group: 'Science', emoji: '⚛️' },
  { name: 'Chemistry', file: 'chemistry', slug: 'chemistry', group: 'Science', emoji: '🧪' },
  { name: 'Biology', file: 'biology', slug: 'biology', group: 'Science', emoji: '🧬' },
  { name: 'Agricultural Science', file: 'agric', slug: 'agricultural-science', group: 'Science', emoji: '🌾' },
  { name: 'Computer Studies', file: 'computer', slug: 'computer-studies', group: 'Science', emoji: '💻' },
  { name: 'Physical & Health Education', file: 'physical_education', slug: 'physical-education', group: 'Science', emoji: '🏃' },

  // ── COMMERCIAL / SOCIAL SCIENCES ──────────────────────────
  { name: 'Economics', file: 'economics', slug: 'economics', group: 'Commercial', emoji: '📈' },
  { name: 'Government', file: 'government', slug: 'government', group: 'Commercial', emoji: '🏛️' },
  { name: 'Commerce', file: 'commerce', slug: 'commerce', group: 'Commercial', emoji: '🛒' },
  { name: 'Principles of Accounts', file: 'accounts', slug: 'accounts-principles-of-accounts', group: 'Commercial', emoji: '📊' },
  { name: 'Geography', file: 'geography', slug: 'geography', group: 'Commercial', emoji: '🗺️' },
  { name: 'History', file: 'history', slug: 'history', group: 'Commercial', emoji: '📜' },

  // ── ARTS & HUMANITIES ─────────────────────────────────────
  { name: 'Literature in English', file: 'literature', slug: 'literature-in-english', group: 'Arts', emoji: '📖' },
  { name: 'Christian Religious Studies', file: 'crs', slug: 'christian-religious-knowledge-crk', group: 'Arts', emoji: '✝️' },
  { name: 'Islamic Studies', file: 'irs', slug: 'islamic-religious-knowledge-irk', group: 'Arts', emoji: '☪️' },
  { name: 'Music', file: 'music', slug: 'music', group: 'Arts', emoji: '🎵' },
  { name: 'Art', file: 'art', slug: 'fine-arts', group: 'Arts', emoji: '🎨' },
  { name: 'Home Economics', file: 'home_economics', slug: 'home-economics', group: 'Arts', emoji: '🏠' },

  // ── LANGUAGES ─────────────────────────────────────────────
  { name: 'Hausa', file: 'hausa', slug: 'hausa', group: 'Languages', emoji: '🗣️' },
  { name: 'Igbo', file: 'igbo', slug: 'igbo', group: 'Languages', emoji: '🗣️' },
  { name: 'Yoruba', file: 'yoruba', slug: 'yoruba', group: 'Languages', emoji: '🗣️' },
  { name: 'French', file: 'french', slug: 'french', group: 'Languages', emoji: '🇫🇷' },
  { name: 'Arabic', file: 'arabic', slug: 'arabic', group: 'Languages', emoji: '🇸🇦' },
];

/** Lookup by canonical name, file key, slug, or common alias. */
const ALIASES = {
  english: 'English',
  'english language': 'English',
  'use of english': 'English',
  'english-language': 'English',
  eng: 'English',
  maths: 'Mathematics',
  math: 'Mathematics',
  mathematics: 'Mathematics',
  bio: 'Biology',
  biology: 'Biology',
  phy: 'Physics',
  physics: 'Physics',
  chem: 'Chemistry',
  chemistry: 'Chemistry',
  agric: 'Agricultural Science',
  'agricultural science': 'Agricultural Science',
  agriculture: 'Agricultural Science',
  computer: 'Computer Studies',
  'computer studies': 'Computer Studies',
  'physical and health education': 'Physical & Health Education',
  'physical & health education': 'Physical & Health Education',
  phe: 'Physical & Health Education',
  physical_education: 'Physical & Health Education',
  economics: 'Economics',
  econs: 'Economics',
  government: 'Government',
  govt: 'Government',
  commerce: 'Commerce',
  accounts: 'Principles of Accounts',
  'principles of accounts': 'Principles of Accounts',
  accounting: 'Principles of Accounts',
  geography: 'Geography',
  geo: 'Geography',
  history: 'History',
  literature: 'Literature in English',
  'literature in english': 'Literature in English',
  lit: 'Literature in English',
  crs: 'Christian Religious Studies',
  'christian religious studies': 'Christian Religious Studies',
  irs: 'Islamic Studies',
  'islamic studies': 'Islamic Studies',
  music: 'Music',
  art: 'Art',
  'fine art': 'Art',
  'home economics': 'Home Economics',
  home_economics: 'Home Economics',
  hausa: 'Hausa',
  igbo: 'Igbo',
  yoruba: 'Yoruba',
  french: 'French',
  arabic: 'Arabic',
};

const BY_NAME = Object.fromEntries(SUBJECTS.map((s) => [s.name, s]));
const BY_FILE = Object.fromEntries(SUBJECTS.map((s) => [s.file, s]));
const BY_SLUG = Object.fromEntries(SUBJECTS.map((s) => [s.slug, s]));

function normaliseSubject(input) {
  if (!input) return null;
  const key = String(input).trim().toLowerCase().replace(/\s+/g, ' ');
  return ALIASES[key] || (BY_NAME[input] ? input : null);
}

const subjectMeta = (name) => BY_NAME[name] || null;

module.exports = {
  SUBJECTS,
  normaliseSubject,
  subjectMeta,
  BY_NAME,
  BY_FILE,
  BY_SLUG,
  SUBJECT_COUNT: SUBJECTS.length,
};
