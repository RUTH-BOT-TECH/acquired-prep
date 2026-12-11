'use strict';

/**
 * Demo students for the leaderboard.
 *
 * These are SEED records, not fake activity: each one is a real user row, flagged
 * with `is_seed = TRUE` so the whole set can be identified and removed with one
 * statement when the board fills with genuine students.
 *
 * Scores are deliberately spread — a board where everyone sits on 4,000 points
 * looks fake. Points roughly track how far each student is through the corpus
 * (score ≈ correct answers × 10), with streaks in a believable band.
 */
const STUDENTS = [
  { name: 'Adaeze Okonkwo',   phone: '2348010000001', score: 4680, streak: 41, longest: 41, days: 62, subjects: ['English', 'Biology', 'Chemistry', 'Physics'] },
  { name: 'Ibrahim Musa',     phone: '2348010000002', score: 4310, streak: 12, longest: 35, days: 58, subjects: ['English', 'Mathematics', 'Physics', 'Chemistry'] },
  { name: 'Chiamaka Nwosu',   phone: '2348010000003', score: 3975, streak: 27, longest: 27, days: 51, subjects: ['English', 'Biology', 'Chemistry', 'Agricultural Science'] },
  { name: 'Tunde Adeyemi',    phone: '2348010000004', score: 3640, streak: 6,  longest: 22, days: 47, subjects: ['English', 'Economics', 'Government', 'Commerce'] },
  { name: 'Blessing Eze',     phone: '2348010000005', score: 3320, streak: 19, longest: 19, days: 44, subjects: ['English', 'Biology', 'Chemistry', 'Physics'] },
  { name: 'Yusuf Bello',      phone: '2348010000006', score: 3085, streak: 3,  longest: 18, days: 40, subjects: ['English', 'Mathematics', 'Physics', 'Further Mathematics'] },
  { name: 'Ngozi Uche',       phone: '2348010000007', score: 2760, streak: 14, longest: 14, days: 37, subjects: ['English', 'Government', 'Literature in English', 'Christian Religious Studies'] },
  { name: 'Samuel Ojo',       phone: '2348010000008', score: 2415, streak: 8,  longest: 16, days: 33, subjects: ['English', 'Mathematics', 'Economics', 'Geography'] },
  { name: 'Fatima Suleiman',  phone: '2348010000009', score: 2190, streak: 21, longest: 21, days: 31, subjects: ['English', 'Biology', 'Islamic Studies', 'Chemistry'] },
  { name: 'Emeka Nnamdi',     phone: '2348010000010', score: 1980, streak: 2,  longest: 11, days: 28, subjects: ['English', 'Physics', 'Mathematics', 'Computer Studies'] },
  { name: 'Aisha Garba',      phone: '2348010000011', score: 1745, streak: 9,  longest: 12, days: 25, subjects: ['English', 'Biology', 'Chemistry', 'Home Economics'] },
  { name: 'Oluwaseun Bakare', phone: '2348010000012', score: 1520, streak: 5,  longest: 9,  days: 22, subjects: ['English', 'Economics', 'Principles of Accounts', 'Commerce'] },
  { name: 'Grace Achebe',     phone: '2348010000013', score: 1265, streak: 11, longest: 11, days: 19, subjects: ['English', 'Literature in English', 'Government', 'History'] },
  { name: 'Musa Danjuma',     phone: '2348010000014', score: 940,  streak: 4,  longest: 7,  days: 15, subjects: ['English', 'Mathematics', 'Physics', 'Chemistry'] },
  { name: 'Precious Etim',    phone: '2348010000015', score: 715,  streak: 1,  longest: 6,  days: 12, subjects: ['English', 'Biology', 'Agricultural Science', 'Geography'] },
];

module.exports = { STUDENTS };
