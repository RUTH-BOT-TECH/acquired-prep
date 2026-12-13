'use strict';

/**
 * JAMB Use of English — set (reading) text questions.
 *
 * The reading text changes every few years, and questions are tied to one
 * specific book. Keeping them in their own file means:
 *
 *   • swapping the novel is a one-file edit, not a hunt through 600 questions
 *   • a wrong text can never silently reach students in a mock exam
 *   • the year field on a question always matches the text it came from
 *
 * Current text: Wounds to Wings (A Journey of Reclamation and Rise) by
 * Samuel Adekoya — JAMB's prescribed reading text for the 2027 UTME.
 * It replaced The Lekki Headmaster by Kabir Alabi Garba (2025 and 2026).
 *
 * When JAMB names a new text, replace NOVEL below and rebuild.
 */

const NOVEL = {
  title: 'Wounds to Wings',
  subtitle: 'A Journey of Reclamation and Rise',
  author: 'Samuel Adekoya',
  year: '2027',
  examType: 'JAMB UTME',
  // which UTME years the book is/was set for — used to label the question
  setFor: [2027],
};

/** Shorthand: build one question with a plain A–D option map. */
let seq = 0;
function q(question, options, answer, explanation) {
  seq += 1;
  const letters = ['A', 'B', 'C', 'D'];
  return {
    id: `w2w-2027-${String(seq).padStart(3, '0')}`,
    subject: 'English',
    year: NOVEL.year,
    question,
    options: { A: options[0], B: options[1], C: options[2], D: options[3] },
    answer: letters[answer],
    explanation,
    source: 'jamb.gov.ng + published study resources',
    exam_type: 'JAMB UTME',
    novel: NOVEL.title,
  };
}

const QUESTIONS = [
  q(
    'Who is the author of Wounds to Wings, the JAMB 2027 reading text?',
    ['Kabir Alabi Garba', 'Samuel Adekoya', 'Khadija Abubakar Jalli', 'Bolaji Abdullahi'],
    1,
    'Samuel Adekoya wrote Wounds to Wings, set for the 2027 UTME. Kabir Alabi Garba wrote The Lekki Headmaster (2025–2026) and Khadija Abubakar Jalli wrote The Life Changer (2022–2024).'
  ),
  q(
    'Wounds to Wings replaced which text as the JAMB reading text?',
    ['The Life Changer', 'Sweet Sixteen', 'The Lekki Headmaster', 'In Dependence'],
    2,
    'The Lekki Headmaster by Kabir Alabi Garba was the reading text for 2025 and 2026; Wounds to Wings takes over from the 2027 UTME.'
  ),
  q(
    'What is the full title of the 2027 JAMB novel?',
    [
      'Wounds to Wings: A Journey of Survival',
      'Wounds to Wings: A Journey of Reclamation and Rise',
      'Wounds and Wings of a Hawker',
      'From Wounds to Wings: The Secondary School Years',
    ],
    1,
    'The full title is "Wounds to Wings: A Journey of Reclamation and Rise".'
  ),
  q(
    'The novel is published by which publisher?',
    ['Centurion Communication', 'World Wide Christian Writers Network', 'University Press', 'Lantern Books'],
    0,
    'JAMB confirmed the publisher is Centurion Communication after circulating claims that it was the World Wide Christian Writers Network.'
  ),
  q(
    'Who is the central character and narrator of the novel?',
    ['Simi', 'Jerry', 'Ade Deji', 'Mr Fredrick'],
    2,
    'Ade Deji is both the protagonist and the first-person narrator — the story is told from his point of view.'
  ),
  q(
    'What profession does Ade dream of entering?',
    ['Engineering', 'Ophthalmology (eye doctor/surgeon)', 'Banking', 'Teaching'],
    1,
    'Ade is determined to become an ophthalmologist — an eye doctor and surgeon — throughout the novel.'
  ),
  q(
    'What gives Ade the hope that a better future is possible in the early part of the novel?',
    [
      'His father inherits a large house',
      'His excellent WAEC results',
      'He wins a scholarship to travel abroad',
      'His uncle promises him a job',
    ],
    1,
    'Ade finishes secondary school with impressive WAEC results, which seem to promise a bright academic future before the family tragedy strikes.'
  ),
  q(
    'How does Ade lose his father?',
    [
      'A road accident on the way to the farm',
      'A long illness in hospital',
      'A sudden medical emergency during a trip the two take together',
      'Bandits attack their hometown',
    ],
    2,
    'Ade\u2019s father dies suddenly of a medical emergency during a trip they make together to celebrate Ade\u2019s results.'
  ),
  q(
    'After his father\u2019s death, Ade goes to live with whom?',
    [
      'His maternal grandmother',
      'His uncle and the uncle\u2019s wife, Mrs Deji',
      'A boarding house at his old school',
      'His school counsellor, Mr Fredrick',
    ],
    1,
    'Ade moves in with his uncle\u2019s household, where his uncle\u2019s wife, Mrs Deji, treats him harshly.'
  ),
  q(
    'How is Ade treated in the home of his uncle\u2019s wife, Mrs Deji?',
    [
      'He is treated as a favoured son',
      'He is largely neglected and mistreated',
      'He is sent abroad to study',
      'He is placed in charge of the household business',
    ],
    1,
    'Mrs Deji oppresses and humiliates Ade, denying him the care a child in her charge deserves.'
  ),
  q(
    'Mrs Deji forces Ade into which activity?',
    ['Street hawking', 'Fishing at the lake', 'Apprenticeship at a mechanic workshop', 'Selling newspapers at school'],
    0,
    'Ade, a promising student, is turned into a street hawker who must sell to survive under Mrs Deji.'
  ),
  q(
    'What happens to Ade after he is falsely accused of keeping illicit drugs?',
    ['He is imprisoned', 'He is expelled from school', 'He is thrown out of the house and left homeless', 'He is handed to the police but released at once'],
    2,
    'The false accusation over drugs leads directly to Ade being driven out of the home and becoming homeless.'
  ),
  q(
    'Which young relative shows Ade genuine kindness?',
    ['His cousin Simi', 'His aunt Bola', 'His landlord\u2019s son', 'His namesake Ade Junior'],
    0,
    'Simi, his young cousin, is one of the few family members who treats Ade with warmth and encouragement.'
  ),
  q(
    'Who is Mr Fredrick in the novel?',
    [
      'The headmaster of Ade\u2019s school',
      'A school counsellor who guides and encourages Ade',
      'A neighbouring shop owner',
      'A police officer who investigates the drug accusation',
    ],
    1,
    'Mr Fredrick is a school counsellor whose guidance and kindness help steer Ade when his home life falls apart.'
  ),
  q(
    'Which character represents the temptation of a criminal shortcut?',
    ['Jerry, an old school friend', 'Mr Nagoma', 'Simi', 'Mrs Bunmi'],
    0,
    'Jerry, an old school friend, tries to draw Ade into a criminal gang, offering an easy way out of poverty.'
  ),
  q(
    'What does Ade do when Jerry invites him to join a criminal gang?',
    [
      'He accepts and becomes a gang member',
      'He agrees to join but later betrays the gang',
      'He refuses, choosing integrity despite his hardship',
      'He reports Jerry and is given a reward',
    ],
    2,
    'Ade\u2019s refusal is the novel\u2019s central moral test: he keeps his integrity even when crime appears to be his only way forward.'
  ),
  q(
    'Jerry\u2019s experience in contrast with Ade\u2019s mainly illustrates the theme of:',
    [
      'Moral integrity versus shortcuts to success',
      'The joys of secondary school life',
      'The importance of sport',
      'Urbanisation and migration',
    ],
    0,
    'The two friends take different roads through hardship: Ade holds on to honesty while Jerry takes the criminal shortcut, showing the cost of each.'
  ),
  q(
    'Where is the novel set?',
    [
      'Contemporary urban Southwestern Nigeria',
      'Rural Northern Nigeria in the 1960s',
      'Accra, Ghana',
      'London in the 1990s',
    ],
    0,
    'The novel is set in the present day in an urban area of Southwestern Nigeria, and draws on Yoruba culture and proverbs.'
  ),
  q(
    'Which narrative point of view does the novel use?',
    ['Third-person omniscient', 'First person, narrated by Ade', 'Second person', 'Stream of consciousness'],
    1,
    'Ade tells his own story, so the novel is written in the first person.'
  ),
  q(
    'The novel relies heavily on proverbs and philosophical reflections from which language tradition?',
    ['Hausa', 'Igbo', 'Yoruba', 'Edo'],
    2,
    'The author threads Yoruba adages, cultural expressions and philosophical reflections through the story.'
  ),
  q(
    'What does the title "Wounds to Wings" suggest?',
    [
      'That pain can become the very thing that lifts a person',
      'That birds are central to Ade\u2019s story',
      'That Ade is physically injured for most of the novel',
      'That the novel is about aviation',
    ],
    0,
    'The title is the book\u2019s message: the experiences that wound us need not define us — with the right attitude and guidance they can become wings that help us rise.'
  ),
  q(
    'In Mr Fredrick\u2019s words, what is the difference between a wound and a scar?',
    [
      'Nothing — he uses the two words interchangeably',
      'People who tell their story with wounds win pity; those who tell it with scars inspire',
      'A wound heals but a scar always bleeds',
      'Wounds are for the young and scars for the old',
    ],
    1,
    'Mr Fredrick\u2019s line is the novel\u2019s most quoted: wounds win pity, but scars — healed wounds — inspire others.'
  ),
  q(
    'Which of these appears in the novel as a mentor figure?',
    ['Mr Fredrick and Mrs Bunmi', 'Jerry and Simi', 'Mrs Deji only', 'No adult mentors appear'],
    0,
    'Mr Fredrick and Mrs Bunmi, among others such as Mr Nagoma, represent the mentors whose kindness changes Ade\u2019s course.'
  ),
  q(
    'Which theme is most central to the novel?',
    [
      'Resilience, determination and personal growth',
      'The politics of the Nigerian civil service',
      'Romance and courtship',
      'The rivalry between two football clubs',
    ],
    0,
    'Ade\u2019s story is about endurance under hardship and the personal growth that follows it.'
  ),
  q(
    'The novel is best described as which kind of novel?',
    [
      'A coming-of-age motivational Nigerian novel',
      'A detective thriller',
      'A historical war novel',
      'A collection of short stories',
    ],
    0,
    'It is a motivational coming-of-age Nigerian novel about a young man finding his way through loss and hardship.'
  ),
  q(
    'According to the novel, what is the correct response to those who have wronged us?',
    ['Vengeance and retaliation', 'Bitterness and silence', 'Compassion and forgiveness', 'Public accusation'],
    2,
    'Forgiveness over revenge is one of the book\u2019s explicit themes: Ade is wronged repeatedly but chooses compassion.'
  ),
  q(
    'How does Ade eventually fulfil his ambition?',
    [
      'Through luck and a single generous stranger',
      'Through discipline, integrity and the support of mentors',
      'By leaving Nigeria to study abroad',
      'By taking over his uncle\u2019s business',
    ],
    1,
    'Ade\u2019s rise is built on determination, moral integrity and the help of mentors — not luck or shortcuts.'
  ),
  q(
    'What does Simi represent in the novel?',
    [
      'Family warmth and encouragement in a hostile household',
      'A second antagonist alongside her mother',
      'A romantic interest for Ade',
      'A representative of the government',
    ],
    0,
    'Simi shows that kindness persists in the same house that treats Ade cruelly — she is his ally.'
  ),
  q(
    'Which of the following best states the novel\u2019s attitude to society\u2019s duty to vulnerable young people?',
    [
      'Society owes them nothing',
      'The extended family alone must provide for them',
      'Society has a responsibility to guide and protect them',
      'They should be sent to orphanages',
    ],
    2,
    'The book criticises adults who exploit a bereaved child and stresses the wider responsibilities society has towards young people.'
  ),
  q(
    'Ade\u2019s hawking of goods about the streets is best seen as:',
    [
      'Punishment for a crime he committed',
      'A cruel abuse of a bereaved child by a relative who should protect him',
      'A programme arranged by his school',
      'A tradition his father set up',
    ],
    1,
    'Mrs Deji\u2019s conversion of Ade into a hawker is presented as exploitation of a vulnerable child, not justice.'
  ),
  q(
    'Which pair correctly matches character and role?',
    [
      'Jerry — mentor in the story',
      'Mr Fredrick — school counsellor',
      'Mrs Deji — Ade\u2019s mother',
      'Simi — Ade\u2019s teacher',
    ],
    1,
    'Mr Fredrick is the school counsellor; Jerry is the old school friend; Mrs Deji is his uncle\u2019s wife, not his mother; Simi is his cousin.'
  ),
  q(
    'The novel\u2019s use of the first-person voice is most effective because:',
    [
      'It allows JAMB to ask questions about the author',
      'It lets readers feel Ade\u2019s suffering and growth from the inside',
      'It hides the identity of the narrator',
      'It makes the story shorter',
    ],
    1,
    'Ade\u2019s own voice makes his pain, his temptations and his growth immediate and personal for the reader.'
  ),
  q(
    'What was the profession of the novel\u2019s author, Samuel Adekoya, before the text was selected?',
    ['A nurse', 'A banker', 'A lawyer', 'A pilot'],
    0,
    'Adekoya is a 24-year-old Nigerian nurse; the fact that he is not a professional novelist made the selection newsworthy.'
  ),
  q(
    'Why did JAMB have to issue a statement defending the choice of the novel?',
    [
      'Because candidates complained it was too long',
      'Because of concerns over the religion of its author and the suitability of the text',
      'Because the book had been discontinued',
      'Because the author asked for a royalty increase',
    ],
    1,
    'Groups such as MURIC and MPAC questioned the religion of the author and the religious neutrality of a compulsory national text, and JAMB clarified that the choice was based on quality and suitability.'
  ),
  q(
    'According to JAMB, roughly how many questions in the Use of English paper come from the set text?',
    ['One or two', 'Between 10 and 15', 'About 30', 'The whole paper'],
    1,
    'JAMB typically draws around 10 to 15 questions from the prescribed novel in each UTME.'
  ),
  q(
    'How are candidates expected to receive the 2027 novel?',
    [
      'Ordered from a website after paying',
      'Given a copy at the accredited CBT centre during registration',
      'Downloaded from the JAMB portal',
      'Bought at any bookshop only',
    ],
    1,
    'JAMB provides candidates with a copy of the reading text at their accredited CBT centre after registration; the cost is bundled into the registration fee.'
  ),
  q(
    'For which candidates is Wounds to Wings compulsory?',
    [
      'Only Literature-in-English candidates',
      'Only Arts students',
      'Every UTME candidate, whatever their course',
      'Only candidates writing English as a major',
    ],
    2,
    'The novel sits inside the compulsory Use of English paper, so every UTME candidate will meet questions on it.'
  ),
  q(
    'Which of these texts was NOT set for the UTME within the last six years?',
    ['Sweet Sixteen', 'The Life Changer', 'The Lekki Headmaster', 'Wounds to Wings'],
    0,
    'Sweet Sixteen by Bolaji Abdullahi was the reading text for 2019, well outside the recent cycle of The Life Changer, The Lekki Headmaster and now Wounds to Wings.'
  ),
  q(
    'The conflict between Ade and Mrs Deji is best described as:',
    [
      'A friendly rivalry between cousins',
      'A vulnerable orphan against an exploitative guardian',
      'A fight between two rival gangs',
      'A disagreement between teachers',
    ],
    1,
    'Mrs Deji is the novel\u2019s main antagonist: a guardian who exploits rather than protects the child in her care.'
  ),
  q(
    'What happens to Ade\u2019s dream of studying medicine after his father dies?',
    [
      'It is instantly abandoned',
      'It is delayed and threatened, but never abandoned',
      'It is quickly realised by his uncle',
      'It is replaced by a trade',
    ],
    1,
    'Ade never abandons the goal of becoming an ophthalmologist, even as every circumstance conspires to delay it.'
  ),
  q(
    'Which statement about the setting is accurate?',
    [
      'The novel moves between Nigeria and London',
      'The novel is set in one urban area of Southwestern Nigeria',
      'The novel is set entirely in a village',
      'The novel is set in a fictional future Nigeria',
    ],
    1,
    'The action stays in contemporary urban Southwestern Nigeria, part of what makes the novel feel close to the candidates reading it.'
  ),
  q(
    'What does Ade\u2019s handling of the false drug accusation reveal about his character?',
    [
      'He is secretly involved in drugs',
      'He bears injustice without becoming corrupt',
      'He runs away from every difficulty',
      'He joins the accusers against himself',
    ],
    1,
    'Ade is punished for what he did not do, yet he does not turn bitter or corrupt: the injustice reveals his integrity.'
  ),
];

module.exports = { NOVEL, QUESTIONS };
