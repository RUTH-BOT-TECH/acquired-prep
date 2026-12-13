/* ============================================================
   News for candidates.

   Written from JAMB's own bulletins and the national dailies that carried
   them, not invented. Every entry here is something a 2027 candidate has to
   act on, and every date is sourced.

   Editing: add an object to POSTS. `date` is ISO (YYYY-MM-DD) so the list can
   sort itself; `body` is an array of paragraphs, and a paragraph that starts
   with "• " renders as a bullet.
   ============================================================ */

export type NewsPost = {
  slug: string;
  tag: "JAMB" | "Deadline" | "Syllabus" | "Study" | "WAEC" | "Admission";
  title: string;
  excerpt: string;
  date: string; // ISO — the list sorts on this, newest first
  read: string;
  body: string[];
  source?: { label: string; url: string };
  /** Shown in a highlighted box above the body. */
  notice?: string;
};

export const POSTS: NewsPost[] = [
  {
    slug: "jamb-registration-open",
    tag: "Deadline",
    title: "2027 UTME registration is open — and it closes on 17 January",
    excerpt:
      "Registration began at accredited CBT centres on 7 December 2026. e-PINs stop on 15 January, forms close on 17 January, and you must indicate a mock before 20 December.",
    date: "2026-12-13",
    read: "4 min",
    notice:
      "If you want the mock UTME, you must choose it before 20 December 2026. You cannot add it later — the fee is non-refundable and the choice is locked at registration.",
    body: [
      "JAMB opened registration for the 2027 Unified Tertiary Matriculation Examination at accredited CBT centres on 7 December 2026. Candidates who completed the optional home-based pre-registration can go straight to a centre for biometric capture.",
      "The windows, from JAMB's official timetable:",
      "• Sale of UTME e-PINs: 3 December 2026 – 15 January 2027",
      "• Registration at CBT centres: 7 December 2026 – 17 January 2027",
      "• Deadline to choose the mock: 20 December 2026",
      "• Mock UTME: 20 February 2027",
      "• Main UTME: 15 – 25 March 2027",
      "• Direct Entry documents: 18 January – 10 March 2027",
      "Registration runs two days past the end of e-PIN sales, so you must buy your PIN by 15 January and finish at a centre by 17 January. Do not leave it to the final week: centres fill up, and a candidate who cannot get a slot in their preferred town is posted where one exists.",
      "The fees have not changed. UTME without the mock costs ₦7,200; with the mock it is ₦8,700. NCE and non-technology agricultural ND candidates pay ₦4,200 and register directly without an e-PIN.",
      "Payments are cashless. JAMB has said repeatedly that no cash is accepted at centres, and that nobody should pay a cybercafé or an agent for the pre-registration service — it is free at prereg.jamb.gov.ng.",
    ],
    source: {
      label: "JAMB — 2027 UTME activity schedule",
      url: "https://www.jamb.gov.ng/",
    },
  },
  {
    slug: "how-to-register",
    tag: "JAMB",
    title: "How to register, step by step — without paying an agent",
    excerpt:
      "Profile code from your NIN, then the e-PIN, then pre-registration, then biometrics at a centre. Five steps, and three of them you can do from your phone.",
    date: "2026-12-12",
    read: "5 min",
    body: [
      "The registration process has five stages. Three of them you can do yourself from home; only the biometric capture has to happen in person.",
      "1. Generate your profile code. Send your 11-digit NIN by SMS to 55019 or 66019 in the format NIN followed by a space and the number. It must come from your own phone number, and that number cannot have been used for another candidate. A ₦100 charge applies and JAMB replies with a 10-character profile code.",
      "2. Buy your e-PIN. Take the profile code to any approved outlet — participating banks, mobile money operators, microfinance banks. Say whether you want the mock before you pay, because you cannot change it afterwards and the fee is not refunded.",
      "3. Complete pre-registration (optional but worth it). Go to prereg.jamb.gov.ng, enter your NIN and profile code, and fill in the form from home. The portal pulls your biodata from NIMC, so any error in your name or date of birth on your NIN record will follow you here.",
      "4. Visit an accredited CBT centre for biometrics. This is compulsory. Passport photographs are not accepted in place of physical capture, and a candidate whose biometric verification fails on exam day is barred from the hall.",
      "5. Check everything before you submit. Your institution, your course and your subject combination. A wrong subject combination can make you ineligible for your course even with a high score — check the requirements on JAMB's IBASS eligibility checker at eligibility.jamb.gov.ng before you commit.",
      "One thing candidates get wrong every year: your O'Level results must be uploaded to the JAMB portal once they are available. Institutions cannot recommend a candidate whose results are not uploaded, no matter how well they scored.",
    ],
    source: {
      label: "JAMB pre-registration portal",
      url: "https://prereg.jamb.gov.ng/",
    },
  },
  {
    slug: "age-requirement",
    tag: "Admission",
    title: "The 16-year rule, and the exception almost nobody qualifies for",
    excerpt:
      "You must be 16 by 30 September 2027. Under-16 candidates can still sit, but they need 80% in four separate assessments before their result is released.",
    date: "2026-12-11",
    read: "3 min",
    body: [
      "To be admitted through the 2027 UTME you must be at least 16 years old by 30 September 2027. That is the rule, and it is enforced on admission rather than on registration — which is where the confusion starts.",
      "Under-16 candidates are allowed to register and sit the exam. But their result is released only for them to see their performance. To have that result accepted for admission they must score at least 80% in each of four separate assessments: the UTME itself, the Post-UTME, the SSCE, and JAMB's own exceptional candidates' assessment.",
      "80% in all four is an exceptionally high bar — roughly a 320 in UTME plus near-perfect SSCE grades plus a strong post-UTME. In practice very few candidates clear it.",
      "If you are under 16, plan on the following year. Registering and sitting does not reserve a place, and a result you cannot use for admission is a wasted fee.",
    ],
    source: {
      label: "JAMB 2027 admission guidelines",
      url: "https://www.jamb.gov.ng/news",
    },
  },
  {
    slug: "subject-combination",
    tag: "Admission",
    title: "The mistake that costs candidates admission with a high score",
    excerpt:
      "A 280 with the wrong subject combination loses to a 220 with the right one. Check before you submit, not after.",
    date: "2026-12-10",
    read: "3 min",
    body: [
      "Every year candidates score well and still fail to get the course they wanted, because of a subject combination chosen at registration. It is the single most common avoidable error in the process.",
      "Medicine, for example, generally requires English, Biology, Chemistry and Physics. A candidate who registers English, Biology, Chemistry and Agricultural Science has the same four science subjects but is not eligible for Medicine at most institutions — and the combination is locked at registration.",
      "Check before you submit:",
      "• JAMB's IBASS eligibility checker at eligibility.jamb.gov.ng lets you pick an institution and a course, enter your O'Level grades, and see the exact UTME combination required.",
      "• Requirements vary between universities, even for the same course. A combination accepted at one may be rejected at another.",
      "• Some courses also require specific O'Level credits beyond the four UTME subjects.",
      "This check takes ten minutes and it happens before you pay. Doing it afterwards is impossible.",
    ],
    source: {
      label: "JAMB IBASS eligibility checker",
      url: "https://eligibility.jamb.gov.ng",
    },
  },
  {
    slug: "dont-pay-for-admission",
    tag: "Admission",
    title: "Nobody can sell you admission. Here is how the real process works",
    excerpt:
      "Admissions go through CAPS, and only CAPS. Anyone offering a guaranteed place for money is taking yours.",
    date: "2026-12-09",
    read: "3 min",
    body: [
      "Every registration season brings the same offers: a guaranteed admission, a way to upgrade a score, a 'connection' who can move your name up the list. All of it is fraud.",
      "Admission into Nigerian tertiary institutions is processed through JAMB's Central Admissions Processing System, CAPS. A candidate accepts or rejects an offer there and nowhere else. No institution can admit you outside it, and no individual can put your name into it.",
      "JAMB has warned specifically against promises of guaranteed admission, special assistance in the exam hall, and offers to manipulate UTME scores.",
      "The practical rule: if anyone asks you to pay them personally for admission, or outside an approved bank or JAMB portal, it is a scam — including when the person appears to work at the institution you want.",
      "Check your own admission status on CAPS after results are released. Do not rely on a text message from a number you do not recognise telling you that you have been admitted.",
    ],
    source: {
      label: "JAMB CAPS",
      url: "https://www.jamb.gov.ng/news",
    },
  },
  {
    slug: "study-plan-92-days",
    tag: "Study",
    title: "92 days: what to actually do between now and 15 March",
    excerpt:
      "You have just over three months. That is enough to move a score by a hundred marks — but only if you stop reading and start sitting papers.",
    date: "2026-12-13",
    read: "5 min",
    body: [
      "The main UTME opens on 15 March 2027. From today that is 92 days.",
      "Most candidates who miss their target do not lack content. They lose marks to the clock: forty questions in a subject in thirty-something minutes means a slow reader runs out of time on material they actually know.",
      "A schedule that works:",
      "• Now to mid-January: cover ground. One subject per week, past questions only — read the explanation for every question you get wrong, including the ones you guessed correctly.",
      "• Mid-January to mid-February: timed practice. Full subject papers with a clock, no pausing. Your score here is usually 30–50 marks below your untimed score, and closing that gap is the whole exercise.",
      "• Mid-February to early March: full mock papers under exam conditions. Sit the mock on 20 February if you registered for it — it is the closest thing to the real thing you will get.",
      "• Last two weeks: nothing new. Re-read your own wrong answers and protect your sleep.",
      "Use the CBT simulator here rather than paper. The real exam is on a screen with a timer, and the candidates who underperform most are those who had never used the interface until the morning of the exam.",
    ],
  },
  {
    slug: "mock-exam-worth-it",
    tag: "JAMB",
    title: "Is the ₦1,500 mock worth it?",
    excerpt:
      "It puts you in a real CBT hall, on real hardware, under the real clock. For a first-time candidate, yes.",
    date: "2026-12-08",
    read: "2 min",
    body: [
      "The optional mock UTME holds on 20 February 2027 and adds ₦1,500 to your registration — ₦8,700 instead of ₦7,200.",
      "What you get for it is a full rehearsal in an actual CBT centre: the same kind of machine, the same interface, the same timer, other candidates around you. For a candidate sitting the exam for the first time, that removes a variable that has wrecked scores before.",
      "What it is not is a predictor. The mock is usually easier than the real paper and its score means little on its own.",
      "Two practical notes. You must opt in before 20 December 2026 — it cannot be added at the centre afterwards. And the mock holds only in towns you selected, so check that a centre exists near you before you pay for it.",
    ],
    source: {
      label: "JAMB 2027 timetable",
      url: "https://www.jamb.gov.ng/",
    },
  },
];

/** Newest first. */
export const sortedPosts = [...POSTS].sort((a, b) => (a.date < b.date ? 1 : -1));
