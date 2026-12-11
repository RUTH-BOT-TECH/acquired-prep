export const STUDENT = {
  name: "Chiamaka Obi",
  firstName: "Chiamaka",
  initials: "CO",
  email: "chiamaka.obi@example.com",
  phone: "+234 806 441 9920",
  school: "Federal Government College Enugu",
  candidateNo: "ACQ-2025-04817",
  targetExam: "JAMB UTME",
  examDate: "2026-05-02",
  subjects: ["Use of English", "Mathematics", "Physics", "Chemistry"],
  joined: "September 2025",
  streak: 12,
  plan: "Candidate — Full access",
};

export const DASHBOARD_STATS = [
  { label: "Overall readiness", value: 74, unit: "%", delta: "+6 this week", tone: "electric" as const },
  { label: "Mocks completed", value: 9, unit: "", delta: "+2 this week", tone: "navy" as const },
  { label: "Best aggregate", value: 286, unit: "/400", delta: "+14 vs first mock", tone: "correct" as const },
  { label: "Study streak", value: 12, unit: " days", delta: "personal best", tone: "flag" as const },
];

export const PREP_CARDS = [
  {
    id: "jamb",
    exam: "JAMB UTME",
    target: "Target 300+",
    progress: 72,
    next: "Mock Paper 05 — Saturday 16:00",
    questions: 180,
    colour: "#131212",
  },
  {
    id: "postutme",
    exam: "POST-UTME · UNN",
    target: "Screening, Aug 2026",
    progress: 58,
    next: "Aptitude battery 03 — 45 questions",
    questions: 50,
    colour: "#0b5cab",
  },
  {
    id: "waec",
    exam: "WAEC English",
    target: "Jul 2026",
    progress: 41,
    next: "Comprehension drill — due tomorrow",
    questions: 120,
    colour: "#0E9F6E",
  },
];

export const CONTINUE_LEARNING = [
  { id: "l-01", title: "Standing waves: nodes, antinodes and harmonics", subject: "Physics", progress: 62, left: "7 min left" },
  { id: "l-04", title: "Mole concept: the ratio method", subject: "Chemistry", progress: 34, left: "13 min left" },
  { id: "l-02", title: "Logarithms without a calculator", subject: "Mathematics", progress: 100, left: "Completed" },
];

export const ACTIVITIES = [
  { id: "a1", type: "score", title: "Mock Paper 04 submitted", meta: "JAMB UTME · 25 min ago", value: "274/400", tone: "good" },
  { id: "a2", type: "lesson", title: "Finished: Logarithms without a calculator", meta: "Mathematics · Yesterday, 21:14", value: "100%", tone: "neutral" },
  { id: "a3", type: "drill", title: "Daily drill — Use of English", meta: "8 of 10 correct · Yesterday, 07:32", value: "80%", tone: "good" },
  { id: "a4", type: "flag", title: "3 questions marked for review", meta: "Physics · 2 days ago", value: "Review", tone: "warn" },
  { id: "a5", type: "score", title: "WAEC Section B timed paper", meta: "English Language · 3 days ago", value: "41/60", tone: "neutral" },
];

/** Sample performance series — eight mock attempts. */
export const SCORE_SERIES = [
  { attempt: "M1", score: 214, english: 48, mathematics: 44, physics: 55, chemistry: 67 },
  { attempt: "M2", score: 226, english: 51, mathematics: 47, physics: 58, chemistry: 70 },
  { attempt: "M3", score: 239, english: 54, mathematics: 52, physics: 61, chemistry: 72 },
  { attempt: "M4", score: 248, english: 55, mathematics: 55, physics: 63, chemistry: 75 },
  { attempt: "M5", score: 261, english: 58, mathematics: 59, physics: 65, chemistry: 79 },
  { attempt: "M6", score: 258, english: 57, mathematics: 57, physics: 66, chemistry: 78 },
  { attempt: "M7", score: 272, english: 61, mathematics: 62, physics: 68, chemistry: 81 },
  { attempt: "M8", score: 286, english: 64, mathematics: 65, physics: 71, chemistry: 86 },
];

export const SUBJECT_BREAKDOWN = [
  { subject: "Use of English", correct: 51, wrong: 9, skipped: 4, accuracy: 85, trend: 4 },
  { subject: "Mathematics", correct: 47, wrong: 13, skipped: 6, accuracy: 74, trend: 6 },
  { subject: "Physics", correct: 38, wrong: 16, skipped: 8, accuracy: 63, trend: 2 },
  { subject: "Chemistry", correct: 55, wrong: 7, skipped: 3, accuracy: 86, trend: 5 },
];

export const PREVIOUS_ATTEMPTS = [
  { id: "ap-08", name: "Mock Paper 08", date: "12 Feb 2026", score: 286, total: 400, duration: "2h 51m", delta: +14 },
  { id: "ap-07", name: "Mock Paper 07", date: "05 Feb 2026", score: 272, total: 400, duration: "2h 58m", delta: +14 },
  { id: "ap-06", name: "Mock Paper 06", date: "29 Jan 2026", score: 258, total: 400, duration: "3h 00m", delta: -3 },
  { id: "ap-05", name: "Mock Paper 05", date: "22 Jan 2026", score: 261, total: 400, duration: "2h 47m", delta: +13 },
  { id: "ap-04", name: "Mock Paper 04", date: "15 Jan 2026", score: 248, total: 400, duration: "3h 00m", delta: +9 },
];

export const RECOMMENDED = [
  { subject: "Physics", reason: "Lowest accuracy — waves & optics", action: "12 lessons", urgency: "high" },
  { subject: "Mathematics", reason: "Slow pace on geometry items", action: "9 lessons", urgency: "medium" },
  { subject: "Use of English", reason: "Idioms dropping marks", action: "6 lessons", urgency: "low" },
];

export const QUICK_ACTIONS = [
  { id: "cbt", label: "Start a mock", hint: "Timed CBT", icon: "play" },
  { id: "drill", label: "Daily drill", hint: "10 questions", icon: "bolt" },
  { id: "learning", label: "Resume lesson", hint: "Physics · 7 min left", icon: "book" },
  { id: "results", label: "View report", hint: "Mock 08", icon: "chart" },
];

export const ACTIVITY_FEED_SAMPLE =
  "All figures on this screen are sample data for the frontend demonstration.";
