export const ORG = {
  name: "ACQUIRED PREP",
  parent: "Acquired Edu Consult",
  tagline: "Learn Smarter. Prepare Better. Achieve More.",
  email: "support@acquiredprep.ng",
  phone: "09078835850 | 08158206461",
  address: "4, Niran Oyedele Street, Off U-Turn, Abule Egba, Lagos State",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=4+Niran+Oyedele+Street+Off+U-Turn+Abule+Egba+Lagos",
};

export const NAV_LINKS = [
  { label: "Examinations", href: "#/exams" },
  { label: "Learning Centre", href: "#/learning" },
  { label: "Results", href: "#/results" },
  { label: "News", href: "#/news" },
  { label: "How it works", href: "#how" },
];

export const EXAM_CATEGORIES = [
  {
    id: "jamb",
    name: "JAMB UTME",
    full: "Unified Tertiary Matriculation Examination",
    accent: "01",
    blurb:
      "Four subjects, 180 minutes, 180 questions. Reproduce the exact CBT environment used by JAMB — same navigation, same timing, same pressure.",
    subjects: 4,
    questions: 180,
    duration: "180 min",
    years: "2010 – 2025",
    papers: 64,
    progress: 72,
    colour: "#131212",
    tags: ["Use of English", "Mathematics", "Physics", "Chemistry", "Biology", "Literature"],
  },
  {
    id: "waec",
    name: "WAEC",
    full: "West African Examinations Council",
    accent: "02",
    blurb:
      "School Certificate practice across theory, objective and essay sections, marked against the WAEC chief examiner's scheme.",
    subjects: 9,
    questions: 120,
    duration: "150 min",
    years: "2012 – 2025",
    papers: 88,
    progress: 48,
    colour: "#0b5cab",
    tags: ["Mathematics", "English Language", "Biology", "Government", "Economics"],
  },
  {
    id: "neco",
    name: "NECO",
    full: "National Examinations Council",
    accent: "03",
    blurb:
      "SSCE internal and general practice with continuous assessment weighting explained on every completed paper.",
    subjects: 8,
    questions: 100,
    duration: "120 min",
    years: "2013 – 2025",
    papers: 57,
    progress: 31,
    colour: "#0E9F6E",
    tags: ["Mathematics", "English Language", "Chemistry", "Commerce", "Agricultural Science"],
  },
  {
    id: "postutme",
    name: "POST-UTME",
    full: "University Screening Aptitude Test",
    accent: "04",
    blurb:
      "Screening drills modelled on UNN, UI, OAU, FUTO and LASU formats — aptitude, general studies and subject-specific batteries.",
    subjects: 5,
    questions: 50,
    duration: "45 min",
    years: "2021 – 2025",
    papers: 39,
    progress: 60,
    colour: "#B45309",
    tags: ["General Studies", "Quantitative", "Verbal Reasoning", "Current Affairs"],
  },
] as const;

export const WHY = [
  {
    index: "01",
    title: "Built on the real examination format",
    body: "Every drill mirrors the official CBT layout: one question at a time, a live countdown, an OMR-style navigator and no way to see your score until you submit. You practise the interface you will sit in front of.",
  },
  {
    index: "02",
    title: "Answers you can actually defend",
    body: "Each question carries a worked explanation and the syllabus topic it belongs to, so a wrong answer becomes a revision note instead of a guess you never revisit.",
  },
  {
    index: "03",
    title: "Progress measured, not assumed",
    body: "Score trajectories, subject strength, speed per question and improvement over your last five attempts — the numbers a serious candidate needs to decide what to study next.",
  },
  {
    index: "04",
    title: "Prepared by people who teach",
    body: "Content is reviewed by qualified secondary-school educators and ex-CBT hall invigilators under Acquired Edu Consult, then versioned against the current syllabus.",
  },
];

export const FEATURES = [
  {
    title: "Timed CBT engine",
    body: "Question palette, mark-for-review, auto-submit on expiry and full keyboard navigation.",
    icon: "timer",
  },
  {
    title: "Worked explanations",
    body: "Every item is followed by the reasoning, not just the correct letter.",
    icon: "book",
  },
  {
    title: "Performance analytics",
    body: "Subject-level accuracy, pace, and attempt-over-attempt improvement.",
    icon: "chart",
  },
  {
    title: "Structured learning paths",
    body: "Six-week routes from syllabus to mock, sequenced by what you keep getting wrong.",
    icon: "route",
  },
  {
    title: "Saved & recent lessons",
    body: "Pick up exactly where you stopped, on any device, without losing your place.",
    icon: "bookmark",
  },
  {
    title: "Study reminders",
    body: "Gentle scheduled prompts that respect your timetable and exam date.",
    icon: "bell",
  },
];

export const STEPS = [
  {
    index: "01",
    title: "Create your candidate profile",
    body: "Choose your target examination, examination year and the four subjects you will be sitting. It takes under a minute and shapes everything downstream.",
  },
  {
    index: "02",
    title: "Sit a diagnostic paper",
    body: "A short timed paper establishes your baseline per subject so the platform knows where the gaps are before it recommends anything.",
  },
  {
    index: "03",
    title: "Practise in the real format",
    body: "Daily drills and full-length mocks run inside the same interface as the examination hall — timed, sectional and unforgiving in the right way.",
  },
  {
    index: "04",
    title: "Read your results, adjust, repeat",
    body: "Every submission produces a report: what improved, what slipped, and the three topics to attack before your next attempt.",
  },
];

/** Sample data — clearly labelled figures for demonstration. */
export type Stat = {
  value: number;
  suffix: string;
  label: string;
  note: string;
  decimals?: number;
};

export const STATS: Stat[] = [
  { value: 24810, suffix: "", label: "Candidates prepared", note: "sample figure", decimals: 0 },
  { value: 1.4, suffix: "M", label: "Questions answered", note: "sample figure", decimals: 1 },
  { value: 87, suffix: "%", label: "Improved after six mocks", note: "sample figure", decimals: 0 },
  { value: 64, suffix: "", label: "Subject combinations", note: "sample figure", decimals: 0 },
];

export const TESTIMONIALS = [
  {
    quote:
      "I had never used a real CBT terminal before the day of my JAMB. Practising here meant the hall felt like somewhere I had already been. I finished Use of English with eleven minutes to spare.",
    name: "Chiamaka Obi",
    role: "Admitted, Nnamdi Azikiwe University — Medicine",
    year: "UTME 2025 · Score 312",
    initials: "CO",
  },
  {
    quote:
      "The explanations are the actual product. I stopped memorising letters and started understanding why option C was wrong, which is the only reason my Physics moved from 48 to 71.",
    name: "Tunde Adeyemi",
    role: "Final year, Federal Polytechnic Ilare — Electrical Engineering",
    year: "UTME 2024 · Score 274",
    initials: "TA",
  },
  {
    quote:
      "My WAEC mock results were inconsistent until the performance chart showed me I was losing marks on timing, not knowledge. Slowing down on Section B changed everything.",
    name: "Fatima Yusuf",
    role: "SS III, Federal Government College Enugu",
    year: "WAEC 2025 · 7 distinctions",
    initials: "FY",
  },
];

export const FAQS = [
  {
    q: "Is ACQUIRED PREP connected to JAMB, WAEC or NECO?",
    a: "No. ACQUIRED PREP is an independent preparation platform operated by Acquired Edu Consult. We are not affiliated with, endorsed by, or connected to JAMB, WAEC, NECO or any university. Our papers are original practice material modelled on the published formats.",
  },
  {
    q: "How close is the practice interface to the real thing?",
    a: "It reproduces the structure of the official computer-based test: a fixed countdown, one question at a time, a colour-coded question palette, mark-for-review, and submission confirmation. The layout is intentionally familiar so nothing surprises you on examination day.",
  },
  {
    q: "Do I need to pay before I can start?",
    a: "The diagnostic paper, a daily drill and every learning resource on this demo are open. Full-length mocks and past-paper archives are planned for the paid tier — pricing will be published before launch. No payment is processed on this frontend.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Yes. The platform is built mobile-first for Android and iPhone, including the examination interface — the question palette collapses into a drawer and every tap target stays comfortably above 40px.",
  },
  {
    q: "Does it work without a data connection?",
    a: "Not yet. The app is prepared for Progressive Web App installation and will cache lessons once offline support is implemented and tested. We will not claim offline capability until it genuinely works.",
  },
  {
    q: "Who writes the questions?",
    a: "Qualified secondary-school educators and subject specialists under Acquired Edu Consult, reviewed against the current syllabus and versioned each academic session. Every item carries its topic tag and a worked solution.",
  },
];
