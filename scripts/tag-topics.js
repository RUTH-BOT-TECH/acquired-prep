#!/usr/bin/env node
'use strict';

/**
 * Derive a topic for every question so past questions can be browsed the way
 * myschool lets you: by topic, not just by subject and year.
 *
 * The source data carries `subject` and `year` and nothing else — there is no
 * topic field anywhere in the bank. Without one, "Topic by Topic" cannot exist
 * and a candidate revising photosynthesis has to read 598 Biology questions to
 * find the eleven that matter.
 *
 * This assigns each row to ONE syllabus topic using keyword evidence drawn from
 * the JAMB syllabus topic names. It is a classifier, not an oracle: `topic` is
 * written alongside `topic_confidence` so low-confidence guesses can be
 * reviewed, and a row that matches nothing is honestly left as "General".
 *
 *   node scripts/tag-topics.js            # dry run — report only
 *   node scripts/tag-topics.js --write    # write topic fields into the data
 */

const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
const WRITE = process.argv.includes('--write');

/**
 * Topic rules per subject. Each rule is [topicName, regex] and is tried in
 * order; the FIRST match wins, so specific rules must come before general ones.
 * Patterns run against the question stem plus its options, lower-cased.
 */
const RULES = {
  Biology: [
    ['Genetics & Evolution', /\b(genetic|allele|gene|chromosom|dominant|recessive|mendel|mutation|heredit|evolution|species|natural selection|genotype|phenotype|hybrid|cross(ing)?|blood group)\b/],
    ['Ecology & Environment', /\b(ecolog|ecosystem|habitat|population|community|food (chain|web)|biome|biosphere|pollut|conservation|decompos|symbios|parasit|predator|environment)\b/],
    ['Reproduction & Development', /\b(reproduc|fertilis|fertiliz|gamete|ovul|menstrual|pregnan|embryo|foetus|fetus|pollinat|seed|germinat|metamorphos|larva|pupa)\b/],
    ['Cell Biology', /\b(cell|organelle|nucleus|mitochondri|chloroplast|cytoplasm|membrane|osmosis|diffusion|plasmolys|mitosis|meiosis|protoplasm|vacuole)\b/],
    ['Nutrition & Digestion', /\b(nutrition|digest|enzyme|vitamin|malnutrition|diet|starch|protein|carbohydrat|photosynthes|ingest|assimilat|absorpt)\b/],
    ['Respiration & Excretion', /\b(respir|breath|excret|kidney|nephron|urine|lung|gaseous exchange|oxygen debt|glycolys|homeostas|osmoregulat)\b/],
    ['Transport & Circulation', /\b(transpir|translocat|blood|circulat|heart|artery|vein|capillar|xylem|phloem|lymph|haemoglobin|vessel)\b/],
    ['Nervous System & Senses', /\b(nervous|neuron|nerve|brain|spinal|reflex|synapse|hormone|endocrine|eye|ear|sensory|impulse)\b/],
    ['Support, Movement & Skeleton', /\b(skelet|bone|muscle|joint|locomot|support|exoskelet|vertebra)\b/],
    ['Microorganisms & Disease', /\b(bacteri|virus|fungi|pathogen|disease|immun|vaccin|antibiotic|sterilis|ferment|yeast|micro-?organis|protozoa)\b/],
    ['Plant Biology', /\b(plant|leaf|leaves|root|stem|flower|botan|xylem|transpiration)\b/],
    ['Animal Classification', /\b(arthropod|insect|mammal|reptile|amphibian|bird|fish|invertebrat|vertebrat|phylum|classif|taxonom)\b/],
  ],
  Chemistry: [
    ['Organic Chemistry', /\b(alkan|alken|alkyn|benzene|hydrocarbon|alcohol|ester|ketone|aldehyde|carboxylic|isomer|polymer|organic|petroleum|soap|detergent|functional group|ethanol|methane|ethene)\b/],
    ['Acids, Bases & Salts', /\b(acid|base|alkali|ph\b|salt|neutralis|neutraliz|titrat|indicator|buffer|hydrolysis)\b/],
    ['Electrochemistry', /\b(electrolys|electrode|electrochemical|cell potential|oxidat|reduct|galvanic|anode|cathode|rusting)\b/],
    ['Chemical Bonding & Structure', /\b(bond|ionic|covalent|metallic|structure|molecul|intermolecular|hybridis|lattice|crystal)\b/],
    ['Stoichiometry & Mole Concept', /\b(mole|stoichiomet|avogadro|empirical|molar|concentration|percentage yield|equation of reaction)\b/],
    ['Thermochemistry & Energetics', /\b(enthalpy|thermochem|calorimet|exotherm|endotherm|energy change|bond energy)\b/],
    ['Rates & Equilibrium', /\b(rate of reaction|equilibri|le chatelier|catalys|activation energy|reversible)\b/],
    ['Gases & Gas Laws', /\b(gas law|boyle|charles|ideal gas|partial pressure|vapour pressure|molar volume|avogadro.{0,10}law)\b/],
    ['Atomic Structure & Periodicity', /\b(atom|isotop|electron configuration|ionis|periodic|group|period|valency|quantum|orbital|radioactiv)\b/],
    ['Separation Techniques', /\b(distill|chromatograph|filtration|sublimat|separat|purif|extraction|crystallis|crystalliz)\b/],
    ['Metals & Extraction', /\b(metal|ore|extraction|alloy|smelt|blast furnace|corrosion|copper|iron|aluminium|zinc)\b/],
    ['Non-metals & Compounds', /\b(nitrogen|sulphur|chlorine|oxygen|hydrogen|carbon|ammonia|halogen)\b/],
  ],
  Physics: [
    ['Waves, Sound & Light', /\b(wave|sound|light|frequency|wavelength|refract|reflect|diffract|interfer|lens|mirror|resonan|doppler|dispersion|prism)\b/],
    ['Electricity & Magnetism', /\b(electric|current|voltage|resist|ohm|circuit|capacitor|magnet|induct|transformer|electromotive|charge|power|battery|ammeter|voltmeter)\b/],
    ['Mechanics & Motion', /\b(motion|velocity|accelerat|speed|force|momentum|newton|friction|inertia|projectile|equilibrium|collision|circular)\b/],
    ['Heat & Thermal Physics', /\b(heat|temperatur|thermal|specific heat|latent|conduction|convection|radiation|thermometer|expansion)\b/],
    ['Work, Energy & Power', /\b(work|energy|power|joule|potential energy|kinetic|efficien|machine|lever|pulley|incline)\b/],
    ['Pressure & Fluids', /\b(pressure|density|float|buoyan|archimedes|hydraulic|liquid|viscos|surface tension|pascal)\b/],
    ['Modern & Atomic Physics', /\b(radioactiv|nuclear|atom|electron|photoelectr|quantum|x-ray|isotop|fission|fusion)\b/],
    ['Gravitation', /\b(gravity|gravitation|orbit|satellite|escape velocity|planet|kepler)\b/],
    ['Waves & Oscillation', /\b(oscillat|simple harmonic|pendulum|vibrat|amplitude|period)\b/],
  ],
  Mathematics: [
    ['Algebra', /\b(algebra|equation|simultaneous|quadratic|polynomial|factoris|factoriz|inequalit|indices|logarithm|surds?|binomial|sequence|series|progression)\b/],
    ['Geometry & Trigonometry', /\b(trigonometr|sine|cosine|tangent|angle|triangle|circle|polygon|theorem|geometr|bearing|sector|arc|chord|pythagoras)\b/],
    ['Calculus', /\b(differentiat|integrat|derivative|calculus|gradient|tangent to|maximum|minimum|rate of change)\b/],
    ['Statistics & Probability', /\b(probabilit|statistic|mean|median|mode|frequency|histogram|variance|standard deviation|permutation|combination|distribution)\b/],
    ['Number & Numeration', /\b(number|numeral|integer|fraction|decimal|percentage|ratio|proportion|simplify|evaluate|base \w+|hcf|lcm|prime)\b/],
    ['Sets & Logic', /\b(set|subset|union|intersection|venn|universal set|complement)\b/],
    ['Mensuration', /\b(area|volume|perimeter|surface area|cylinder|cone|sphere|cuboid|prism|pyramid|capacity)\b/],
    ['Matrices & Vectors', /\b(matrix|matrices|determinant|vector|magnitude|scalar|dot product)\b/],
    ['Coordinate Geometry', /\b(coordinate|midpoint|distance between|equation of a line|slope|intercept|locus|parabola)\b/],
  ],
  English: [
    ['Oral English (Stress & Intonation)', /\b(stress pattern|stressed syllable|emphatic stress|intonation|capital letters)\b/],
    ['Oral English (Vowels & Consonants)', /\b(vowel|consonant|diphthong|phoneme|sound \/|pronounc|phonetic|syllab)\b/],
    ['Synonyms & Antonyms', /\b(nearest in meaning|opposite in meaning|synonym|antonym|most nearly)\b/],
    ['Grammar & Usage', /\b(grammatic|tense|concord|preposition|article|pronoun|verb|adjective|adverb|conjunction|clause|phrase|sentence)\b/],
    ['Comprehension', /\b(passage|according to the passage|in the passage|gap labelled|title for the passage)\b/],
    ['Vocabulary & Idioms', /\b(idiom|expression|figure of speech|metaphor|simile|proverb|word or phrase)\b/],
    ['Lexis & Structure', /\b(fill the gap|complete the sentence|choose the option that best)\b/],
    ['Essay & Letter Writing', /\b(essay|letter|formal letter|informal letter|article|speech|debate)\b/],
  ],
  Economics: [
    ['Demand & Supply', /\b(demand|supply|elasticit|equilibrium price|market price|equilibrium quantity)\b/],
    ['Money & Banking', /\b(money|bank|inflation|deflation|credit|interest rate|central bank|monetary)\b/],
    ['National Income', /\b(national income|gdp|gnp|gross domestic|per capita|national output)\b/],
    ['International Trade', /\b(international trade|balance of payment|exchange rate|export|import|tariff|devaluation)\b/],
    ['Production & Cost', /\b(production|cost|revenue|profit|scale of production|factors of production)\b/],
    ['Market Structure', /\b(monopol|oligopol|perfect competition|market structure|duopol)\b/],
    ['Public Finance', /\b(tax|budget|public expenditure|fiscal|subsid|government revenue)\b/],
    ['Population & Labour', /\b(population|labour|unemploy|migration|census|workforce)\b/],
  ],
  Government: [
    ['Constitution & Constitutionalism', /\b(constitution|constitutionalism|amendment|rule of law|supremacy)\b/],
    ['Federalism & Devolution', /\b(federal|federation|devolution|unitar|confederat|state creation|local government)\b/],
    ['Elections & Electoral Systems', /\b(election|electoral|ballot|suffrage|franchise|voting|constituenc|referendum)\b/],
    ['Political Parties & Pressure Groups', /\b(political part|party system|pressure group|interest group|lobby)\b/],
    ['Arms of Government', /\b(legislat|executive|judiciar|parliament|national assembly|separation of powers|checks and balance)\b/],
    ['Citizenship & Rights', /\b(citizen|rights|fundamental human|duties|obligation|human right)\b/],
    ['Public Administration', /\b(civil service|public service|bureaucrac|public corporation|administration)\b/],
    ['International Relations', /\b(united nations|au\b|ecowas|commonwealth|foreign policy|international organisation|opec)\b/],
  ],
  'Christian Religious Studies': [
    ['Life & Teachings of Jesus', /\b(jesus|christ|sermon|parable|miracle|gospel|disciple|peter|paul)\b/],
    ['Old Testament', /\b(creation|abraham|moses|david|solomon|prophet|israel|exodus|genesis|isaiah|jeremiah|elijah)\b/],
    ['Epistles & Early Church', /\b(epistle|early church|pentecost|corinthian|roman|ephesian|galatian|apostle)\b/],
    ['Christian Ethics', /\b(ethic|moral|sin|forgivenes|love|obedience|faith|justic|righteous)\b/],
    ['Church & Society', /\b(church|marriage|family|state|authority|worship|sacrament|baptism|communion)\b/],
  ],
  'Islamic Studies': [
    ['Qur\'an', /\b(qur|surah|ayah|revelation|makkah|madinah)\b/],
    ['Hadith', /\b(hadith|sunnah|narrat|isnad)\b/],
    ['Fiqh & Ibadah', /\b(prayer|salah|zakat|fasting|hajj|pilgrimage|wudhu|fiqh|shariah|marriage|inheritance)\b/],
    ['Islamic History', /\b(caliph|ummah|battle|muhammad|companion|khalifah|jihad|hijrah)\b/],
    ['Aqidah', /\b(iman|tawhid|aqidah|belief|angels|hereafter|qiyamah)\b/],
  ],
  'Agricultural Science': [
    ['Crop Production', /\b(crop|planting|cultivat|harvest|seed|fertilis|fertiliz|weed|pest|irrigat|soil)\b/],
    ['Animal Production', /\b(animal|livestock|poultry|cattle|goat|sheep|pig|feed|breed|hatchery)\b/],
    ['Farm Management & Economics', /\b(farm management|cost|profit|marketing|record|account|finance|loan|labour)\b/],
    ['Agricultural Tools & Machinery', /\b(implement|machinery|tractor|plough|harrow|hoe|cutlass|sprayer)\b/],
    ['Soil Science', /\b(soil|erosion|fertility|manure|compost|ph of soil|texture)\b/],
    ['Fishery & Forestry', /\b(fish|aquacultur|pond|forest|timber|afforest|silvicultur)\b/],
  ],
  'Principles of Accounts': [
    ['Double Entry & Ledgers', /\b(double entry|ledger|journal|trial balance|posting|debit|credit\b)/],
    ['Trial Balance & Errors', /\b(trial balance|error of|suspense|correction of error|disagreement)/],
    ['Final Accounts', /\b(trading|profit and loss|balance sheet|appropriation|manufacturing account|final account)/],
    ['Depreciation & Fixed Assets', /\b(depreciat|fixed asset|accumulated|diminishing|straight line|disposal)/],
    ['Control Accounts & Reconciliation', /\b(control account|bank reconciliation|reconcil|impress|petty cash)/],
    ['Partnership & Company Accounts', /\b(partnership|goodwill|company|share capital|debenture|dividend|capital account)/],
    ['Cash Book & Books of Prime Entry', /\b(cash book|petty cash|prime entry|invoice|receipt|voucher)/],
  ],
  Commerce: [
    ['Trade & Distribution', /\b(trade|wholesal|retail|channel of distribution|middlem|export|import)/],
    ['Business Organisation', /\b(sole trad|partnership|company|co-?operative|public corporation|business unit|organisation)/],
    ['Finance & Banking', /\b(bank|insurance|finance|capital|loan|credit|money market|stock exchange)/],
    ['Marketing', /\b(marketing|advertis|promotion|brand|consumer|market research|product|pricing)/],
    ['Commerce & Government', /\b(government|tax|subsid|regulation|chamber of commerce|trade association)/],
  ],
  'Computer Studies': [
    ['Hardware & Components', /\b(hardware|processor|cpu|memory|ram\b|rom\b|motherboard|peripheral|input device|output device|storage device)/],
    ['Software & Operating Systems', /\b(software|operating system|application|program|compiler|interpreter|utility|firmware)/],
    ['Networks & Internet', /\b(network|internet|topology|lan\b|wan\b|protocol|bandwidth|router|server|world wide web|http)/],
    ['Data & Information', /\b(data|information|database|file|record|field|processing|byte|bit\b)/],
    ['Computer History & Generations', /\b(generation|abacus|pascaline|eniac|analytical engine|charles babbage|history of computer)/],
    ['Programming', /\b(algorithm|flowchart|programming|pseudocode|loop|variable|debug|code)/],
  ],
  Geography: [
    ['Map Reading & Scale', /\b(map|scale|contour|bearing|grid reference|relief|projection)/],
    ['Climate & Weather', /\b(climate|weather|rainfall|temperature|wind|pressure|humidity|tropical|monsoon)/],
    ['Landforms & Geology', /\b(landform|volcan|earthquake|plate|erosion|delta|mountain|plateau|valley|rock)/],
    ['Population & Settlement', /\b(population|settlement|urban|rural|migration|census|density)/],
    ['Agriculture & Industry', /\b(agricultur|industry|industrial|crop|livestock|manufactur|mining)/],
    ['Regional Geography of Nigeria', /\b(nigeria|lagos|niger delta|sahara|west africa|region)/],
  ],
  History: [
    ['Colonial Rule', /\b(colonial|indirect rule|amalgamation|british|governor|protectorate|lugard)/],
    ['Nationalism & Independence', /\b(nationalis|independence|npdc|ncnc|action group|agit|constitution of)/],
    ['Pre-Colonial States', /\b(oyo|benin|kanem|bornu|sokoto|caliphate|jukun|igbo|hausa state|kingdom)/],
    ['Military Rule', /\b(military|coup|regime|barracks|january 1966|ijaw|interim)/],
    ['International Relations', /\b(second world war|league of nations|united nations|ecowas|foreign)/],
  ],
  'Literature in English': [
    ['Drama', /\b(dram|play|act\b|scene|protagonist|tragedy|comedy|stage|soliloquy)/],
    ['Poetry', /\b(poem|poet|stanza|rhyme|metre|verse|metaphor|imagery)/],
    ['Prose & Novel', /\b(novel|prose|narrat|character|plot|theme|chapter)/],
    ['Literary Devices', /\b(simile|metaphor|irony|alliteration|personification|hyperbole|onomatopoeia|figure of speech)/],
  ],
  'Physical & Health Education': [
    ['Athletics & Track Events', /\b(athletic|track|sprint|relay|hurdle|marathon|race)/],
    ['Ball Games', /\b(football|soccer|basketball|volleyball|handball|tennis|hockey|netball)/],
    ['Health & First Aid', /\b(health|first aid|injur|hygiene|disease|nutrition|fitness|exercise)/],
    ['Anatomy & Physiology', /\b(muscle|bone|joint|skelet|cardiovascular|respirat|body system)/],
    ['Sports Administration', /\b(official|referee|coach|administration|organisation|tournament|olympic)/],
  ],
  'Home Economics': [
    ['Food & Nutrition', /\b(food|nutrition|vitamin|protein|cook|meal|diet|preserv)/],
    ['Clothing & Textiles', /\b(cloth|textile|sew|stitch|garment|fabric|pattern)/],
    ['Home Management', /\b(home management|budget|clean|care of|household|family resource)/],
    ['Child Development', /\b(child|pregnan|infant|weaning|development|care of the baby)/],
  ],
  French: [
    ['Grammar & Conjugation', /\b(conjug|verbe|grammaire|temps|accord|pronom|adjectif|article)/],
    ['Vocabulary & Comprehension', /\b(compréhension|passage|sens|synonyme|contraire|mot)/],
    ['Culture & Civilisation', /\b(culture|civilisation|france|français|afrique)/],
  ],
};

/** Lower-cased searchable text for a row. */
function textOf(row) {
  const opts = Object.values(row.options || {}).join(' ');
  const exp = row.explanation || '';
  return `${row.question || ''} ${opts} ${exp}`.toLowerCase();
}

const files = fs.readdirSync(DATA).filter((f) => f.endsWith('_questions.json'));
let assigned = 0;
let general = 0;
const report = {};

for (const file of files.sort()) {
  const full = path.join(DATA, file);
  const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
  const rows = Array.isArray(raw) ? raw : raw.questions || raw;
  const subject = rows[0]?.subject;
  const rules = RULES[subject];

  const counts = {};
  let changed = false;

  for (const row of rows) {
    if (!rules) {
      row.topic = 'General';
      row.topic_confidence = 'none';
      general++;
      counts.General = (counts.General || 0) + 1;
      continue;
    }
    const text = textOf(row);
    let hit = null;
    for (const [topic, re] of rules) {
      if (re.test(text)) { hit = topic; break; }
    }
    /* Score confidence by how many times the winning rule's vocabulary
     * appears — one stray word in a long explanation is weak evidence. */
    let conf = 'low';
    if (hit) {
      const re = rules.find(([t]) => t === hit)[1];
      const matches = (text.match(new RegExp(re.source, 'g')) || []).length;
      conf = matches >= 3 ? 'high' : matches === 2 ? 'medium' : 'low';
      assigned++;
    } else {
      row.topic = 'General';
      row.topic_confidence = 'none';
      general++;
      counts.General = (counts.General || 0) + 1;
      continue;
    }
    row.topic = hit;
    row.topic_confidence = conf;
    counts[hit] = (counts[hit] || 0) + 1;
    changed = true;
  }

  report[subject || file] = counts;
  if (WRITE && changed) {
    fs.writeFileSync(full, JSON.stringify(raw, null, 2) + '\n');
  }
}

console.log(`\n  ${WRITE ? 'WROTE' : 'DRY RUN — pass --write to save'}`);
console.log(`  tagged by rule : ${assigned}`);
console.log(`  left General   : ${general}\n`);
for (const [subject, counts] of Object.entries(report)) {
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  console.log(`  ${subject}`);
  for (const [t, n] of top) console.log(`      ${String(n).padStart(4)}  ${t}`);
  console.log('');
}
