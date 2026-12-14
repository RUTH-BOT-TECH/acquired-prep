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
 *
 * GENERATED FILE. Do not hand-edit the question blocks: they are rendered by
 * scripts/build-novel-questions.cjs from
 *   data/novel-original-42.json      (42 general questions)
 *   data/novel-chapter-source.json   (84 chapter questions)
 * and the answer key for each is placed by the build so that the letters stay
 * even. Edit the source data, then re-run the script.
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
    [
      'Samuel Adekoya',
      'Kabir Alabi Garba',
      'Khadija Abubakar Jalli',
      'Bolaji Abdullahi'
    ],
    0,
    'Samuel Adekoya wrote Wounds to Wings, set for the 2027 UTME. Kabir Alabi Garba wrote The Lekki Headmaster (2025–2026) and Khadija Abubakar Jalli wrote The Life Changer (2022–2024).'
  ),
  q(
    'Wounds to Wings replaced which text as the JAMB reading text?',
    [
      'The Life Changer',
      'The Lekki Headmaster',
      'Sweet Sixteen',
      'In Dependence'
    ],
    1,
    'The Lekki Headmaster by Kabir Alabi Garba was the reading text for 2025 and 2026; Wounds to Wings takes over from the 2027 UTME.'
  ),
  q(
    'What is the full title of the 2027 JAMB novel?',
    [
      'Wounds to Wings: A Journey of Survival',
      'Wounds and Wings of a Hawker',
      'Wounds to Wings: A Journey of Reclamation and Rise',
      'From Wounds to Wings: The Secondary School Years'
    ],
    2,
    'The full title is "Wounds to Wings: A Journey of Reclamation and Rise".'
  ),
  q(
    'The novel is published by which publisher?',
    [
      'World Wide Christian Writers Network',
      'University Press',
      'Lantern Books',
      'Centurion Communication'
    ],
    3,
    'JAMB confirmed the publisher is Centurion Communication after circulating claims that it was the World Wide Christian Writers Network.'
  ),
  q(
    'Who is the central character and narrator of the novel?',
    [
      'Ade Deji',
      'Simi',
      'Jerry',
      'Mr Fredrick'
    ],
    0,
    'Ade Deji is both the protagonist and the first-person narrator — the story is told from his point of view.'
  ),
  q(
    'What profession does Ade dream of entering?',
    [
      'Engineering',
      'Ophthalmology (eye doctor/surgeon)',
      'Banking',
      'Teaching'
    ],
    1,
    'Ade is determined to become an ophthalmologist — an eye doctor and surgeon — throughout the novel.'
  ),
  q(
    'What gives Ade the hope that a better future is possible in the early part of the novel?',
    [
      'His father inherits a large house',
      'He wins a scholarship to travel abroad',
      'His excellent WAEC results',
      'His uncle promises him a job'
    ],
    2,
    'Ade finishes secondary school with impressive WAEC results, which seem to promise a bright academic future before the family tragedy strikes.'
  ),
  q(
    'How does Ade lose his father?',
    [
      'A road accident on the way to the farm',
      'A long illness in hospital',
      'Bandits attack their hometown',
      'A sudden medical emergency during a trip the two take together'
    ],
    3,
    'Ade\u2019s father dies suddenly of a medical emergency during a trip they make together to celebrate Ade\u2019s results.'
  ),
  q(
    'After his father\u2019s death, Ade goes to live with whom?',
    [
      'His uncle and the uncle\u2019s wife, Mrs Deji',
      'His maternal grandmother',
      'A boarding house at his old school',
      'His school counsellor, Mr Fredrick'
    ],
    0,
    'Ade moves in with his uncle\u2019s household, where his uncle\u2019s wife, Mrs Deji, treats him harshly.'
  ),
  q(
    'How is Ade treated in the home of his uncle\u2019s wife, Mrs Deji?',
    [
      'He is treated as a favoured son',
      'He is largely neglected and mistreated',
      'He is sent abroad to study',
      'He is placed in charge of the household business'
    ],
    1,
    'Mrs Deji oppresses and humiliates Ade, denying him the care a child in her charge deserves.'
  ),
  q(
    'Mrs Deji forces Ade into which activity?',
    [
      'Fishing at the lake',
      'Apprenticeship at a mechanic workshop',
      'Street hawking',
      'Selling newspapers at school'
    ],
    2,
    'Ade, a promising student, is turned into a street hawker who must sell to survive under Mrs Deji.'
  ),
  q(
    'What happens to Ade after he is falsely accused of keeping illicit drugs?',
    [
      'He is imprisoned',
      'He is expelled from school',
      'He is handed to the police but released at once',
      'He is thrown out of the house and left homeless'
    ],
    3,
    'The false accusation over drugs leads directly to Ade being driven out of the home and becoming homeless.'
  ),
  q(
    'Which young relative shows Ade genuine kindness?',
    [
      'His cousin Simi',
      'His aunt Bola',
      'His landlord\u2019s son',
      'His namesake Ade Junior'
    ],
    0,
    'Simi, his young cousin, is one of the few family members who treats Ade with warmth and encouragement.'
  ),
  q(
    'Who is Mr Fredrick in the novel?',
    [
      'The headmaster of Ade\u2019s school',
      'A school counsellor who guides and encourages Ade',
      'A neighbouring shop owner',
      'A police officer who investigates the drug accusation'
    ],
    1,
    'Mr Fredrick is a school counsellor whose guidance and kindness help steer Ade when his home life falls apart.'
  ),
  q(
    'Which character represents the temptation of a criminal shortcut?',
    [
      'Mr Nagoma',
      'Simi',
      'Jerry, an old school friend',
      'Mrs Bunmi'
    ],
    2,
    'Jerry, an old school friend, tries to draw Ade into a criminal gang, offering an easy way out of poverty.'
  ),
  q(
    'What does Ade do when Jerry invites him to join a criminal gang?',
    [
      'He accepts and becomes a gang member',
      'He agrees to join but later betrays the gang',
      'He reports Jerry and is given a reward',
      'He refuses, choosing integrity despite his hardship'
    ],
    3,
    'Ade\u2019s refusal is the novel\u2019s central moral test: he keeps his integrity even when crime appears to be his only way forward.'
  ),
  q(
    'Jerry\u2019s experience in contrast with Ade\u2019s mainly illustrates the theme of:',
    [
      'Moral integrity versus shortcuts to success',
      'The joys of secondary school life',
      'The importance of sport',
      'Urbanisation and migration'
    ],
    0,
    'The two friends take different roads through hardship: Ade holds on to honesty while Jerry takes the criminal shortcut, showing the cost of each.'
  ),
  q(
    'Where is the novel set?',
    [
      'Rural Northern Nigeria in the 1960s',
      'Contemporary urban Southwestern Nigeria',
      'Accra, Ghana',
      'London in the 1990s'
    ],
    1,
    'The novel is set in the present day in an urban area of Southwestern Nigeria, and draws on Yoruba culture and proverbs.'
  ),
  q(
    'Which narrative point of view does the novel use?',
    [
      'Third-person omniscient',
      'Second person',
      'First person, narrated by Ade',
      'Stream of consciousness'
    ],
    2,
    'Ade tells his own story, so the novel is written in the first person.'
  ),
  q(
    'The novel relies heavily on proverbs and philosophical reflections from which language tradition?',
    [
      'Hausa',
      'Igbo',
      'Edo',
      'Yoruba'
    ],
    3,
    'The author threads Yoruba adages, cultural expressions and philosophical reflections through the story.'
  ),
  q(
    'What does the title "Wounds to Wings" suggest?',
    [
      'That pain can become the very thing that lifts a person',
      'That birds are central to Ade\u2019s story',
      'That Ade is physically injured for most of the novel',
      'That the novel is about aviation'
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
      'Wounds are for the young and scars for the old'
    ],
    1,
    'Mr Fredrick\u2019s line is the novel\u2019s most quoted: wounds win pity, but scars — healed wounds — inspire others.'
  ),
  q(
    'Which of these appears in the novel as a mentor figure?',
    [
      'Jerry and Simi',
      'Mrs Deji only',
      'Mr Fredrick and Mrs Bunmi',
      'No adult mentors appear'
    ],
    2,
    'Mr Fredrick and Mrs Bunmi, among others such as Mr Nagoma, represent the mentors whose kindness changes Ade\u2019s course.'
  ),
  q(
    'Which theme is most central to the novel?',
    [
      'The politics of the Nigerian civil service',
      'Romance and courtship',
      'The rivalry between two football clubs',
      'Resilience, determination and personal growth'
    ],
    3,
    'Ade\u2019s story is about endurance under hardship and the personal growth that follows it.'
  ),
  q(
    'The novel is best described as which kind of novel?',
    [
      'A coming-of-age motivational Nigerian novel',
      'A detective thriller',
      'A historical war novel',
      'A collection of short stories'
    ],
    0,
    'It is a motivational coming-of-age Nigerian novel about a young man finding his way through loss and hardship.'
  ),
  q(
    'According to the novel, what is the correct response to those who have wronged us?',
    [
      'Vengeance and retaliation',
      'Compassion and forgiveness',
      'Bitterness and silence',
      'Public accusation'
    ],
    1,
    'Forgiveness over revenge is one of the book\u2019s explicit themes: Ade is wronged repeatedly but chooses compassion.'
  ),
  q(
    'How does Ade eventually fulfil his ambition?',
    [
      'Through luck and a single generous stranger',
      'By leaving Nigeria to study abroad',
      'Through discipline, integrity and the support of mentors',
      'By taking over his uncle\u2019s business'
    ],
    2,
    'Ade\u2019s rise is built on determination, moral integrity and the help of mentors — not luck or shortcuts.'
  ),
  q(
    'What does Simi represent in the novel?',
    [
      'A second antagonist alongside her mother',
      'A romantic interest for Ade',
      'A representative of the government',
      'Family warmth and encouragement in a hostile household'
    ],
    3,
    'Simi shows that kindness persists in the same house that treats Ade cruelly — she is his ally.'
  ),
  q(
    'Which of the following best states the novel\u2019s attitude to society\u2019s duty to vulnerable young people?',
    [
      'Society has a responsibility to guide and protect them',
      'Society owes them nothing',
      'The extended family alone must provide for them',
      'They should be sent to orphanages'
    ],
    0,
    'The book criticises adults who exploit a bereaved child and stresses the wider responsibilities society has towards young people.'
  ),
  q(
    'Ade\u2019s hawking of goods about the streets is best seen as:',
    [
      'Punishment for a crime he committed',
      'A cruel abuse of a bereaved child by a relative who should protect him',
      'A programme arranged by his school',
      'A tradition his father set up'
    ],
    1,
    'Mrs Deji\u2019s conversion of Ade into a hawker is presented as exploitation of a vulnerable child, not justice.'
  ),
  q(
    'Which pair correctly matches character and role?',
    [
      'Jerry — mentor in the story',
      'Mrs Deji — Ade\u2019s mother',
      'Mr Fredrick — school counsellor',
      'Simi — Ade\u2019s teacher'
    ],
    2,
    'Mr Fredrick is the school counsellor; Jerry is the old school friend; Mrs Deji is his uncle\u2019s wife, not his mother; Simi is his cousin.'
  ),
  q(
    'The novel\u2019s use of the first-person voice is most effective because:',
    [
      'It allows JAMB to ask questions about the author',
      'It hides the identity of the narrator',
      'It makes the story shorter',
      'It lets readers feel Ade\u2019s suffering and growth from the inside'
    ],
    3,
    'Ade\u2019s own voice makes his pain, his temptations and his growth immediate and personal for the reader.'
  ),
  q(
    'What was the profession of the novel\u2019s author, Samuel Adekoya, before the text was selected?',
    [
      'A nurse',
      'A banker',
      'A lawyer',
      'A pilot'
    ],
    0,
    'Adekoya is a 24-year-old Nigerian nurse; the fact that he is not a professional novelist made the selection newsworthy.'
  ),
  q(
    'Why did JAMB have to issue a statement defending the choice of the novel?',
    [
      'Because candidates complained it was too long',
      'Because of concerns over the religion of its author and the suitability of the text',
      'Because the book had been discontinued',
      'Because the author asked for a royalty increase'
    ],
    1,
    'Groups such as MURIC and MPAC questioned the religion of the author and the religious neutrality of a compulsory national text, and JAMB clarified that the choice was based on quality and suitability.'
  ),
  q(
    'According to JAMB, roughly how many questions in the Use of English paper come from the set text?',
    [
      'One or two',
      'About 30',
      'Between 10 and 15',
      'The whole paper'
    ],
    2,
    'JAMB typically draws around 10 to 15 questions from the prescribed novel in each UTME.'
  ),
  q(
    'How are candidates expected to receive the 2027 novel?',
    [
      'Ordered from a website after paying',
      'Downloaded from the JAMB portal',
      'Bought at any bookshop only',
      'Given a copy at the accredited CBT centre during registration'
    ],
    3,
    'JAMB provides candidates with a copy of the reading text at their accredited CBT centre after registration; the cost is bundled into the registration fee.'
  ),
  q(
    'For which candidates is Wounds to Wings compulsory?',
    [
      'Every UTME candidate, whatever their course',
      'Only Literature-in-English candidates',
      'Only Arts students',
      'Only candidates writing English as a major'
    ],
    0,
    'The novel sits inside the compulsory Use of English paper, so every UTME candidate will meet questions on it.'
  ),
  q(
    'Which of these texts was NOT set for the UTME within the last six years?',
    [
      'The Life Changer',
      'Sweet Sixteen',
      'The Lekki Headmaster',
      'Wounds to Wings'
    ],
    1,
    'Sweet Sixteen by Bolaji Abdullahi was the reading text for 2019, well outside the recent cycle of The Life Changer, The Lekki Headmaster and now Wounds to Wings.'
  ),
  q(
    'The conflict between Ade and Mrs Deji is best described as:',
    [
      'A friendly rivalry between cousins',
      'A fight between two rival gangs',
      'A vulnerable orphan against an exploitative guardian',
      'A disagreement between teachers'
    ],
    2,
    'Mrs Deji is the novel\u2019s main antagonist: a guardian who exploits rather than protects the child in her care.'
  ),
  q(
    'What happens to Ade\u2019s dream of studying medicine after his father dies?',
    [
      'It is instantly abandoned',
      'It is quickly realised by his uncle',
      'It is replaced by a trade',
      'It is delayed and threatened, but never abandoned'
    ],
    3,
    'Ade never abandons the goal of becoming an ophthalmologist, even as every circumstance conspires to delay it.'
  ),
  q(
    'Which statement about the setting is accurate?',
    [
      'The novel is set in one urban area of Southwestern Nigeria',
      'The novel moves between Nigeria and London',
      'The novel is set entirely in a village',
      'The novel is set in a fictional future Nigeria'
    ],
    0,
    'The action stays in contemporary urban Southwestern Nigeria, part of what makes the novel feel close to the candidates reading it.'
  ),
  q(
    'What does Ade\u2019s handling of the false drug accusation reveal about his character?',
    [
      'He is secretly involved in drugs',
      'He bears injustice without becoming corrupt',
      'He runs away from every difficulty',
      'He joins the accusers against himself'
    ],
    1,
    'Ade is punished for what he did not do, yet he does not turn bitter or corrupt: the injustice reveals his integrity.'
  ),

  // ---------------------------------------------------------------------
  // Chapter-by-chapter questions (84)
  //
  // These are written from the published chapter summaries of the novel, not
  // from memory: the text is new enough that recalling it produces confident,
  // wrong detail. Every explanation cites chapter, chapter title and page
  // range so a student can check the answer against the book itself.
  // ---------------------------------------------------------------------
  q(
    'In Chapter 1, what is the immediate occasion of the trip during which Ade\u2019s father is taken ill?',
    [
      'A trip to register Ade for the UTME',
      'A visit to a relative in another town',
      'A zoo outing to celebrate Ade\u2019s WAEC results',
      'A business journey for Mr Mike\u2019s employer'
    ],
    2,
    'Mr Mike, Uncle Deji and Ade set out for the zoo as a reward for Ade\u2019s results. The outing turns into an emergency when Mr Mike has a seizure at the wheel. [Ch. 1, Reality Check, pp. 4-11]'
  ),
  q(
    'How many A grades does Ade record in his WAEC results?',
    [
      'Five',
      'Six',
      'Nine',
      'Eight'
    ],
    3,
    'Ade earns eight As and one B across nine WAEC subjects - the result that earns him the zoo outing. [Ch. 1, pp. 4-11]'
  ),
  q(
    'What happens to Mr Mike in the car on the way to the zoo?',
    [
      'He has a seizure while driving',
      'He is struck by another vehicle',
      'He loses consciousness after eating',
      'He is attacked by robbers at a checkpoint'
    ],
    0,
    'Mr Mike suffers a seizure at the wheel. Uncle Deji takes control of the car and drives him to hospital. [Ch. 1, pp. 4-11]'
  ),
  q(
    'Who takes control of the car when Mr Mike is taken ill?',
    [
      'Ade',
      'Uncle Deji',
      'A passing driver',
      'A police escort'
    ],
    1,
    'Uncle Deji seizes the wheel and gets Mr Mike to the hospital - the first sign of the role he is about to play in Ade\u2019s life. [Ch. 1, pp. 4-11]'
  ),
  q(
    'In the flashback in Chapter 1, how does Ade first help Jerry?',
    [
      'He lends him a textbook for an examination',
      'He introduces him to a talent-hunt organiser',
      'He pays for the doughnut Jerry has already bitten into but cannot pay for',
      'He gives him a place to sleep for the night'
    ],
    2,
    'Jerry realises, with the doughnut already bitten, that he has lost his money. Ade pays for it - the beginning of their friendship. [Ch. 1, pp. 4-11]'
  ),
  q(
    'In the parable of Ara and Agbara, what task are both given?',
    [
      'To build ten houses in ten days',
      'To sell ten crates of drinks in ten days',
      'To read ten books in ten days',
      'To move ten blocks in ten days'
    ],
    3,
    'Each is given ten days to move ten blocks. Ara moves one a day, finishes on time and still has energy for a second paid task. [Ch. 1, pp. 4-11]'
  ),
  q(
    'What distinguishes Ara from Agbara in the parable?',
    [
      'Ara does a little each day; Agbara puts the work off and wears himself out catching up',
      'Ara is stronger',
      'Ara has help from his family',
      'Ara is paid more for the same task'
    ],
    0,
    'Steady daily effort is the moral: Ara finishes with energy to spare, while Agbara postpones and is exhausted by the rush. The parable later frames Jerry\u2019s regret in prison. [Ch. 1, pp. 4-11]'
  ),
  q(
    'What point does Mr Mike make with the example of a student scoring 60 out of 60?',
    [
      'That perfect scores are impossible for most candidates',
      'That a score must be judged against what the person had the opportunity to achieve',
      'That only science students can score full marks',
      'That hard work always beats talent'
    ],
    1,
    'Mr Mike uses the example to show that achievement means little without knowing the opportunity behind it - a lesson Ade recalls later. [Ch. 1, pp. 4-11]'
  ),
  q(
    'Who else is on the zoo outing besides Ade and his father?',
    [
      'Mr Fredrick',
      'Jerry',
      'Uncle Deji',
      'Nagoma'
    ],
    2,
    'The outing is taken by Mr Mike, Uncle Deji and Ade - which is why Uncle Deji is present to drive when the seizure comes. [Ch. 1, pp. 4-11]'
  ),
  q(
    'Who narrates the events of the novel?',
    [
      'An omniscient narrator',
      'Simi, in the first person',
      'A court reporter',
      'Ade, in the first person'
    ],
    3,
    'Ade tells the story in the first person, so the reader shares his fear while he waits for news of his father. [Ch. 1, pp. 4-11]'
  ),
  q(
    'What does the autopsy establish as the cause of Mr Mike\u2019s death?',
    [
      'Asphyxia following a laryngospasm that obstructed his airway',
      'A heart attack',
      'Internal bleeding from the crash',
      'A stroke brought on by high blood pressure'
    ],
    0,
    'The autopsy identifies a physical cause: Mr Mike died of asphyxia after a laryngospasm obstructed his airway. [Ch. 2, Fragility, pp. 12-15]'
  ),
  q(
    'What does Ade try to prevent Uncle Deji from doing at the hospital?',
    [
      'Calling the police',
      'Calling home to break the news',
      'Signing the death certificate',
      'Paying the hospital bill'
    ],
    1,
    'Ade tries to stop the call home, as though not saying it would keep the loss from being final. Seeing his father\u2019s body wheeled to the morgue ends the postponement. [Ch. 2, pp. 12-15]'
  ),
  q(
    'What does Ade privately wonder about the trip?',
    [
      'Whether the car was roadworthy',
      'Whether the hospital was the right one',
      'Whether asking for the trip brought about the tragedy',
      'Whether his results were worth celebrating'
    ],
    2,
    'Ade asks whether his request for the outing caused the tragedy - the way a grieving child tries to make sense of what he could not control. [Ch. 2, pp. 12-15]'
  ),
  q(
    'What did Mr Mike used to call Ade?',
    [
      '"Professor"',
      '"Engineer"',
      '"Champion"',
      '"Doctor"'
    ],
    3,
    'Mr Mike called his son "Doctor" and jokingly asked to see his licence - a joke that pointed at the years of study behind the title. [Ch. 2, pp. 12-15]'
  ),
  q(
    'What gave Ade his ambition to treat eye conditions?',
    [
      'A talented drummer he met at an event, whose eye condition was diagnosed too late',
      'A hospital visit after his own eye injury',
      'An eye clinic his father wanted to build',
      'A teacher who specialised in optics'
    ],
    0,
    'Ade met a virtuoso drummer at an event organised by his father\u2019s employer; the man\u2019s blindness had been diagnosed too late. It gave Ade\u2019s interest in light and optics a purpose. [Ch. 2, pp. 12-15]'
  ),
  q(
    'With whom does Ade go to live after Mr Mike\u2019s death?',
    [
      'His mother',
      'Uncle Deji, Mrs Deji, David and Simi',
      'Mr Fredrick',
      'His mother\u2019s sister in another state'
    ],
    1,
    'Ade\u2019s mother is already dead, so Mr Mike\u2019s friends arrange for him to live with Uncle Deji\u2019s household: Mrs Deji, David and Simi. [Ch. 2, pp. 12-15]'
  ),
  q(
    'What is Ade\u2019s mother\u2019s situation at the time of Mr Mike\u2019s death?',
    [
      'She is abroad',
      'She is divorced from Mr Mike',
      'She is already dead',
      'She is in hospital'
    ],
    2,
    'Ade\u2019s mother has already died. Losing his father leaves him with no parent, which is why friends of Mr Mike arrange his new home. [Ch. 2, pp. 12-15]'
  ),
  q(
    'What second meaning does the chapter title \u2019Fragility\u2019 carry?',
    [
      'Ade\u2019s health is delicate',
      'The family business is failing',
      'The relationship with Simi is fragile',
      'The security Ade had relied on can vanish as quickly as his father did'
    ],
    3,
    'Fragility is both the suddenness of a death and the collapse of the security behind Ade\u2019s life: home, school and provision all depended on his father. [Ch. 2, pp. 12-15]'
  ),
  q(
    'In Chapter 3, what training does Ade choose?',
    [
      'Graphic design',
      'Nursing',
      'Motor mechanics',
      'Tailoring'
    ],
    0,
    'Offered a choice between paid work and training, Ade chooses graphic design - it builds on his interest in colour and light and could earn him money. [Ch. 3, The Tides, pp. 16-22]'
  ),
  q(
    'Where does Mrs Deji\u2019s authority in the household come from?',
    [
      'She inherited the family house',
      'She earns from her legal work and a drinks business',
      'She is the elder sister of Mr Mike',
      'She manages Ade\u2019s inheritance'
    ],
    1,
    'Mrs Deji earns money from her legal work and from a drinks business, which gives her considerable say over decisions at home. [Ch. 3, pp. 16-22]'
  ),
  q(
    'How much does the used laptop Ade wants cost?',
    [
      'N30,000',
      'N46,000',
      'N50,000',
      'N56,000'
    ],
    2,
    'The used laptop costs N50,000 - the target his wages, drink sales and pledges are meant to reach. [Ch. 3, pp. 16-22]'
  ),
  q(
    'How much does Ade expect to receive in shop wages?',
    [
      'N5,000',
      'N9,000',
      'N46,000',
      'N30,000'
    ],
    3,
    'Ade expects N30,000 in wages and raises N9,000 selling drinks; Mr Fredrick contributes N5,000 and Mr Gideon pledges N6,000. [Ch. 3, pp. 16-22]'
  ),
  q(
    'Who lends Ade nursing textbooks to keep him reading about medicine?',
    [
      'Amaka',
      'Simi',
      'Mr Fredrick',
      'David'
    ],
    0,
    'Amaka, a fellow graphic-design trainee, lends him nursing textbooks so he can keep reading about medicine. [Ch. 3, pp. 16-22]'
  ),
  q(
    'What does Mrs Deji claim happened to Ade\u2019s wages?',
    [
      'She banked them for him',
      'She added money to them and spent the total on food',
      'They were paid to Uncle Deji by mistake',
      'They were used for David\u2019s school fees'
    ],
    1,
    'Mrs Deji shows Ade a N46,000 receipt and says she topped up his wages and spent the whole amount on food - removing the largest share of his laptop budget. [Ch. 3, pp. 16-22]'
  ),
  q(
    'What does Simi do for Ade each Friday?',
    [
      'She gives him money for his savings',
      'She takes his drinks to sell at school',
      'She brings him medical books',
      'She teaches him graphic design'
    ],
    2,
    'Simi brings medical books every Friday; Ade often falls asleep over them after hawking. She also connects him with Mr Fredrick. [Ch. 3, pp. 16-22]'
  ),
  q(
    'What does Simi arrange that changes Ade\u2019s prospects?',
    [
      'A place in a boarding house',
      'A job with a graphic-design firm',
      'An introduction to Mrs Bunmi',
      'An introduction to Mr Fredrick, her school counsellor'
    ],
    3,
    'Simi puts Ade in touch with Mr Fredrick, her school counsellor - the link that later gives Ade a schedule, books and a phone. [Ch. 3, pp. 16-22]'
  ),
  q(
    'What does SMART stand for in Mr Fredrick\u2019s lesson to Ade?',
    [
      'Specific, Measurable, Achievable, Relevant, Time-bound',
      'Simple, Manageable, Attainable, Realistic, Timed',
      'Sensible, Motivated, Accountable, Reliable, Tested',
      'Steady, Methodical, Ambitious, Rewarding, Tracked'
    ],
    0,
    'Mr Fredrick writes a schedule on a sticky note and teaches Ade SMART goals: Specific, Measurable, Achievable, Relevant and Time-bound. [Ch. 4, Reasons and Reality, pp. 23-30]'
  ),
  q(
    'What practical help does Mr Fredrick give Ade?',
    [
      'A monthly allowance',
      'Books, and he buys Ade\u2019s drinks so he has time to read',
      'A place to live',
      'A position at his school'
    ],
    1,
    'Beyond the schedule, Mr Fredrick provides books and buys Ade\u2019s drinks so that hawking time does not consume all his reading time. [Ch. 4, pp. 23-30]'
  ),
  q(
    'What gift from Mr Fredrick becomes important in court?',
    [
      'A wristwatch',
      'A notebook',
      'A Nokia phone with a memory card',
      'A camera'
    ],
    2,
    'Mr Fredrick gives Ade a Nokia phone with a memory card. It is the device on which Ade later records a conversation that matters at trial. [Ch. 4, pp. 23-30]'
  ),
  q(
    'What does the hunter in Mr Fredrick\u2019s story first focus on?',
    [
      'Killing the wolf immediately',
      'Finding help from other hunters',
      'Protecting his own farm',
      'Enduring pain'
    ],
    3,
    'Facing a wolf that has driven farmers off their fields, the hunter first concentrates on enduring pain; he succeeds on his return when he focuses on ending the villagers\u2019 hunger. [Ch. 4, pp. 23-30]'
  ),
  q(
    'What do the hunter\u2019s scars come to signify in Mr Fredrick\u2019s story?',
    [
      'What the ordeal taught him, equipping him to serve others',
      'Weakness under pressure',
      'The danger of acting alone',
      'A reward promised for courage'
    ],
    0,
    'The scars show what the ordeal taught the hunter, and anticipate the novel\u2019s idea that surviving hardship can equip a person to help others. [Ch. 4, pp. 23-30]'
  ),
  q(
    'What is found in Ade\u2019s bag when Mrs Deji searches for missing jewellery?',
    [
      'A necklace',
      'White powder',
      'A bracelet',
      'Money'
    ],
    1,
    'While searching for missing jewellery, Mrs Deji claims she finds white powder in Ade\u2019s bag; David calls it cocaine. [Ch. 4, pp. 23-30]'
  ),
  q(
    'What does Uncle Deji threaten to do when the powder is found?',
    [
      'Hand Ade to the police immediately',
      'Send Ade back to his hometown',
      'Call the National Drug Law Enforcement Agency (NDLEA)',
      'Report the school'
    ],
    2,
    'Uncle Deji threatens to call the NDLEA, and Mrs Deji orders Ade out of the house. [Ch. 4, pp. 23-30]'
  ),
  q(
    'What does the novel leave unresolved about the powder?',
    [
      'Whether Ade was arrested',
      'Whether the jewellery was found',
      'Whether David was punished',
      'Where the powder came from'
    ],
    3,
    'The origin of the powder remains unresolved. The missing jewellery is a necklace in the search scene and a bracelet in Ade\u2019s retelling in Chapter 5. [Ch. 4, pp. 23-30]'
  ),
  q(
    'What does Ade discover about Mr Fredrick when he returns after being sent away?',
    [
      'He has moved',
      'He has retired',
      'He has been dismissed',
      'He has fallen ill'
    ],
    0,
    'After Mrs Deji orders him out, Ade finds that Mr Fredrick has moved - the one adult supporting him is no longer within reach. [Ch. 5, Through the Milestone, pp. 31-36]'
  ),
  q(
    'Outside which place does Ade stop to rest, and why does it matter to him?',
    [
      'A church, where his parents married',
      'The Pathfinder Orphanage, recalling where his mother grew up and met his father',
      'A hospital, where his father died',
      'A school, where he sat his WAEC'
    ],
    1,
    'The Pathfinder Orphanage reminds Ade of the home where his mother grew up and met his father, helping him think beyond his immediate search for shelter. [Ch. 5, pp. 31-36]'
  ),
  q(
    'How does Jerry say he makes his money?',
    [
      'From selling drinks',
      'From a talent-hunt prize',
      'From armed robbery',
      'From a shop he inherited'
    ],
    2,
    'Jerry admits his money comes from armed robbery and asks Ade to join him, appealing to Ade\u2019s skill at throwing the javelin. [Ch. 5, pp. 31-36]'
  ),
  q(
    'What happens when Ade refuses Jerry\u2019s offer?',
    [
      'Jerry accepts the refusal calmly',
      'Jerry reports him to the police',
      'Jerry follows him to beg him to reconsider',
      'Jerry threatens him at gunpoint and Ade leaves'
    ],
    3,
    'Ade refuses and leaves after being threatened at gunpoint - the offer was a real test of the values the two had discussed earlier. [Ch. 5, pp. 31-36]'
  ),
  q(
    'Why does Ade switch on his phone recorder outside the hotel?',
    [
      'To sing and distract himself while sheltering by the gate',
      'To record a message for Simi',
      'To capture evidence against Dominic Otche',
      'To test whether the phone works'
    ],
    0,
    'Ade shelters beside a hotel gate and turns on the recorder to sing and distract himself. The device incidentally captures Dominic Otche admitting to a killing. [Ch. 5, pp. 31-36]'
  ),
  q(
    'Does Ade know at the time that his recording incriminates Dominic Otche?',
    [
      'Yes, and he hides the phone at once',
      'No, he has no idea how it will fit into the case against Mrs Bunmi',
      'Yes, and he tries to sell it',
      'No, because the recording is blank'
    ],
    1,
    'Ade is unaware at this point what the conversation will mean. His decision to leave Jerry is what places him at the gate when Dominic speaks. [Ch. 5, pp. 31-36]'
  ),
  q(
    'Who first helps Ade outside the hotel?',
    [
      'Mrs Bunmi',
      'Barrister Jide Bode',
      'Nagoma Maikasua',
      'Jimmy'
    ],
    2,
    'Nagoma Maikasua finds Ade asleep outside the hotel and offers him food, water and a chance to work. [Ch. 6, Gratitude, pp. 37-40]'
  ),
  q(
    'Ade mistakes Nagoma for the gateman. What is Nagoma\u2019s actual job?',
    [
      'He is a security guard on night duty',
      'He is the hotel manager',
      'He is a policeman attached to the hotel',
      'He is Mrs Bunmi\u2019s driver, covering the gate that day'
    ],
    3,
    'Nagoma explains that he drives for Mrs Bunmi and is covering the gate because the gateman left - and Ade had drawn a conclusion from seeing him at the gate. [Ch. 6, pp. 37-40]'
  ),
  q(
    'Which businesses does Nagoma own?',
    [
      'A poultry business and a water factory',
      'A shoe factory and a printing press',
      'A transport service and a bakery',
      'A drinks depot and a restaurant'
    ],
    0,
    'Nagoma owns a poultry business and a water factory, and he offers Ade work at the factory. [Ch. 6, pp. 37-40]'
  ),
  q(
    'Who encouraged Nagoma to build a business his children could inherit?',
    [
      'Uncle Deji',
      'Mrs Bunmi',
      'Mr Fredrick',
      'Barrister Jide Bode'
    ],
    1,
    'Mrs Bunmi encouraged Nagoma to build something his children could inherit. He still drives for her and helps at the gate out of loyalty. [Ch. 6, pp. 37-40]'
  ),
  q(
    'What does Nagoma tell Ade about Mrs Bunmi?',
    [
      'That she owns the hotel',
      'That she was once his teacher',
      'That she is his mentor and employer, currently in detention',
      'That she has left the country'
    ],
    2,
    'Nagoma speaks of Mrs Bunmi as his mentor and employer and explains that she is in detention pending a case, and that he plans to go to court. [Ch. 6, pp. 37-40]'
  ),
  q(
    'How does Ade come to attend Mrs Bunmi\u2019s trial?',
    [
      'He is called as an accused person',
      'Simi invites him',
      'Barrister Jide Bode hires him',
      'He asks to accompany Nagoma to court'
    ],
    3,
    'Ade asks to go with Nagoma. After a chapter of receiving help, he puts himself in a position to help someone else. [Ch. 6, pp. 37-40]'
  ),
  q(
    'Who accuses Mrs Bunmi?',
    [
      'Dominic Otche',
      'Nagoma',
      'Barrister Jide Bode',
      'Zani'
    ],
    0,
    'Dominic Otche is the complainant. His brother, Barrister Tony Otche, prosecutes at the trial. [Ch. 7, The Verdict, pp. 41-44]'
  ),
  q(
    'What is Mrs Bunmi accused of doing?',
    [
      'Stealing from the hotel',
      'Poisoning Clara, her friend and business partner',
      'Forging the company accounts',
      'Failing to pay her staff'
    ],
    1,
    'Mrs Bunmi is accused of poisoning Clara, her friend and business partner. [Ch. 7, pp. 41-44]'
  ),
  q(
    'Who prosecutes the case?',
    [
      'Barrister Jide Bode',
      'Officer Duke',
      'Barrister Tony Otche',
      'The hotel manager'
    ],
    2,
    'Barrister Tony Otche prosecutes; Barrister Jide Bode defends Mrs Bunmi. [Ch. 7, pp. 41-44]'
  ),
  q(
    'Which points does the prosecution use against Mrs Bunmi?',
    [
      'She owned the hotel',
      'She dismissed the staff on duty',
      'She left the party early',
      'She served the drinks herself, turned down help, replaced them afterwards and did not drink'
    ],
    3,
    'The prosecution leans on the details: Mrs Bunmi served the drinks, refused help, replaced them and did not drink the wine. [Ch. 7, pp. 41-44]'
  ),
  q(
    'How does the defence explain the replaced bottles?',
    [
      'Mrs Bunmi does not drink alcohol and was keeping the hotel\u2019s stock accounts accurate',
      'The bottles were broken in transit',
      'The wine belonged to the hotel rather than to her',
      'The bottles were a gift for Clara'
    ],
    0,
    'Barrister Jide Bode explains that Mrs Bunmi does not drink alcohol, and that she replaced the bottles to keep the hotel\u2019s stock accounts accurate. [Ch. 7, pp. 41-44]'
  ),
  q(
    'Who is Ade able to identify in the courtroom, and why?',
    [
      'Barrister Jide Bode, from the orphanage',
      'Dominic Otche, as the man he saw at the hotel gate',
      'Zani, as a hawking customer',
      'Jimmy, from prison'
    ],
    1,
    'When Zani, a room-service employee, is called to testify, Ade recognises the complainant Dominic Otche as the man he saw at the hotel gate. [Ch. 7, pp. 41-44]'
  ),
  q(
    'What problem affects the recording, and how is it solved?',
    [
      'It is blank; Ade repeats what he heard from memory',
      'It is on the wrong phone; Nagoma finds the right one',
      'It is muffled; the bailiff\u2019s audio equipment makes it clear to the courtroom',
      'It is deleted; the police recover it'
    ],
    2,
    'Nagoma locates the recording but the sound is muffled. The bailiff\u2019s audio equipment clarifies the conversation and the verdict goes Mrs Bunmi\u2019s way. [Ch. 7, pp. 41-44]'
  ),
  q(
    'Why does Ade agree to testify?',
    [
      'He is ordered to by the court',
      'He expects a reward from Mrs Bunmi',
      'Nagoma asks him for the last time',
      'Staying silent would weigh on his conscience'
    ],
    3,
    'Ade speaks because he knows staying silent would weigh on his conscience - the obverse of the family that dismissed his denial. [Ch. 7, pp. 41-44]'
  ),
  q(
    'How does the trial mirror Ade\u2019s own eviction?',
    [
      'His family accepted an allegation against him; in court he helps ensure someone else accused is heard',
      'Both happen in the same building',
      'He is accused a second time during the trial',
      'The same lawyer represented both sides'
    ],
    0,
    'Ade\u2019s family believed an allegation and dismissed his denial. In court he helps ensure another accused person is heard and the evidence considered. [Ch. 7, pp. 41-44]'
  ),
  q(
    'What position does Mrs Bunmi hold in De-Classic Group?',
    [
      'Junior partner',
      'Chairperson and largest shareholder',
      'Company secretary',
      'A minor shareholder with no say'
    ],
    1,
    'Mrs Bunmi was chairperson and the largest shareholder of De-Classic Group. She and the other two partners met to celebrate a private contract worth millions of dollars. [Ch. 8, The Written Words, pp. 45-48]'
  ),
  q(
    'What did Mrs Bunmi do with the wine at the partners\u2019 celebration?',
    [
      'She brought the hotel\u2019s wine',
      'She refused to serve any wine',
      'She served the hotel\u2019s chilled wine, then replaced it with wine she had brought',
      'She asked the hotel staff to serve it'
    ],
    2,
    'She served wine already chilled at the hotel, then replaced it with the wine she had brought - the detail that sounded suspicious at trial. [Ch. 8, pp. 45-48]'
  ),
  q(
    'What did Dominic claim Mrs Bunmi did, and why?',
    [
      'That she stole the contract',
      'That she cheated him out of his shares',
      'That she sold company property',
      'That she poisoned Clara to increase her share of the business and the contract'
    ],
    3,
    'Dominic claimed she poisoned Clara to increase her share of the business and of the contract. Mrs Bunmi\u2019s account lets readers reconsider the bottle swap. [Ch. 8, pp. 45-48]'
  ),
  q(
    'What does Mrs Bunmi say her detention taught her?',
    [
      'That losing her freedom showed her who cared for her regardless of her position',
      'That business is ruthless',
      'That she was wrong to run a business',
      'That she should have trusted her partners'
    ],
    0,
    'Mrs Bunmi says losing her freedom helped her recognise the people who cared for her regardless of her position. [Ch. 8, pp. 45-48]'
  ),
  q(
    'Which barrister draws the lesson about silence and corruption?',
    [
      'Barrister Tony Otche',
      'Barrister Jide Bode',
      'The judge',
      'Nagoma'
    ],
    1,
    'Barrister Jide Bode draws a lesson from Ade\u2019s testimony: staying silent in the face of corruption can cost someone else their future. [Ch. 8, pp. 45-48]'
  ),
  q(
    'What does Mrs Bunmi offer Ade after the trial?',
    [
      'A job at De-Classic Group',
      'A loan to start a business',
      'To adopt him',
      'A share in the hotel'
    ],
    2,
    'Mrs Bunmi offers to adopt Ade. The signed papers make their new family bond official, and she provides books and preparatory classes. [Ch. 8, pp. 45-48]'
  ),
  q(
    'What course does Ade finally gain admission to study?',
    [
      'Pharmacy',
      'Medical Laboratory Science',
      'Nursing',
      'Medicine and Surgery'
    ],
    3,
    'Ade gains admission to study Medicine and Surgery, qualifies as an ophthalmologist and eventually establishes a private hospital. [Ch. 8, pp. 45-48]'
  ),
  q(
    'What is the turning point that makes Ade\u2019s medical career possible?',
    [
      'His return to education, made possible by practical support after years of trying to study around work',
      'Winning a scholarship',
      'Inheriting his father\u2019s savings',
      'Being taken on at a hospital as an assistant'
    ],
    0,
    'The turning point is his return to education once practical support exists - books and preparatory classes - after years of trying to study while working. [Ch. 8, pp. 45-48]'
  ),
  q(
    'In Mrs Bunmi\u2019s analogy about marriage, what does water represent?',
    [
      'Wealth',
      'Love',
      'Trust',
      'Patience'
    ],
    1,
    'Water represents love; it lets the seed grow. What grows depends on the kind of seed - the person\u2019s other qualities. [Ch. 9, The Four Letters of Love, pp. 49-54]'
  ),
  q(
    'In the same analogy, what does the fruit represent?',
    [
      'Children of the marriage',
      'The reward of hard work',
      'A person\u2019s other qualities',
      'The passage of time'
    ],
    2,
    'The fruit represents a person\u2019s other qualities. Water allows growth; the kind of seed determines what grows, so affection can develop a relationship but character and compatibility shape what two people build. [Ch. 9, pp. 49-54]'
  ),
  q(
    'Why does Mrs Bunmi suggest visiting prisoners?',
    [
      'Because Ade owns the prison hospital',
      'Because Simi has a relative there',
      'Because it was part of her sentence',
      'Because she spent time in detention herself and knows what recognition means to a prisoner'
    ],
    3,
    'Having been in detention, Mrs Bunmi understands what it means for someone outside to recognise a prisoner\u2019s dignity. [Ch. 9, pp. 49-54]'
  ),
  q(
    'What do Ade and Mrs Bunmi celebrate shortly before the prison visit is suggested?',
    [
      'The completion of Ade\u2019s hospital',
      'The success of Ade\u2019s clinic',
      'Simi\u2019s admission to university',
      'The anniversary of the verdict'
    ],
    0,
    'After celebrating the completion of Ade\u2019s hospital, Mrs Bunmi suggests visiting prisoners. [Ch. 9, pp. 49-54]'
  ),
  q(
    'How does Ade meet Simi again as an adult?',
    [
      'At the prison gate',
      'At a traffic light, where she is selling cold drinks',
      'At the hospital where his mother works',
      'At the Deji family house'
    ],
    1,
    'Ade buys an orange from a young hawker, then spots Simi selling cold drinks at the traffic light - recalling his own days selling drinks between cars. [Ch. 9, pp. 49-54]'
  ),
  q(
    'What memory of Ade\u2019s does Mrs Bunmi use to discuss early choices about relationships?',
    [
      'His first day at the graphic-design training',
      'His argument with Jerry about money',
      'A brief school relationship he started after friends taunted him',
      'The day he met Amaka'
    ],
    2,
    'Ade remembers a brief relationship he began at school after friends taunted him; Mrs Bunmi uses it to show how surroundings and friends shape early choices. [Ch. 9, pp. 49-54]'
  ),
  q(
    'Who guides the visitors through the prison?',
    [
      'Officer Tope',
      'Barrister Jide Bode',
      'Warden Emeka',
      'Officer Duke'
    ],
    3,
    'Officer Duke guides the visitors through the prison, where they meet Tope, Jimmy, Emeka and Bayo. [Ch. 10, The Cost of Freedom, pp. 55-60]'
  ),
  q(
    'What is the title of Jimmy\u2019s artwork, and what does it express?',
    [
      'Home Away from Home, a padlock and key expressing hope of release',
      'The Long Road, his regret',
      'Wounds, a picture of his mother',
      'Second Chance, a portrait of Ade'
    ],
    0,
    'Jimmy\u2019s artwork Home Away from Home depicts a padlock and key - his hope of release. [Ch. 10, pp. 55-60]'
  ),
  q(
    'What offence is Jimmy serving, and for how long?',
    [
      'Robbery, 10 years',
      'A cocaine-related trafficking offence, 15 years',
      'Murder, life',
      'Fraud, 5 years'
    ],
    1,
    'Jimmy is serving 15 years for a cocaine-related trafficking offence and admits he still struggles with addiction. [Ch. 10, pp. 55-60]'
  ),
  q(
    'What habit does Ade suggest Jimmy adopt?',
    [
      'Writing poetry',
      'Teaching other prisoners',
      'Regular exercise as a constructive habit',
      'Studying for a certificate'
    ],
    2,
    'Ade suggests a constructive habit such as regular exercise - which gives freedom its second meaning: the ability to act on one\u2019s intentions when a destructive habit has taken hold. [Ch. 10, pp. 55-60]'
  ),
  q(
    'How does Jimmy\u2019s story connect to Ade\u2019s own history?',
    [
      'Jimmy knew Ade\u2019s father',
      'Both were accused by the same person',
      'Jimmy sold drinks to Ade',
      'It recalls the cocaine allegation that led to Ade\u2019s eviction'
    ],
    3,
    'Jimmy\u2019s cocaine offence recalls the cocaine allegation that drove Ade out of Uncle Deji\u2019s house. [Ch. 10, pp. 55-60]'
  ),
  q(
    'What does Jerry admit to Ade in prison?',
    [
      'That he wasted his potential and wishes he had listened to Ade',
      'That he was innocent all along',
      'That Ade betrayed him',
      'That he has never been convicted'
    ],
    0,
    'Jerry, injured and awaiting trial, admits he wasted his potential and wishes he had listened to Ade - closing the earlier argument about quick money. [Ch. 10, pp. 55-60]'
  ),
  q(
    'What gesture does Ade make towards Jerry at the end of the chapter?',
    [
      'He walks away without speaking',
      'He reaches for him through the bars when Jerry falls',
      'He reports him to Officer Duke',
      'He pays his fine'
    ],
    1,
    'When Jerry falls, Ade reaches for him through the bars - he still cares, and the novel leaves Jerry\u2019s future open. [Ch. 10, pp. 55-60]'
  ),
  q(
    'What does Simi ask Ade to do in the final chapter?',
    [
      'To take her to Mrs Bunmi',
      'To look for David abroad',
      'To help the aunt who once ordered him out of her home',
      'To pay for Uncle Deji\u2019s treatment'
    ],
    2,
    'Simi turns to Ade because Mrs Deji has lost her sight - asking him to help the woman who once drove him from her house. [Ch. 11, Collision, pp. 61-64]'
  ),
  q(
    'What caused Mrs Deji\u2019s loss of sight?',
    [
      'An accident at the drinks business',
      'A long-standing inherited condition',
      'A reaction to medication for high blood pressure',
      'Complications following surgery for endophthalmitis'
    ],
    3,
    'Mrs Deji lost her sight after complications following surgery for endophthalmitis. A B-scan confirms complete retinal detachment in both eyes. [Ch. 11, pp. 61-64]'
  ),
  q(
    'What is the Deji family\u2019s position when Simi comes to Ade?',
    [
      'Mrs Deji has lost money in the drinks business; Uncle Deji struggles with addiction; David is abroad and out of contact',
      'Prosperous and supportive',
      'All of them are living abroad',
      'Uncle Deji has remarried'
    ],
    0,
    'The household is under strain: Mrs Deji has lost money in her drinks business, Uncle Deji struggles with addiction and David is abroad on a scholarship and out of contact. [Ch. 11, pp. 61-64]'
  ),
  q(
    'What chance does Ade estimate of restoring Mrs Deji\u2019s sight?',
    [
      'About 10 per cent',
      'About 30 per cent',
      'About 50 per cent',
      'Almost certain'
    ],
    1,
    'Ade estimates a 30 per cent chance and leads a surgical team through a five-hour operation. [Ch. 11, pp. 61-64]'
  ),
  q(
    'What is the immediate result of the operation?',
    [
      'She sees clearly at once',
      'The operation fails completely and she never recovers sight',
      'There is at first no evidence she can perceive light; she later reports blurry vision and improves over the following month',
      'She recovers in a matter of days'
    ],
    2,
    'At first there is no evidence she can perceive light. She later reports blurry vision and improves over the following month. [Ch. 11, pp. 61-64]'
  ),
  q(
    'What does Mrs Deji do when she learns who operated on her?',
    [
      'She refuses treatment',
      'She asks to be moved to another hospital',
      'She says nothing',
      'She apologises, and Ade forgives her'
    ],
    3,
    'When Mrs Deji learns who operated on her, she apologises and Ade forgives her. Uncle Deji also expresses regret for failing to help him. [Ch. 11, pp. 61-64]'
  ),
  q(
    'Where does Simi\u2019s distress take Ade back, and why does it matter?',
    [
      'To the hospital where his father died - where he once could only wait for news, and now can offer care',
      'To the orphanage where his mother grew up',
      'To the court where the trial held',
      'To the hotel gate where he recorded Dominic'
    ],
    0,
    'Simi\u2019s distress brings Ade back to the hospital where his father died. In the opening chapters he could only wait; now he has the training to help while Simi waits. [Ch. 11, pp. 61-64]'
  ),
  q(
    'What does the novel suggest the difference between wounds and wings finally lies in?',
    [
      'How much hardship a person endures',
      'What a person does with the hardship he has experienced',
      'Whether one is lucky in one\u2019s family',
      'How much formal education one receives'
    ],
    1,
    'For Ade the link between wounds and wings lies in what he does with the hardship: he uses the skills he fought to acquire to help someone whose earlier actions made that training harder to reach. [Ch. 11, pp. 61-64]'
  ),
];

module.exports = { NOVEL, QUESTIONS };
