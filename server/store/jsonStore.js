'use strict';

/**
 * JSON-file store — zero-setup persistence for small/medium deployments.
 * Atomic writes (tmp file + rename) so a crash can never corrupt the DB.
 * Shape mirrors the Postgres schema, so switching drivers is seamless.
 */
const fs = require('node:fs');
const path = require('node:path');

const EMPTY = () => ({
  users: {}, // phone -> user
  answers: [], // { id, phone, subject, question_id, year, user_answer, correct, points, answered_on, created_at }
  daily: {}, // `${subject}:${date}` -> { question_id, date, subject }
  payments: {}, // reference -> { phone, reference, amount, status, created_at }
  meta: { version: 1, created_at: new Date().toISOString() },
});

class JsonStore {
  constructor(dbDir) {
    this.dbDir = dbDir;
    this.file = path.join(dbDir, 'aceutme.json');
    this.data = null;
    this._writing = Promise.resolve();
  }

  async init() {
    fs.mkdirSync(this.dbDir, { recursive: true });
    if (fs.existsSync(this.file)) {
      try {
        this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (!this.data.users) throw new Error('bad shape');
      } catch (err) {
        const backup = `${this.file}.corrupt-${Date.now()}`;
        fs.renameSync(this.file, backup);
        console.error(`[store] corrupt db backed up to ${backup}; starting fresh`);
        this.data = EMPTY();
      }
    } else {
      this.data = EMPTY();
      this.persist();
    }
    return this;
  }

  persist() {
    const snapshot = JSON.stringify(this.data, null, 2);
    this._writing = this._writing.then(
      () =>
        new Promise((resolve, reject) => {
          const tmp = `${this.file}.${process.pid}.tmp`;
          fs.writeFile(tmp, snapshot, (err) => {
            if (err) return reject(err);
            fs.rename(tmp, this.file, (err2) => (err2 ? reject(err2) : resolve()));
          });
        })
    );
    return this._writing;
  }

  async flush() {
    await this._writing;
  }

  /* ----------------------------- users ----------------------------- */

  getUser(phone) {
    return this.data.users[phone] || null;
  }

  async saveUser(user) {
    user.updated_at = new Date().toISOString();
    this.data.users[user.phone] = user;
    await this.persist();
    return user;
  }

  findUserByName(name) {
    if (!name) return null;
    const wanted = String(name).trim().toLowerCase();
    return (
      Object.values(this.data.users).find(
        (u) => (u.name || '').trim().toLowerCase() === wanted
      ) || null
    );
  }

  allUsers() {
    return Object.values(this.data.users);
  }

  /* ---------------------------- answers ---------------------------- */

  async addAnswer(record) {
    record.id = this.data.answers.length + 1;
    record.created_at = new Date().toISOString();
    this.data.answers.push(record);
    await this.persist();
    return record;
  }

  countAnswersToday(phone, date) {
    return this.data.answers.filter(
      (a) => a.phone === phone && a.answered_on === date
    ).length;
  }

  recentQuestionIds(phone, limit = 80) {
    const mine = this.data.answers.filter((a) => a.phone === phone);
    return mine.slice(-limit).map((a) => a.question_id);
  }

  userAnswers(phone) {
    return this.data.answers.filter((a) => a.phone === phone);
  }

  statsFor(phone) {
    const mine = this.userAnswers(phone);
    const correct = mine.filter((a) => a.correct).length;
    const bySubject = {};
    for (const a of mine) {
      bySubject[a.subject] = bySubject[a.subject] || { answered: 0, correct: 0 };
      bySubject[a.subject].answered++;
      if (a.correct) bySubject[a.subject].correct++;
    }
    return {
      answered: mine.length,
      correct,
      wrong: mine.length - correct,
      accuracy: mine.length ? Math.round((correct / mine.length) * 100) : 0,
      bySubject,
    };
  }

  /* -------------------------- daily picks -------------------------- */

  getDaily(subject, date) {
    return this.data.daily[`${subject}:${date}`] || null;
  }

  async setDaily(subject, date, questionId) {
    const key = `${subject}:${date}`;
    if (!this.data.daily[key]) {
      this.data.daily[key] = { question_id: questionId, date, subject };
      await this.persist();
    }
    return this.data.daily[key];
  }

  /* --------------------------- payments ---------------------------- */

  getPayment(reference) {
    return this.data.payments[reference] || null;
  }

  async savePayment(payment) {
    this.data.payments[payment.reference] = payment;
    await this.persist();
    return payment;
  }

  /* -------------------------- leaderboard -------------------------- */

  leaderboard(limit = 10) {
    return this.allUsers()
      .filter((u) => Number(u.score || 0) > 0)
      .sort(
        (a, b) =>
          Number(b.score) - Number(a.score) ||
          Number(b.streak) - Number(a.streak) ||
          String(a.created_at).localeCompare(String(b.created_at))
      )
      .slice(0, limit);
  }

  rankOf(phone) {
    const sorted = this.allUsers()
      .filter((u) => Number(u.score || 0) > 0)
      .sort((a, b) => Number(b.score) - Number(a.score));
    const idx = sorted.findIndex((u) => u.phone === phone);
    return {
      rank: idx === -1 ? null : idx + 1,
      totalPlayers: sorted.length,
    };
  }
}

module.exports = JsonStore;
