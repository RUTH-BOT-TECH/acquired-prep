'use strict';

/**
 * Seed the leaderboard with demo students.
 *
 *   node scripts/seed-leaderboard.js            # seed (or refresh)
 *   node scripts/seed-leaderboard.js --clear    # remove every demo student
 *   node scripts/seed-leaderboard.js --force    # seed even if real students exist
 *
 * Demo rows carry is_seed = TRUE so the whole set can be identified and removed
 * once real students fill the board:
 *     node scripts/seed-leaderboard.js --clear
 *
 * Usage against production:
 *   DATABASE_URL=... STORAGE_DRIVER=postgres node scripts/seed-leaderboard.js
 */
const path = require('node:path');

process.env.STORAGE_DRIVER = process.env.STORAGE_DRIVER || 'sqlite';

const { getStore } = require('../server/store');
const { STUDENTS } = require('./seed/students');

const DAY = 86400000;
const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

async function main() {
  const clear = process.argv.includes('--clear');
  const force = process.argv.includes('--force');

  const store = await getStore();
  await store.init();

  if (clear) {
    let removed = 0;
    for (const s of STUDENTS) {
      const existing = await store.getUser(s.phone);
      if (existing && existing.is_seed) {
        await store.deleteUser(s.phone);
        removed++;
      }
    }
    console.log(`cleared ${removed} demo student${removed === 1 ? '' : 's'}`);
    await store.flush?.();
    process.exit(0);
  }

  // Guard: warn if real students already have scores, since demo rows will sit
  // alongside them until cleared.
  if (!force) {
    const existing = await store.leaderboard(50);
    const real = existing.filter((u) => !u.is_seed && Number(u.score) > 0);
    if (real.length > 0) {
      console.log(
        `refusing to seed: ${real.length} real student(s) already have scores.\n` +
        'Demo rows would distort the board. Use --force only if you know why.'
      );
      process.exit(0);
    }
  }

  let created = 0;
  for (const s of STUDENTS) {
    // A plausible activity window: joined `days` ago, last answered yesterday.
    //
    // Yesterday matters. isStreakAlive() keeps a streak only if the student has
    // answered today OR yesterday — anything older is correctly treated as dead.
    // Seeding "today" would count as +1 to a streak, so yesterday is the honest
    // choice: the streak is still live, and the number displayed is the number
    // the student has actually earned.
    const lastAnswerDaysAgo = 1;
    await store.saveUser({
      phone: s.phone,
      name: s.name,
      score: s.score,
      streak: s.streak,
      longest_streak: s.longest,
      last_answer_date: daysAgo(lastAnswerDaysAgo),
      subjects: s.subjects,
      premium_until: null,
      is_banned: false,
      is_seed: true,
      created_at: new Date(Date.now() - s.days * DAY).toISOString(),
    });
    created++;
  }

  await store.flush?.();
  const board = await store.leaderboard(50);
  console.log(`seeded ${created} demo students`);
  console.log(`leaderboard now shows ${board.length} entries`);
  for (const u of board.slice(0, 5)) {
    console.log(`  ${u.name} — ${u.score} pts`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
