export type Choice = "A" | "B" | "C" | "D";

export type Question = {
  id: string;
  subject: SubjectId;
  topic: string;
  text: string;
  options: Record<Choice, string>;
  answer: Choice;
  explanation: string;
};

export type SubjectId = "english" | "mathematics" | "physics" | "chemistry";

export const SUBJECTS: Record<
  SubjectId,
  { name: string; code: string; colour: string; total: number }
> = {
  english: { name: "Use of English", code: "UTM 101", colour: "#131212", total: 6 },
  mathematics: { name: "Mathematics", code: "UTM 102", colour: "#0b5cab", total: 6 },
  physics: { name: "Physics", code: "UTM 103", colour: "#0E9F6E", total: 5 },
  chemistry: { name: "Chemistry", code: "UTM 104", colour: "#B45309", total: 5 },
};

/**
 * MOCK QUESTION BANK — sample content for the frontend demonstration.
 * Replace with the live item bank when the backend is connected.
 */
export const QUESTIONS: Question[] = [
  {
    id: "e1",
    subject: "english",
    topic: "Lexis & Structure",
    text: "Choose the option nearest in meaning to the word in capital letters: The chairman's statement on the new fee structure was remarkably AMBIGUOUS.",
    options: { A: "Clear", B: "Unclear", C: "Final", D: "Elaborate" },
    answer: "B",
    explanation:
      "Ambiguous means open to more than one interpretation — therefore 'unclear'. 'Elaborate' is close in spelling but means detailed, which is the opposite of what the sentence requires.",
  },
  {
    id: "e2",
    subject: "english",
    topic: "Concord",
    text: "Choose the option that best completes the sentence: Neither the principal nor the teachers ___ aware of the new directive.",
    options: { A: "was", B: "were", C: "is", D: "has been" },
    answer: "B",
    explanation:
      "With 'neither…nor', the verb agrees with the nearer subject. 'Teachers' is plural, so the plural verb 'were' is correct.",
  },
  {
    id: "e3",
    subject: "english",
    topic: "Vowel sound",
    text: "Choose the word that has the same vowel sound as the word printed in capital letters: FOOD.",
    options: { A: "Good", B: "Blood", C: "Moon", D: "Book" },
    answer: "C",
    explanation:
      "FOOD and MOON both carry the long /uː/ sound. 'Good' and 'book' take /ʊ/, while 'blood' takes /ʌ/.",
  },
  {
    id: "e4",
    subject: "english",
    topic: "Idioms",
    text: "The candidate decided to beat about the bush instead of stating his position clearly. This means he was",
    options: {
      A: "searching for something lost",
      B: "avoiding the main point",
      C: "speaking very loudly",
      D: "taking a long route home",
    },
    answer: "B",
    explanation:
      "'To beat about the bush' is an idiom meaning to avoid coming to the point or to talk about unimportant things first.",
  },
  {
    id: "e5",
    subject: "english",
    topic: "Antonyms",
    text: "Choose the word that is opposite in meaning to the word in capital letters: The governor was praised for his GENEROUS donations.",
    options: { A: "Liberal", B: "Miserly", C: "Huge", D: "Public" },
    answer: "B",
    explanation:
      "Generous means giving freely and plentifully; 'miserly' means unwilling to give — its direct antonym. 'Liberal' is a synonym.",
  },
  {
    id: "e6",
    subject: "english",
    topic: "Sentence interpretation",
    text: "The man, together with his sons, ___ proceeding to the farm at dawn.",
    options: { A: "are", B: "is", C: "were", D: "have been" },
    answer: "B",
    explanation:
      "'Together with his sons' is parenthetical and does not affect agreement. The subject 'the man' is singular, so 'is' is correct.",
  },

  {
    id: "m1",
    subject: "mathematics",
    topic: "Indices & Logarithms",
    text: "If log₁₀ 2 = 0.3010, find log₁₀ 5.",
    options: { A: "0.6990", B: "0.6020", C: "0.7010", D: "0.3980" },
    answer: "A",
    explanation:
      "log₁₀ 5 = log₁₀(10 ÷ 2) = 1 − log₁₀ 2 = 1 − 0.3010 = 0.6990.",
  },
  {
    id: "m2",
    subject: "mathematics",
    topic: "Fractions",
    text: "Evaluate: ¾ of ⅖ ÷ 9/10",
    options: { A: "1/3", B: "3/10", C: "2/5", D: "5/6" },
    answer: "A",
    explanation:
      "¾ × ⅖ = 3/10. Dividing by 9/10 gives 3/10 × 10/9 = 30/90 = 1/3.",
  },
  {
    id: "m3",
    subject: "mathematics",
    topic: "Averages",
    text: "The mean of 5, 8, 10, 12 and x is 9. Find the value of x.",
    options: { A: "8", B: "9", C: "10", D: "11" },
    answer: "C",
    explanation: "Mean = sum ÷ 5, so sum = 45. 5 + 8 + 10 + 12 = 35, hence x = 45 − 35 = 10.",
  },
  {
    id: "m4",
    subject: "mathematics",
    topic: "Percentage profit",
    text: "A trader sold an article for ₦4,500 and made a profit of 20%. What was the cost price?",
    options: { A: "₦3,600", B: "₦3,750", C: "₦3,900", D: "₦4,000" },
    answer: "B",
    explanation: "Selling price = 1.20 × CP, so CP = 4500 ÷ 1.20 = ₦3,750.",
  },
  {
    id: "m5",
    subject: "mathematics",
    topic: "Linear equations",
    text: "Solve for x: 2x + 5 = 3x − 7",
    options: { A: "12", B: "−12", C: "2", D: "1/2" },
    answer: "A",
    explanation: "Rearranging: 5 + 7 = 3x − 2x, so x = 12.",
  },
  {
    id: "m6",
    subject: "mathematics",
    topic: "Plane geometry",
    text: "A sector of a circle of radius 7 cm subtends an angle of 60° at the centre. Find its area. (Take π = 22/7)",
    options: { A: "25.67 cm²", B: "24.50 cm²", C: "26.40 cm²", D: "22.00 cm²" },
    answer: "A",
    explanation:
      "Area = θ/360 × πr² = 60/360 × 22/7 × 49 = 1/6 × 154 = 25.67 cm².",
  },

  {
    id: "p1",
    subject: "physics",
    topic: "Mechanics",
    text: "Which of the following is the SI unit of force?",
    options: { A: "Joule", B: "Newton", C: "Watt", D: "Pascal" },
    answer: "B",
    explanation: "Force is measured in newtons (N). A joule is energy, a watt is power, a pascal is pressure.",
  },
  {
    id: "p2",
    subject: "physics",
    topic: "Motion",
    text: "A body moving with uniform velocity has",
    options: {
      A: "increasing acceleration",
      B: "zero acceleration",
      C: "a varying mass",
      D: "a resultant force acting on it",
    },
    answer: "B",
    explanation:
      "Uniform velocity means no change in speed or direction, so acceleration — the rate of change of velocity — is zero and the resultant force is zero.",
  },
  {
    id: "p3",
    subject: "physics",
    topic: "Vectors & scalars",
    text: "Which of the following quantities is a vector?",
    options: { A: "Distance", B: "Speed", C: "Weight", D: "Work" },
    answer: "C",
    explanation:
      "Weight is a force, possessing both magnitude and direction. Distance, speed and work have magnitude only.",
  },
  {
    id: "p4",
    subject: "physics",
    topic: "Waves",
    text: "The bending of light waves as they pass around the edges of an obstacle is called",
    options: { A: "refraction", B: "reflection", C: "diffraction", D: "polarisation" },
    answer: "C",
    explanation:
      "Diffraction is the spreading of waves around obstacles and through apertures. Refraction is a change of direction on entering a new medium.",
  },
  {
    id: "p5",
    subject: "physics",
    topic: "Heat transfer",
    text: "Which mode of heat transfer does not require a material medium?",
    options: { A: "Conduction", B: "Convection", C: "Radiation", D: "Evaporation" },
    answer: "C",
    explanation:
      "Radiation transfers energy by electromagnetic waves and can occur through a vacuum, which is how the Sun heats the Earth.",
  },

  {
    id: "c1",
    subject: "chemistry",
    topic: "Acids & bases",
    text: "The pH of a neutral aqueous solution at 25 °C is",
    options: { A: "0", B: "7", C: "10", D: "14" },
    answer: "B",
    explanation: "At 25 °C, a neutral solution has [H⁺] = [OH⁻] = 10⁻⁷ mol/dm³, giving pH 7.",
  },
  {
    id: "c2",
    subject: "chemistry",
    topic: "Periodic table",
    text: "Which of the following is a noble gas?",
    options: { A: "Nitrogen", B: "Chlorine", C: "Helium", D: "Hydrogen" },
    answer: "C",
    explanation:
      "Helium is in Group 18 with a complete outer shell, making it a noble gas. Nitrogen and chlorine are reactive non-metals.",
  },
  {
    id: "c3",
    subject: "chemistry",
    topic: "Nomenclature",
    text: "The chemical formula of common table salt is",
    options: { A: "KCl", B: "NaCl", C: "CaCO₃", D: "NaOH" },
    answer: "B",
    explanation:
      "Table salt is sodium chloride, NaCl, formed from Na⁺ and Cl⁻ ions. KCl is potassium chloride.",
  },
  {
    id: "c4",
    subject: "chemistry",
    topic: "Reaction kinetics",
    text: "A catalyst increases the rate of a chemical reaction by",
    options: {
      A: "raising the activation energy",
      B: "lowering the activation energy",
      C: "increasing the temperature of the mixture",
      D: "shifting the equilibrium position",
    },
    answer: "B",
    explanation:
      "A catalyst provides an alternative pathway of lower activation energy. It does not change the equilibrium position or the temperature.",
  },
  {
    id: "c5",
    subject: "chemistry",
    topic: "Gas preparation",
    text: "The gas produced when zinc reacts with dilute hydrochloric acid is",
    options: { A: "Oxygen", B: "Chlorine", C: "Hydrogen", D: "Carbon(IV) oxide" },
    answer: "C",
    explanation: "Zn + 2HCl → ZnCl₂ + H₂. Hydrogen gas is evolved and relights a glowing splint.",
  },
];

export const EXAM_META = {
  title: "JAMB UTME — Mock Paper 04",
  code: "AP/JAMB/2025/04",
  durationSeconds: 25 * 60,
  instructions:
    "Answer all questions. Select one option per question. You may revisit and mark questions for review before submitting. The paper submits automatically when the timer expires.",
};

export const REMINDER_ITEMS = [
  {
    id: "r1",
    time: "18:30",
    day: "Today",
    title: "Physics — Waves & Optics revision",
    meta: "25 min · 12 flashcards",
    done: false,
  },
  {
    id: "r2",
    time: "07:00",
    day: "Tomorrow",
    title: "Timed drill — Use of English",
    meta: "30 min · daily drill",
    done: false,
  },
  {
    id: "r3",
    time: "16:00",
    day: "Saturday",
    title: "Full mock — JAMB UTME Paper 05",
    meta: "180 min · 180 questions",
    done: false,
  },
];
