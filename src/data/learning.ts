export type Lesson = {
  id: string;
  title: string;
  subject: string;
  path: string;
  instructor: string;
  duration: string;
  minutes: number;
  level: "Foundation" | "Intermediate" | "Advanced";
  views: string;
  saved: boolean;
  progress: number;
  summary: string;
  chapters: { title: string; at: string; duration: string }[];
  resources: { name: string; type: string; size: string }[];
};

export const SUBJECT_CATEGORIES = [
  { id: "all", label: "All subjects", count: 48 },
  { id: "English", label: "Use of English", count: 12 },
  { id: "Mathematics", label: "Mathematics", count: 11 },
  { id: "Physics", label: "Physics", count: 9 },
  { id: "Chemistry", label: "Chemistry", count: 8 },
  { id: "Biology", label: "Biology", count: 8 },
];

export const LEARNING_PATHS = [
  {
    id: "p-jamb",
    title: "JAMB UTME — Six-week sprint",
    weeks: 6,
    lessons: 24,
    minutes: 640,
    progress: 46,
    note: "Sequenced from your diagnostic weaknesses",
  },
  {
    id: "p-math",
    title: "Mathematics from first principles",
    weeks: 4,
    lessons: 18,
    minutes: 410,
    progress: 72,
    note: "Algebra → Geometry → Statistics",
  },
  {
    id: "p-english",
    title: "Use of English — comprehension & lexis",
    weeks: 3,
    lessons: 14,
    minutes: 305,
    progress: 20,
    note: "Idioms, synonyms, sentence structure",
  },
];

/** Mock lesson content — no third-party video is embedded. */
export const LESSONS: Lesson[] = [
  {
    id: "l-01",
    title: "Standing waves: nodes, antinodes and harmonics",
    subject: "Physics",
    path: "JAMB UTME — Six-week sprint",
    instructor: "Engr. Chika Nwosu",
    duration: "18:24",
    minutes: 18,
    level: "Intermediate",
    views: "12.4k",
    saved: true,
    progress: 62,
    summary:
      "Build the picture of a vibrating string from first principles, then transfer it to sound columns. Ends with the three standard harmonics examiners keep reusing.",
    chapters: [
      { title: "The vibrating string, drawn slowly", at: "00:00", duration: "04:12" },
      { title: "Nodes and antinodes — what actually moves", at: "04:12", duration: "05:06" },
      { title: "First, second and third harmonics", at: "09:18", duration: "05:40" },
      { title: "Worked past-question walkthrough", at: "14:58", duration: "03:26" },
    ],
    resources: [
      { name: "Wave-summary-notes.pdf", type: "PDF", size: "1.2 MB" },
      { name: "Harmonics-practice-set.pdf", type: "PDF", size: "640 KB" },
    ],
  },
  {
    id: "l-02",
    title: "Logarithms without a calculator",
    subject: "Mathematics",
    path: "Mathematics from first principles",
    instructor: "Mrs. Bola Adesina",
    duration: "22:10",
    minutes: 22,
    level: "Foundation",
    views: "18.9k",
    saved: true,
    progress: 100,
    summary:
      "The change-of-base moves that turn a scary table question into two lines of arithmetic, with six past questions worked end to end.",
    chapters: [
      { title: "What a logarithm is really asking", at: "00:00", duration: "06:02" },
      { title: "The three laws you must own", at: "06:02", duration: "07:44" },
      { title: "Log tables and approximation", at: "13:46", duration: "04:30" },
      { title: "Six past questions, worked", at: "18:16", duration: "03:54" },
    ],
    resources: [{ name: "Log-laws-cheatsheet.pdf", type: "PDF", size: "310 KB" }],
  },
  {
    id: "l-03",
    title: "Comprehension: answering in the examiner's words",
    subject: "English",
    path: "Use of English — comprehension & lexis",
    instructor: "Mr. Emeka Ibe",
    duration: "15:47",
    minutes: 16,
    level: "Intermediate",
    views: "24.1k",
    saved: false,
    progress: 0,
    summary:
      "Why paraphrasing loses you marks, how to locate the answer line, and a repeatable three-step routine for inference questions.",
    chapters: [
      { title: "Read the questions first — or don't", at: "00:00", duration: "03:50" },
      { title: "Locating the answer line", at: "03:50", duration: "06:12" },
      { title: "Inference without over-reading", at: "10:02", duration: "05:45" },
    ],
    resources: [{ name: "Comprehension-drill-pack.pdf", type: "PDF", size: "880 KB" }],
  },
  {
    id: "l-04",
    title: "Mole concept: the ratio method",
    subject: "Chemistry",
    path: "JAMB UTME — Six-week sprint",
    instructor: "Dr. Amina Bello",
    duration: "19:33",
    minutes: 20,
    level: "Foundation",
    views: "9.7k",
    saved: false,
    progress: 34,
    summary:
      "Skip the dimensional analysis tangle. Set the ratio once, cancel the units once, and the answer falls out — applied to eight equation questions.",
    chapters: [
      { title: "Moles as a counting unit", at: "00:00", duration: "05:20" },
      { title: "Setting up the ratio", at: "05:20", duration: "07:10" },
      { title: "Eight equation questions, one method", at: "12:30", duration: "07:03" },
    ],
    resources: [{ name: "Mole-ratio-worksheet.pdf", type: "PDF", size: "520 KB" }],
  },
  {
    id: "l-05",
    title: "Essay structure for WAEC English Language",
    subject: "English",
    path: "Use of English — comprehension & lexis",
    instructor: "Mr. Emeka Ibe",
    duration: "26:05",
    minutes: 26,
    level: "Advanced",
    views: "7.3k",
    saved: false,
    progress: 0,
    summary:
      "A repeatable five-paragraph skeleton for the four WAEC essay types, with a marking-scheme breakdown showing where the marks actually sit.",
    chapters: [
      { title: "Reading the marking scheme", at: "00:00", duration: "06:40" },
      { title: "The five-paragraph skeleton", at: "06:40", duration: "09:15" },
      { title: "Two essays marked live", at: "15:55", duration: "10:10" },
    ],
    resources: [{ name: "Essay-skeleton-cards.pdf", type: "PDF", size: "410 KB" }],
  },
  {
    id: "l-06",
    title: "Vectors and equilibrium in three steps",
    subject: "Physics",
    path: "JAMB UTME — Six-week sprint",
    instructor: "Engr. Chika Nwosu",
    duration: "17:12",
    minutes: 17,
    level: "Advanced",
    views: "6.1k",
    saved: true,
    progress: 0,
    summary:
      "Resolve, resolve, then sum. The whole of statics reduced to a routine you can run in under ninety seconds under exam pressure.",
    chapters: [
      { title: "Resolving into components", at: "00:00", duration: "05:55" },
      { title: "Equilibrium conditions", at: "05:55", duration: "06:05" },
      { title: "A full question under time", at: "12:00", duration: "05:12" },
    ],
    resources: [{ name: "Statics-formula-sheet.pdf", type: "PDF", size: "280 KB" }],
  },
];

export const RECENTLY_VIEWED = ["l-02", "l-01", "l-04"];
