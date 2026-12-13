'use strict';

/**
 * Scoring, streaks and dates.
 * All calendar maths happens in Africa/Lagos (UTC+1, no daylight saving),
 * because that is where the students are.
 */
const config = require('../config');

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

/** YYYY-MM-DD in Africa/Lagos for a given Date (defaults to now). */
function lagosDate(d = new Date()) {
  return new Date(d.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(fromDate, toDate) {
  const a = Date.parse(`${fromDate}T00:00:00Z`);
  const b = Date.parse(`${toDate}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Update streak fields after an answer.
 *  - first answer ever            → streak 1
 *  - answered yesterday           → streak + 1
 *  - already answered today       → streak unchanged
 *  - gap of 2+ days               → streak resets to 1
 */
function applyStreak(user, today = lagosDate()) {
  const last = user.last_answer_date || null;
  let streak = Number(user.streak || 0);

  if (!last) {
    streak = 1;
  } else {
    const gap = daysBetween(last, today);
    if (gap === 0) {
      streak = Math.max(streak, 1);
    } else if (gap === 1) {
      streak = streak + 1;
    } else {
      streak = 1;
    }
  }

  user.streak = streak;
  user.last_answer_date = today;
  user.longest_streak = Math.max(Number(user.longest_streak || 0), streak);
  return user;
}

/** True when the stored streak is no longer alive (used for display). */
function isStreakAlive(user, today = lagosDate()) {
  if (!user.last_answer_date) return false;
  return daysBetween(user.last_answer_date, today) <= 1;
}

function pointsForAnswer({ correct, streak }) {
  if (!correct) return 0;
  const bonusDays = Math.min(Math.max(streak - 1, 0), config.streakBonusCapDays);
  return config.pointsPerCorrect + bonusDays * config.streakBonusPoints;
}

/** JAMB 2027 countdown shown in score cards and reminders. */
function examCountdown(today = lagosDate()) {
  const days = Math.ceil((Date.parse(`${config.examDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return {
    examDate: config.examDate,
    // JAMB sat the 2027 paper over a window, not on one day, and a student's
    // own paper can fall anywhere inside it. The countdown is pinned to the
    // opening day so nobody plans for the last one.
    examDateEnd: config.examDateEnd || config.examDate,
    daysLeft: Math.max(days, 0),
  };
}

function isPremium(user, today = lagosDate()) {
  if (!user || !user.premium_until) return false;
  return user.premium_until >= today;
}

function addDaysToDate(dateStr, days) {
  return addDays(dateStr, days);
}

module.exports = {
  lagosDate,
  addDays,
  daysBetween,
  applyStreak,
  isStreakAlive,
  pointsForAnswer,
  examCountdown,
  isPremium,
  addDaysToDate,
};
