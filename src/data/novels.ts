import { WAEC_NOVELS } from "./waecNovels";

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
  /** Subject containing the question set; defaults to English for legacy guides. */
  subject?: string;
  /** Non-chapter study units are explicitly labelled as sections. */
  guideUnit?: "chapter" | "section";
};

export const NOVELS: Novel[] = [
  {
    title: "Wounds to Wings",
    subject: "English",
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
  {
    title: "Things Fall Apart",
    subject: "Literature in English",
    subtitle: "The classic novel of African literature",
    author: "Chinua Achebe",
    year: "",
    exams: ["Arts"],
    cover: { from: "#65b078", to: "#2f7d52", ink: "#0f2417" },
    coverImage: "/img/things-fall-apart-cover.jpg",
    blurb:
      "Okonkwo is a great man of Umuofia — a wrestler, a warrior, a farmer with three wives — determined never to be weak like his father Unoka. Then colonial rule and a new religion arrive in Nigeria, and his family, his clan and his own pride come apart. Published in 1958, it is the most widely read African novel ever written.",
    setting:
      "Umuofia, a cluster of Igbo villages in south-eastern Nigeria, at the point of colonial contact in the late 19th century.",
    narrator: "Third person, following Okonkwo closely; Igbo proverbs and idiom carry the narration.",
    characters: [
      { name: "Okonkwo", role: "The central figure. A self-made great man whose fear of weakness becomes fatal." },
      { name: "Unoka", role: "Okonkwo's father. A gentle debtor and flute-player whose weakness shapes his son's whole life." },
      { name: "Nwoye", role: "Okonkwo's sensitive son. Converts to the new religion; his father disowns him." },
      { name: "Ikemefuna", role: "The boy given to Umuofia as a peace offering. Calls Okonkwo father; Okonkwo kills him." },
      { name: "Ezinma", role: "Ekwefi's only surviving child. The one person who reaches Okonkwo's tenderness." },
      { name: "Ekwefi", role: "Okonkwo's second wife, once a famous beauty who ran to him. Mother of Ezinma." },
      { name: "Obierika", role: "Okonkwo's thoughtful friend. The novel's quiet critic of custom — and its final judge." },
      { name: "Uchendu", role: "Okonkwo's maternal uncle. Receives him in exile and teaches the proverb of the motherland." },
      { name: "Chielo", role: "Priestess of Agbala, the Oracle of the Hills and the Caves. Carries Ezinma through the night." },
      { name: "Ogbuefi Ezeudu", role: "The old warrior who warns Okonkwo about Ikemefuna. At his funeral, Okonkwo's gun kills a boy." },
      { name: "Mr Brown", role: "The patient first missionary. Wins converts with schools and restraint." },
      { name: "Reverend James Smith", role: "Mr Brown's strict successor. Under him, the converts overreach." },
      { name: "Enoch", role: "The zealous convert who unmasks an egwugwu and sets the final conflict alight." },
      { name: "The District Commissioner", role: "The colonial officer. Ends the book planning his own account of it all." },
    ],
    themes: [
      { name: "Tradition vs. change", note: "The clan is not romanticised, and the change is not welcomed — the novel holds both truths at once." },
      { name: "Colonialism & religion", note: "The white man 'came quietly and peaceably with his religion' and won the clan's brothers." },
      { name: "Masculinity & fear", note: "Every great act of Okonkwo's is aimed at not being his father — including the acts that ruin him." },
      { name: "Justice & custom", note: "Twin-killing, widow rites, the osu — questioned inside the clan by Obierika, before any outsider arrives." },
      { name: "Fate & the chi", note: "A man's personal god answers his own force of will — for rise and for ruin." },
    ],
    chapters: [
      {
        n: 1,
        title: "The Fame of Okonkwo",
        pages: "Ch. 1",
        gist: "Umuofia's greatest living wrestler — and the father he swore never to become.",
        beats: [
          "Okonkwo's fame rests on a wrestling victory over 'the Cat' — the greatest match the nine villages had seen.",
          "His father Unoka: gentle, debt-ridden, a flute-player; he died of a swelling disease and was cast into the Evil Forest.",
          "Okonkwo clears his own bush, share-crops, and builds a farm by eighteen — driven by one fear: resembling Unoka.",
        ],
        details: ["Unoka and the flute", "The Evil Forest", "The wrestling match", "The fear of weakness"],
        soWhat: "The engine of the whole book: greatness and terror of weakness share one root.",
      },
      {
        n: 2,
        title: "Ikemefuna Comes to Umuofia",
        pages: "Ch. 2",
        gist: "A boy arrives as a peace offering — and calls Okonkwo father.",
        beats: [
          "A woman of Umuofia is killed in Mbaino; the clan demands settlement: a virgin boy and a girl.",
          "The boy, Ikemefuna, is placed in Okonkwo's household; he is quiet, afraid, and slowly at home.",
          "The elders tell Okonkwo to take no part in any killing of the boy: 'he calls you father'.",
        ],
        details: ["Ikemefuna", "Mbaino", "Nwoye", "He calls you father"],
        soWhat: "Kindness enters Okonkwo's house through an arrangement made for killing.",
      },
      {
        n: 3,
        title: "The Yams of Nwakibie",
        pages: "Ch. 3",
        gist: "Eight hundred seed yams, a share-cropper's bargain, and a dead harvest.",
        beats: [
          "Against Unoka's history of borrowing and defaulting, Okonkwo negotiates carefully with the great farmer Nwakibie.",
          "He receives 800 seed yams on harsh share-cropping terms and plants with everything he has.",
          "The worst drought in living memory kills the harvest; he survives on stubbornness and a better second year.",
        ],
        details: ["Nwakibie", "800 seed yams", "Share-cropping", "The drought"],
        soWhat: "His wealth is built exactly the way his father failed to: with discipline, not charm.",
      },
      {
        n: 4,
        title: "The Week of Peace",
        pages: "Ch. 4",
        gist: "One blow to Ojiugo breaks the sacred week — and the whole clan waits for atonement.",
        beats: [
          "During the Week of Peace dedicated to Ani, no violence may be done in the clan.",
          "Okonkwo beats his youngest wife Ojiugo in a temper; Ezeani, the priest of Ani, confronts him.",
          "He performs the atonement — a she-goat, a hen, kola nuts and palm wine — and peace is restored.",
        ],
        details: ["Ojiugo", "Ezeani, priest of Ani", "The she-goat sacrifice"],
        soWhat: "His temper is not private — it is a public danger, and the culture has machinery to answer it.",
      },
      {
        n: 5,
        title: "The Feast of the New Yam",
        pages: "Ch. 5",
        gist: "New yams, wrestling at dusk — and the story of how Ekwefi ran to Okonkwo.",
        beats: [
          "The Feast of the New Yam: thanksgiving to Ani; old food cleared away before the new yams are eaten.",
          "The wrestling matches draw the village out; Okonkwo watches with his household.",
          "Ekwefi, his second wife — once a famous beauty married to another man — tells how she left her husband and came to him.",
        ],
        details: ["Ekwefi", "The new yam festival", "The wrestling match"],
        soWhat: "The book's warmth: ritual and desire inside one household.",
      },
      {
        n: 6,
        title: "The Oracle Speaks",
        pages: "Ch. 6",
        gist: "The Oracle decrees Ikemefuna must die — and the warnings begin.",
        beats: [
          "Omen and illness lead the clan to consult the Oracle of the Hills and the Caves.",
          "The decree: the boy Ikemefuna must be killed as part of the settlement with the earth.",
          "A clan elder warns Okonkwo not to bear a hand — 'he calls you father'; Okonkwo will not be called a woman.",
        ],
        details: ["The Oracle of the Hills and the Caves", "The decree", "He calls you father"],
        soWhat: "Culture orders a killing; pride chooses how it will be done.",
      },
      {
        n: 7,
        title: "Ikemefuna",
        pages: "Ch. 7",
        gist: "In the forest Ikemefuna runs to his 'father' — and Okonkwo's machete falls.",
        beats: [
          "The men take Ikemefuna into the forest; the boy walks with them, still uncomprehending.",
          "When they strike, he runs to Okonkwo crying 'My father, they have killed me!' — and Okonkwo cuts him down, afraid to seem weak.",
          "Okonkwo does not eat or sleep that night; the locusts descend on Umuofia.",
        ],
        details: ["My father, they have killed me!", "The locusts", "Nwoye hears the story"],
        soWhat: "The defining act: he chooses reputation over the son who trusted him.",
      },
      {
        n: 8,
        title: "The Household After",
        pages: "Ch. 8",
        gist: "Grief settles over the compound; only Ezinma reaches him.",
        beats: [
          "Okonkwo is shaken but will not weep — the compound treads softly around him.",
          "Nwoye withdraws into himself; something in him has broken with Ikemefuna.",
          "Ezinma brings him food; his thoughts turn to his own chi and what kind of man he is.",
        ],
        details: ["Ezinma brings food", "Nwoye's silence", "Okonkwo and his chi"],
        soWhat: "The cost of the killing arrives quietly: the house is alive but not warm.",
      },
      {
        n: 9,
        title: "Customs in Question",
        pages: "Ch. 9",
        gist: "Obierika's doubts — over kola and palm wine.",
        beats: [
          "Obierika, who refused to join the killing, tells Okonkwo plainly that the Oracle never asked him to strike the boy.",
          "Their talk turns to the clan's harder customs: twin-killing and the treatment of widows.",
          "Okonkwo defends custom; Obierika keeps his quiet, unsettling questions.",
        ],
        details: ["Obierika's refusal", "Twin-killing", "The rites of widows"],
        soWhat: "Achebe lets a clansman voice the critique before any outsider arrives.",
      },
      {
        n: 10,
        title: "Akueke's Bride Price",
        pages: "Ch. 10",
        gist: "Bride-price bargaining in Obierika's compound — and the rule that returns it.",
        beats: [
          "Obierika's daughter Akueke's marriage is negotiated: yams, goats, palm wine and money on the mat.",
          "The custom of the returned bride price is discussed — the same custom that shaped Ekwefi's arrival.",
          "Ezinma and Okonkwo share a soft moment: 'Yes, my father' — the daughter who suits him.",
        ],
        details: ["Akueke", "The returned bride price", "Ezinma and her father"],
        soWhat: "Commerce and affection share the same table; the book keeps both.",
      },
      {
        n: 11,
        title: "The Cave of the Hills",
        pages: "Ch. 11",
        gist: "Chielo carries Ezinma through the night; Ekwefi follows with a machete.",
        beats: [
          "Chielo, priestess of Agbala, comes by night: the Oracle of the Hills and the Caves wants Ezinma.",
          "She carries the child along the paths and into the caves; Ekwefi follows in the dark with a machete.",
          "Okonkwo follows too; at dawn Ezinma returns asleep on Chielo's back, as if nothing happened.",
        ],
        details: ["Chielo, priestess of Agbala", "The caves", "Ekwefi's machete"],
        soWhat: "The night shows what Okonkwo's face never admits: he loves fiercely.",
      },
      {
        n: 12,
        title: "The Morning After",
        pages: "Ch. 12",
        gist: "Ezinma is back; nothing is said; life resumes.",
        beats: [
          "Ekwefi's long vigil ends; mother and daughter settle back into the compound.",
          "The household keeps the silence that surrounds matters of the oracle.",
          "Ekwefi's history surfaces again: ten children buried before Ezinma survived.",
        ],
        details: ["Ezinma's return", "Ekwefi's losses", "The household silence"],
        soWhat: "Love in Umuofia speaks through acts, not confessions.",
      },
      {
        n: 13,
        title: "Ogbuefi Ezeudu's Funeral",
        pages: "Ch. 13",
        gist: "Guns at the funeral; one gun explodes; a boy dies; Okonkwo flees to Mbanta.",
        beats: [
          "Ogbuefi Ezeudu — the warrior who warned him about Ikemefuna — dies; his funeral is the grandest in years (masked spirits, drums, guns).",
          "Okonkwo's gun explodes and a metal fragment pierces Ezeudu's sixteen-year-old son.",
          "The killing is a crime against the earth: he is not executed but driven out — seven years of exile in Mbanta, his motherland.",
        ],
        details: ["Ogbuefi Ezeudu", "The accidental killing", "Seven years of exile", "Mbanta, the motherland"],
        soWhat: "Fate answers pride: the same hands that struck Ikemefuna now empty his house.",
      },
      {
        n: 14,
        title: "Mbanta",
        pages: "Ch. 14",
        gist: "His mother's people welcome him — 'a man belongs to his fatherland when things are good'.",
        beats: [
          "Uchendu, his mother's elderly brother, receives the family with kola and patience.",
          "Uchendu teaches the proverb of sorrow: a man belongs to his motherland when grief comes.",
          "Okonkwo rebuilds slowly, restless and humiliated by the softness of exile.",
        ],
        details: ["Uchendu", "The motherland proverb", "Seven quiet years"],
        soWhat: "Exile is survivable; for Okonkwo, it is humiliation.",
      },
      {
        n: 15,
        title: "The White Man",
        pages: "Ch. 15",
        gist: "The 'iron horse' arrives; Abame is wiped out — and the elders read the omen.",
        beats: [
          "The story of Abame: the first white man arrives on an iron horse (a bicycle) and is pinned dead in the marketplace.",
          "Weeks later, white men return and destroy Abame almost entirely — a massacre remembered in whispers.",
          "The elders of Mbanta warn: the strangers will come like locusts, in numbers, and quietly.",
        ],
        details: ["Abame", "The iron horse", "The massacre"],
        soWhat: "Colonialism arrives as rumour, then as punishment — before anyone can answer it.",
      },
      {
        n: 16,
        title: "The New Religion",
        pages: "Ch. 16",
        gist: "A missionary and his interpreter build a church at the edge of the village.",
        beats: [
          "The preacher and his interpreter arrive singing a hymn of a living God who made all things — the clan is amused.",
          "The elders give them useless land to fail on; the palm-leaf church stands, and curiosity grows.",
          "The first converts are the osu and the outcasts — the people the clan had already discarded.",
        ],
        details: ["The palm-leaf church", "The osu converts", "The hymn of the living God"],
        soWhat: "The church wins the outcasts first — then the curious, then the sons.",
      },
      {
        n: 17,
        title: "Nwoye",
        pages: "Ch. 17",
        gist: "Okonkwo's son walks into the church — and his father's heart turns to stone.",
        beats: [
          "Nwoye is drawn by the hymns and the words of the new faith; he is found among the converts.",
          "Okonkwo's rage nearly kills him; he strangles it and declares: 'He is no longer my son.'",
          "Nwoye leaves with the mission, into a new life and a new name in the faith.",
        ],
        details: ["Nwoye's conversion", "He is no longer my son", "The words of the hymn"],
        soWhat: "The son reads the religion as rescue; the father reads it as insult.",
      },
      {
        n: 18,
        title: "Obierika's Visits",
        pages: "Ch. 18",
        gist: "News from Umuofia: converts grow, courts sit, the clan fragments.",
        beats: [
          "Obierika visits Okonkwo twice in exile, bringing kola, news and worry.",
          "Umuofia is changing: the church grows, the white man's courts settle disputes, markets bend.",
          "Okonkwo scorns long talk and longs for action; the exile years pass over his head.",
        ],
        details: ["Obierika's visits", "The white man's court", "Kola and palm wine"],
        soWhat: "Exile costs Okonkwo the very years when history turned.",
      },
      {
        n: 19,
        title: "The Return Planned",
        pages: "Ch. 19",
        gist: "Seven years end; Okonkwo builds for a grand return to Umuofia.",
        beats: [
          "Okonkwo prepares for return with savings, ambition and grand plans for his compound.",
          "He imagines Umuofia acknowledging him again — 'I shall show my wealth'.",
          "The family packs; the exile closes.",
        ],
        details: ["The planned return", "The new compound"],
        soWhat: "He reads the return as victory; the reader already knows the ground has moved.",
      },
      {
        n: 20,
        title: "A Changed Umuofia",
        pages: "Ch. 20",
        gist: "'He has put a knife on the things that held us together and we have fallen apart.'",
        beats: [
          "Okonkwo returns to a village he barely recognises: converts, a trading store, foreign courts.",
          "Obierika gives the famous diagnosis of the white man: 'He came quietly and peaceably with his religion… won our brothers… put a knife on the things that held us together.'",
          "Okonkwo calls for resistance and strength; the listener hears how little he has learned.",
        ],
        details: ["The knife on the things that held us together", "Obierika", "The trading store"],
        soWhat: "The most quoted diagnosis of colonialism in African literature — spoken to a man who cannot hear it.",
      },
      {
        n: 21,
        title: "Mr Brown",
        pages: "Ch. 21",
        gist: "The patient missionary builds a school — and the oracle loses its customers.",
        beats: [
          "Mr Brown argues gently, restrains his flock, and opens a school that fills with children.",
          "The Oracle of Agbala is 'no longer consulted as before'; the balance of the clan shifts.",
          "Mr Brown's health fails; he leaves Umuofia — and the peace leaves with him.",
        ],
        details: ["Mr Brown", "The mission school", "Agbala's falling power"],
        soWhat: "Conversion follows schools and dignity, not just hymns — Achebe refuses a simple story.",
      },
      {
        n: 22,
        title: "Enoch's Insult",
        pages: "Ch. 22",
        gist: "A zealous convert unmasks an egwugwu — and the clan's patience ends.",
        beats: [
          "Reverend James Smith, strict and unbending, replaces Mr Brown; zealots like Enoch feel licensed.",
          "At the ancestral masquerade, Enoch unmasks an egwugwu — 'he has killed the ancestral spirit'.",
          "The clan gathers in fury; the egwugwu prepare to answer the insult in the old way.",
        ],
        details: ["Enoch", "The unmasking of the egwugwu", "Reverend James Smith"],
        soWhat: "The church's victory lap oversteps — and wakes the one thing that can still unite the clan.",
      },
      {
        n: 23,
        title: "The Church and the Court",
        pages: "Ch. 23",
        gist: "The egwugwu burn the church; the District Commissioner arrests the chiefs.",
        beats: [
          "The masked elders hold their court and destroy the church compound — justice in the old form.",
          "The white District Commissioner summons the six leading men 'for talks' — and arrests them.",
          "They are starved, their heads shaved, they are beaten; the clan pays to release them.",
        ],
        details: ["The burning of the church", "The District Commissioner", "The arrest of the chiefs"],
        soWhat: "Law arrives as a trap; the clan's justice cannot answer it.",
      },
      {
        n: 24,
        title: "The Messenger",
        pages: "Ch. 24",
        gist: "A court messenger walks into the meeting — Okonkwo's machete answers.",
        beats: [
          "The clansmen gather in the marketplace to the drums of the ancestors.",
          "A court messenger is sent to stop the meeting; Okonkwo beheads him.",
          "The crowd flees; Okonkwo stands alone with what he has done.",
        ],
        details: ["The marketplace meeting", "The court messenger", "The machete"],
        soWhat: "The grand act that will change nothing — exactly the act his character demands.",
      },
      {
        n: 25,
        title: "The Pacification of the Lower Niger",
        pages: "Ch. 25",
        gist: "Okonkwo hangs in the tree; the Commissioner plans a reasonable paragraph.",
        beats: [
          "The white men come to Okonkwo's compound: his body hangs from the tree — suicide, an abomination; only strangers may touch it.",
          "Obierika tells the Commissioner the truth: 'That man was one of the greatest men in Umuofia. You drove him to kill himself; and now he will be buried like a dog.'",
          "The Commissioner has already chosen his book's title: 'The Pacification of the Primitive Tribes of the Lower Niger' — and thinks of 'a reasonable paragraph'.",
        ],
        details: ["The suicide", "Buried like a dog", "The Pacification of the Primitive Tribes of the Lower Niger"],
        soWhat: "The novel hands the last word to the colonizer's file — and lets us hear its smallness.",
      },
    ],
    expectedInExam: 0,
  },
  {
    title: "Purple Hibiscus",
    subject: "Literature in English",
    subtitle: "A novel of family, faith and freedom",
    author: "Chimamanda Ngozi Adichie",
    year: "",
    exams: ["Arts"],
    cover: { from: "#e9d9f2", to: "#9f5fc4", ink: "#2e1244" },
    coverImage: "/img/purple-hibiscus-cover.jpg",
    blurb:
      "Kambili Achike is fifteen, the daughter of Papa — devout Catholic philanthropist, publisher of the Standard newspaper, and a terrifying tyrant at home. A visit to her warm aunt Ifeoma's household in Nsukka opens another way of living; love, rebellion and a poisoned cup of tea follow. Chimamanda Ngozi Adichie's debut novel, published in 2003.",
    setting:
      "Enugu and Nsukka, south-eastern Nigeria, in the unstable years of military coups (the 1980s–90s).",
    narrator: "Kambili, in the first person — a quiet, watchful teenager whose voice grows across the book.",
    characters: [
      { name: "Kambili", role: "The narrator. Fifteen, obedient, terrified — and slowly waking up." },
      { name: "Jaja", role: "Kambili's older brother. The first to defy Papa; the one who takes the blame." },
      { name: "Papa (Eugene Achike)", role: "Rich, devout, generous to the church — and violent at home. The book's great contradiction." },
      { name: "Mama (Beatrice)", role: "The patient wife who endures, protects, and finally acts." },
      { name: "Aunty Ifeoma", role: "Papa's sister. Widowed lecturer at Nsukka; her house is where freedom smells like food and talk." },
      { name: "Amaka", role: "Ifeoma's sharp, artistic daughter; Kambili's closest cousin." },
      { name: "Papa-Nnukwu", role: "The grandfather Papa calls a heathen. Kind, traditionalist, quietly dignified." },
      { name: "Father Amadi", role: "The young, guitar-carrying priest who befriends — and changes — Kambili." },
      { name: "Ade Coker", role: "The Standard's brave editor; the price of truth-telling in a coup era." },
    ],
    themes: [
      { name: "Silence & voice", note: "'There are people who are silent, and there are people who are silenced' — the title's double meaning." },
      { name: "Religion & hypocrisy", note: "Papa's public holiness and private cruelty; Ifeoma's household shows faith without fear." },
      { name: "Family violence & love", note: "The same house contains beatings and fierce, wordless protection." },
      { name: "Coming of age", note: "Kambili's education happens in courtyards and gardens, not classrooms." },
      { name: "Politics & tyranny", note: "Coups, censorship and assassination outside the gate mirror the tyranny inside." },
    ],
    chapters: [
      {
        n: 1,
        title: "Part One — Breaking Gods",
        pages: "",
        gist: "Palm Sunday, a broken figurine, and the first crack in Papa's house.",
        beats: [
          "The telling opens at the end of things: 'Things started to fall apart at home' the day a military coup cut across Palm Sunday.",
          "Mama breaks the figurines of Papa's patron saints; Jaja refuses communion and answers back — his first defiance.",
          "The story rewinds into the household itself: Papa's schedule board, the church routines, the beatings and the silences — and the Standard newspaper he publishes.",
        ],
        details: ["Palm Sunday", "The coup", "The broken figurines", "Jaja's first defiance", "Papa's schedule board"],
        soWhat: "The novel announces its ending first, then shows how a family learned to flinch.",
      },
      {
        n: 2,
        title: "Part Two — Speaking with Our Spirits",
        pages: "",
        gist: "Nsukka: Aunty Ifeoma's noisy freedom, purple hibiscus, and a grandfather who prays to the ancestors.",
        beats: [
          "Easter at Aunty Ifeoma's: her children Amaka, Obiora and Chima; laughter, argument, real food — freedom as a household atmosphere.",
          "In the garden grow the rare purple hibiscus; Father Amadi, young and guitar-carrying, draws Kambili slowly out of her shell.",
          "Grandfather Papa-Nnukwu — kind, traditionalist — visits and prays at dawn; the visit ends and the silence of Enugu returns.",
        ],
        details: ["Aunty Ifeoma", "Amaka, Obiora, Chima", "The purple hibiscus", "Father Amadi", "Papa-Nnukwu"],
        soWhat: "Freedom is introduced as a household smell: food, debate, music — not a speech.",
      },
      {
        n: 3,
        title: "Part Three — The Pieces of God",
        pages: "",
        gist: "Death, a scalding punishment, and a poisoned cup of tea.",
        beats: [
          "Christmas at Nsukka: Papa-Nnukwu dies quietly in the night; Papa learns the children stayed under a roof with the 'heathen'.",
          "His punishment is brutal — hot water and a beating that lands Kambili in hospital; Mama loses a pregnancy to another beating.",
          "Ade Coker is assassinated for printing the truth; shortly after, Papa's own tea is poisoned by Mama — he dies slowly at home, and Jaja takes the blame and is arrested.",
        ],
        details: ["Papa-Nnukwu's death", "Kambili hospitalised", "Ade Coker assassinated", "The poisoned tea", "Jaja arrested"],
        soWhat: "The violence the family called holiness ends with the only rebellion available to the weak.",
      },
      {
        n: 4,
        title: "Part Four — A Different Silence",
        pages: "",
        gist: "Prison, an American visa, and Kambili's voice at last.",
        beats: [
          "Jaja awaits trial in prison; Mama and Kambili live with Ifeoma as the university purges her job.",
          "Ifeoma emigrates to the United States with her children; Father Amadi is posted abroad — Kambili stands on her own feet at last.",
          "The regime falls; Jaja is released on Good Friday — and Kambili closes on the two silences: the one we choose and the one forced on us.",
        ],
        details: ["Jaja's imprisonment", "Ifeoma's emigration", "Father Amadi's posting", "Jaja's release", "The two silences"],
        soWhat: "The title resolves: freedom is finally being able to speak — and to choose silence.",
      },
    ],
    expectedInExam: 0,
  },
  ...WAEC_NOVELS,
];

export function getNovel(slug: string): Novel | undefined {
  return NOVELS.find((n) => novelSlug(n.title) === novelSlug(decodeURIComponent(slug)));
}

export function novelSlug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
