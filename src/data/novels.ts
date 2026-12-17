/**
 * Wounds to Wings — chapter study guide.
 *
 * Every claim here is taken from the published chapter summaries of the novel
 * (the text postdates this project's training data, so nothing below is written
 * from memory). Each chapter carries its page range and the specific, examinable
 * detail — names, numbers, page references — because that is what JAMB actually
 * asks: "how many blocks", "which grade was the exception", "who drove".
 *
 * The `questions` count on each chapter is derived at runtime from the bank, not
 * stored here, so the guide can never claim a quiz that does not exist.
 */

export type Chapter = {
  n: number;
  title: string;
  pages: string;
  /** One line a student could put on a flashcard. */
  gist: string;
  /** The events that get asked about, in order. */
  beats: string[];
  /** Names, numbers and objects worth memorising. */
  details: string[];
  /** What the chapter is doing beyond its plot — where the essay marks live. */
  soWhat: string;
};

export type Novel = {
  title: string;
  subtitle: string;
  author: string;
  year: string;
  exams: string[];
  /** The title picture — a quiet cover, not a stock photo. */
  cover: { from: string; to: string; ink: string };
  /** The real published jacket, when we have it. Wins over the designed cover. */
  coverImage?: string;
  blurb: string;
  setting: string;
  narrator: string;
  characters: { name: string; role: string }[];
  themes: { name: string; note: string }[];
  chapters: Chapter[];
  /** How many questions JAMB is expected to set on the text. */
  expectedInExam: number;
};

export const NOVELS: Novel[] = [
  {
    title: "Wounds to Wings",
    subtitle: "A Journey of Reclamation and Rise",
    author: "Samuel Adekoya",
    year: "2027",
    exams: ["JAMB"],
    cover: { from: "#fbb708", to: "#ee7d04", ink: "#1f0b08" },
    coverImage: "/img/wounds-to-wings-cover.jpg",
    blurb:
      "Ade Deji scores eight As and one B in his WAEC — the result of a boy who intends to become an ophthalmologist. On the trip his father takes him on to celebrate, his father dies in the car. What follows is not a story about grief so much as a story about paperwork, wages, receipts and other people's decisions: who feeds him, who suspects him, who believes him.",
    setting: "Contemporary urban South-Western Nigeria. Yoruba proverbs and adages run through the narration.",
    narrator: "Ade, in the first person",
    characters: [
      { name: "Ade Deji", role: "The narrator. Brilliant, poor, and stubbornly honest. Ends as an ophthalmologist." },
      { name: "Mr Mike", role: "Ade's father. Calls him \"Doctor\". Dies of asphyxia after a laryngospasm following a seizure at the wheel." },
      { name: "Uncle Deji", role: "Takes Ade in, then turns on him. Struggles with addiction by the final chapter." },
      { name: "Mrs Deji", role: "Rules the household on legal earnings and a drinks business. Accuses Ade, and is later operated on by him." },
      { name: "Simi", role: "Cousin. Brings Ade medical books every Friday and connects him to Mr Fredrick." },
      { name: "David", role: "Cousin. Names the powder \"cocaine\". Later abroad on a scholarship and out of contact." },
      { name: "Mr Fredrick", role: "Simi's school counsellor. Teaches Ade SMART goals, gives him books and a Nokia with a memory card." },
      { name: "Jerry", role: "Friend from a bitten doughnut. Chooses armed robbery; by the end he is injured and awaiting trial." },
      { name: "Nagoma Maikasua", role: "Mrs Bunmi's driver, mistaken for a gateman. Owns a poultry business and a water factory." },
      { name: "Mrs Bunmi", role: "Chairperson and largest shareholder of De-Classic Group. Tried for poisoning Clara and acquitted. Adopts Ade." },
      { name: "Dominic Otche", role: "Complainant. The man at the hotel gate whose confession Ade records." },
      { name: "Barrister Tony Otche", role: "Dominic's brother; prosecutes Mrs Bunmi." },
      { name: "Barrister Jide Bode", role: "Defence counsel. Draws the lesson about silence and corruption." },
      { name: "Clara", role: "Mrs Bunmi's friend and business partner; the alleged victim." },
    ],
    themes: [
      { name: "Resilience", note: "Ade's progress is never a single leap — it is wages, receipts and books bought one at a time." },
      { name: "Integrity vs. shortcuts", note: "Ade and Jerry are the same boy with different answers to the same offer." },
      { name: "Mentorship", note: "Mr Fredrick, Nagoma, Mrs Bunmi — each one hands Ade a specific tool, not encouragement." },
      { name: "Injustice and silence", note: "Ade is disbelieved at home and believed in court; the novel argues that staying silent costs someone else." },
      { name: "Forgiveness", note: "The final operation is a forgiveness the plot earns, not one it announces." },
    ],
    expectedInExam: 15,
    chapters: [
      {
        n: 1,
        title: "Reality Check",
        pages: "pp. 4–11",
        gist: "Ade's results earn a zoo trip; the trip kills his father.",
        beats: [
          "Ade records eight As and one B in WAEC. The zoo outing is his reward.",
          "Mr Mike, Uncle Deji and Ade set out. Mr Mike has a seizure at the wheel and Uncle Deji takes control of the car.",
          "A flashback: Ade meets Jerry by paying for a doughnut Jerry has already bitten into but cannot pay for.",
          "Mr Mike's parable of Ara and Agbara — ten blocks in ten days.",
          "Mr Mike argues that a score means little without knowing the opportunity behind it.",
        ],
        details: ["8 As, 1 B", "Ten blocks in ten days", "Uncle Deji drives", "The doughnut is already bitten"],
        soWhat: "The chapter plants two ideas the whole novel pays off: steady effort beats the rush (Ara), and achievement is judged against opportunity (the 60/60 example).",
      },
      {
        n: 2,
        title: "Fragility",
        pages: "pp. 12–15",
        gist: "The autopsy names the cause; Ade loses the last parent he had.",
        beats: [
          "Ade tries to stop Uncle Deji telephoning home, as if not saying it would keep it untrue.",
          "The autopsy gives the cause: asphyxia following a laryngospasm that obstructed his airway.",
          "Ade privately asks whether his own request for the outing caused the tragedy.",
          "Mr Mike used to call him \"Doctor\" and ask to see his licence.",
          "Ade's vocation is traced to a blind drummer whose eye condition was diagnosed too late.",
          "Ade's mother is already dead; he moves into Uncle Deji's household with Mrs Deji, David and Simi.",
        ],
        details: ["Asphyxia after a laryngospasm", "\"Doctor\"", "The blind drummer", "Mother already dead", "Lives with David and Simi"],
        soWhat: "\"Fragility\" works twice: a death can be sudden, and the security behind a child's life can vanish just as fast.",
      },
      {
        n: 3,
        title: "The Tides",
        pages: "pp. 16–22",
        gist: "Ade trains in graphic design, hawks drinks, and has his wages spent for him.",
        beats: [
          "Ade chooses graphic design training rather than plain paid work.",
          "Mrs Deji's authority rests on her legal earnings and a drinks business.",
          "Ade works toward a ₦50,000 used laptop: ₦30,000 expected wages, ₦9,000 from drinks.",
          "Amaka, a fellow trainee, lends him nursing textbooks.",
          "Mr Fredrick gives ₦5,000; Mr Gideon pledges ₦6,000.",
          "Mrs Deji produces a ₦46,000 food receipt and says she topped up his wages and spent the total on food.",
          "Simi brings medical books every Friday and introduces him to Mr Fredrick.",
        ],
        details: ["Laptop ₦50,000", "Wages ₦30,000", "Drinks ₦9,000", "Fredrick ₦5,000", "Gideon ₦6,000", "Receipt ₦46,000"],
        soWhat: "The numbers are the chapter. Ade's escape is costed line by line, and the one large sum is taken by someone else's arithmetic.",
      },
      {
        n: 4,
        title: "Reasons and Reality",
        pages: "pp. 23–30",
        gist: "A mentor hands Ade a method, a phone — and then a bag is searched.",
        beats: [
          "Mr Fredrick writes a schedule on a sticky note and teaches SMART goals.",
          "He gives Ade books and buys his drinks so hawking does not eat the reading time.",
          "The gift of a Nokia phone with a memory card — the device that later decides a trial.",
          "The parable of the hunter and the wolf: endurance first, then the villagers' hunger, and scars as what the ordeal taught him.",
          "Searching for missing jewellery, Mrs Deji claims white powder is in Ade's bag; David calls it cocaine.",
          "Uncle Deji threatens to call the NDLEA and Ade is ordered out.",
        ],
        details: ["S.M.A.R.T.", "Nokia + memory card", "Hunter, wolf, scars", "White powder", "NDLEA threat"],
        soWhat: "The novel's central irony sits here: the boy is given the tools to rise in the same chapter he is thrown out.",
      },
      {
        n: 5,
        title: "Through the Milestone",
        pages: "pp. 31–36",
        gist: "Homeless, Ade refuses a gang and records a killer by accident.",
        beats: [
          "Ade returns to find Mr Fredrick has moved.",
          "He rests outside the Pathfinder Orphanage — where his mother grew up and met his father.",
          "Jerry admits his money comes from armed robbery and invites Ade in, appealing to his javelin arm.",
          "Ade refuses and is threatened at gunpoint; he leaves.",
          "Sheltering by a hotel gate, he switches on the recorder to sing to himself — and captures Dominic Otche admitting to a killing.",
          "Ade has no idea yet what the recording will be worth.",
        ],
        details: ["Mr Fredrick has moved", "Pathfinder Orphanage", "Jerry: armed robbery", "Javelin", "Recording of Dominic Otche"],
        soWhat: "The recording is not luck in the plot's terms: refusing Jerry is what puts Ade at that gate.",
      },
      {
        n: 6,
        title: "Gratitude",
        pages: "pp. 37–40",
        gist: "A stranger feeds him — and turns out to be somebody.",
        beats: [
          "Nagoma Maikasua finds Ade asleep outside the hotel and offers food, water and work.",
          "Ade had taken him for the gateman; he is Mrs Bunmi's driver, covering the gate that day.",
          "Nagoma owns a poultry business and a water factory and offers Ade work.",
          "Mrs Bunmi encouraged him to build something his children could inherit; he still drives for her out of loyalty.",
          "Nagoma explains that Mrs Bunmi is in detention pending a case, and plans to attend court.",
          "Ade asks to go with him.",
        ],
        details: ["Nagoma Maikasua", "Driver, not gateman", "Poultry + water factory", "Mrs Bunmi in detention"],
        soWhat: "The chapter's title is exact. After chapters of receiving, Ade takes the first step toward giving.",
      },
      {
        n: 7,
        title: "The Verdict",
        pages: "pp. 41–44",
        gist: "Ade testifies, and the boy nobody believed becomes the one who is believed.",
        beats: [
          "Mrs Bunmi is accused of poisoning Clara, her friend and business partner; Dominic Otche is the complainant.",
          "Barrister Tony Otche prosecutes; Barrister Jide Bode defends.",
          "The prosecution's points: she served the drinks, refused help, replaced them, and did not drink.",
          "The defence: she does not drink alcohol and replaced the bottles to keep the hotel's stock accounts accurate.",
          "When Zani, a room-service employee, testifies, Ade recognises Dominic as the man at the hotel gate.",
          "The recording is muffled; the bailiff's audio equipment makes it clear. Mrs Bunmi is acquitted.",
          "Ade testifies because silence would weigh on his conscience.",
        ],
        details: ["Clara poisoned", "Dominic complainant", "Tony Otche prosecutes", "Jide Bode defends", "Zani", "Muffled audio, bailiff's equipment"],
        soWhat: "The trial mirrors Ade's eviction: at home an allegation was enough, in court the evidence is heard.",
      },
      {
        n: 8,
        title: "The Written Words",
        pages: "pp. 45–48",
        gist: "The bottle swap is explained; Ade gains a family and a course.",
        beats: [
          "Mrs Bunmi was chairperson and largest shareholder of De-Classic Group; the partners met over a private contract worth millions of dollars.",
          "She served the hotel's chilled wine, then replaced it with wine she had brought.",
          "Dominic claimed she poisoned Clara to increase her share of the business and the contract.",
          "Mrs Bunmi says losing her freedom showed her who cared for her regardless of her position.",
          "Barrister Jide Bode draws the lesson: silence in the face of corruption can cost someone else their future.",
          "Mrs Bunmi offers to adopt Ade; the papers are signed and she provides books and preparatory classes.",
          "Ade gains admission to Medicine and Surgery, becomes an ophthalmologist, and later establishes a private hospital.",
        ],
        details: ["De-Classic Group", "Chairperson + largest shareholder", "Bottle swap explained", "Adoption", "Medicine and Surgery"],
        soWhat: "\"The Written Words\" covers both the contract and the adoption — the documents that change a life are legal ones.",
      },
      {
        n: 9,
        title: "The Four Letters of 'Love'",
        pages: "pp. 49–54",
        gist: "Mrs Bunmi's analogy, and a traffic-light reunion.",
        beats: [
          "Celebrating the completion of Ade's hospital, Mrs Bunmi suggests visiting prisoners — she knows what recognition means to someone held.",
          "Her analogy: water is love; it lets the seed grow, but what grows depends on the seed — a person's other qualities.",
          "Ade remembers a brief school relationship he began after friends taunted him; she uses it to show how surroundings shape early choices.",
          "At a traffic light Ade buys an orange from a young hawker, then recognises Simi selling cold drinks between cars.",
        ],
        details: ["Water = love", "Fruit = other qualities", "Hospital completed", "Simi at the traffic light"],
        soWhat: "The analogy is the most quotable thing in the book, and the traffic light puts Ade back where he started — now buying rather than selling.",
      },
      {
        n: 10,
        title: "The Cost of Freedom",
        pages: "pp. 55–60",
        gist: "Jerry, in prison, sees what the shortcut cost.",
        beats: [
          "Officer Duke guides the visit; the prisoners are Tope, Jimmy, Emeka and Bayo.",
          "Jimmy's artwork \"Home Away from Home\" shows a padlock and key — his hope of release.",
          "Jimmy is serving 15 years for a cocaine-related trafficking offence and admits he still struggles with addiction.",
          "Ade suggests a constructive habit such as regular exercise.",
          "Jimmy's offence recalls the cocaine allegation that drove Ade out of Uncle Deji's house.",
          "Jerry, injured and awaiting trial, says he wasted his potential and wishes he had listened.",
          "When Jerry falls, Ade reaches for him through the bars.",
        ],
        details: ["Officer Duke", "Tope, Jimmy, Emeka, Bayo", "\"Home Away from Home\"", "Padlock and key", "15 years", "Hand through the bars"],
        soWhat: "Freedom here means two things: release from a cell, and the ability to act on your intentions when a habit has taken hold.",
      },
      {
        n: 11,
        title: "Collision",
        pages: "pp. 61–64",
        gist: "Ade operates on the woman who threw him out.",
        beats: [
          "Simi comes to Ade because Mrs Deji has lost her sight.",
          "The cause: complications after surgery for endophthalmitis; a B-scan confirms complete retinal detachment in both eyes.",
          "The household is strained: the drinks business has lost money, Uncle Deji struggles with addiction, David is abroad and out of contact.",
          "Ade estimates a 30 per cent chance and leads a five-hour operation.",
          "At first there is no evidence she can perceive light; she later reports blurry vision and improves over the following month.",
          "Mrs Deji apologises when she learns who operated; Ade forgives her, and Uncle Deji expresses regret.",
          "Simi's distress returns him to the hospital where his father died — where he could once only wait, and can now help.",
        ],
        details: ["Endophthalmitis", "Bilateral retinal detachment", "30 per cent", "Five-hour operation", "Apology and forgiveness"],
        soWhat: "The ending is structural, not sentimental: the same hospital, the same waiting, a different Ade.",
      },
    ],
  },
];

export function getNovel(slug: string): Novel | undefined {
  return NOVELS.find((n) => novelSlug(n.title) === novelSlug(decodeURIComponent(slug)));
}

export function novelSlug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
