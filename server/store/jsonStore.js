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
  pinOrders: {}, // reference -> { phone, product_id, amount, status, pins, ... }
  credentials: {}, // phone -> { phone, email, username, password, created_at, updated_at }
  sessions: {}, // token -> { token, phone, expires_at, created_at }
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
        this.data.credentials = this.data.credentials || {};
        this.data.sessions = this.data.sessions || {};
        this.data.pinOrders = this.data.pinOrders || {};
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

  /* -------------------------- credentials -------------------------- */
  /* The JSON store is the last-resort fallback. It still has to support
     sign-in, or a store problem would lock every student out of the app. */

  /* -------------------------- password reset ------------------------ */

  /* In-memory only, like the rest of this store: a reset link stops working
     when the process restarts. That is worse than Postgres but better than
     nothing, and this store is the last-resort path anyway. */
  _resetTokens() {
    if (!this.data.resetTokens) this.data.resetTokens = {};
    return this.data.resetTokens;
  }

  /* --------------------------- mock exams -------------------------- */
  /* (finished papers — the SQL stores have had these all along; the JSON
   * fallback was missing them, so a signed-in submit 500'd locally.) */

  _mockExams() {
    if (!this.data.mockExams) this.data.mockExams = [];
    return this.data.mockExams;
  }

  async createMockExam({ phone, subject, total }) {
    const list = this._mockExams();
    const row = {
      id: list.length ? Math.max(...list.map((r) => Number(r.id) || 0)) + 1 : 1,
      phone,
      subject,
      total,
      correct: 0,
      score: 0,
      duration_s: null,
      started_at: new Date().toISOString(),
      finished_at: null,
      review_json: null,
    };
    list.push(row);
    await this.persist();
    return { id: row.id };
  }

  async getMockExam(id) {
    return this._mockExams().find((r) => Number(r.id) === Number(id)) || null;
  }

  async finishMockExam(id, { correct, score, durationS, review }) {
    const row = await this.getMockExam(id);
    if (!row) return null;
    row.correct = correct;
    row.score = score;
    row.duration_s = durationS || null;
    row.finished_at = new Date().toISOString();
    row.review_json = review ? JSON.stringify(review) : null;
    await this.persist();
    return row;
  }

  async mockExamsFor(phone, limit = 10) {
    return this._mockExams()
      .filter((r) => r.phone === phone)
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, limit);
  }

  /* In-flight mock exams. Same contract as the SQL stores: a paper must
   * outlive the request that created it, because the submit may be served
   * by a different process/instance. */
  _liveExams() {
    if (!this.data.liveExams) this.data.liveExams = {};
    return this.data.liveExams;
  }

  async saveLiveExam(exam) {
    this._liveExams()[exam.id] = {
      id: exam.id,
      phone: exam.phone || null,
      subjects: exam.subjects || [],
      questions: exam.questions || [],
      duration_sec: exam.durationSec,
      deadline_ms: exam.deadline,
      created_at_ms: exam.createdAt,
    };
    await this.persist();
  }

  async getLiveExam(id) {
    const row = this._liveExams()[id];
    if (!row) return null;
    return {
      id: row.id,
      phone: row.phone,
      subjects: row.subjects,
      questions: row.questions,
      duration_sec: row.duration_sec,
      deadline_ms: row.deadline_ms,
      created_at_ms: row.created_at_ms,
    };
  }

  async deleteLiveExam(id) {
    const bank = this._liveExams();
    if (bank[id]) {
      delete bank[id];
      await this.persist();
    }
  }

  async purgeLiveExams(olderThanMs) {
    const bank = this._liveExams();
    let changed = false;
    for (const [id, row] of Object.entries(bank)) {
      if (Number(row.created_at_ms) < olderThanMs) {
        delete bank[id];
        changed = true;
      }
    }
    if (changed) await this.persist();
  }

  async saveResetToken({ tokenHash, phone, expiresAt }) {
    this._resetTokens()[tokenHash] = { phone, expiresAt, usedAt: null, createdAt: new Date().toISOString() };
    await this.persist();
  }

  async takeResetToken(tokenHash) {
    const row = this._resetTokens()[tokenHash];
    if (!row || row.usedAt) return null;
    if (new Date(row.expiresAt).getTime() <= Date.now()) return null;
    row.usedAt = new Date().toISOString();
    await this.persist();
    return { phone: row.phone, expires_at: row.expiresAt };
  }

  async purgeResetTokens(phone) {
    const bank = this._resetTokens();
    for (const [k, v] of Object.entries(bank)) {
      if (v.phone === phone && (v.usedAt || new Date(v.expiresAt).getTime() <= Date.now())) {
        delete bank[k];
      }
    }
    await this.persist();
  }

  async countRecentResetTokens(phone, minutes = 60) {
    const since = Date.now() - minutes * 60_000;
    return Object.values(this._resetTokens()).filter(
      (t) => t.phone === phone && new Date(t.createdAt || 0).getTime() > since
    ).length;
  }

  async deleteSessionsForPhone(phone) {
    const bank = this.data.sessions || {};
    for (const [k, v] of Object.entries(bank)) {
      if ((v && v.phone) === phone) delete bank[k];
    }
    await this.persist();
  }

  async getCredential(phone) {
    return (this.data.credentials || {})[phone] || null;
  }

  /** Fill in a missing email at purchase time. Never replaces one. */
  async setCredentialEmail(phone, email) {
    const clean = String(email || '').trim().toLowerCase();
    const cred = (this.data.credentials || {})[phone];
    if (!cred || !clean || cred.email) return null;
    cred.email = clean;
    cred.updated_at = new Date().toISOString();
    await this.persist();
    return cred;
  }

  async getCredentialByLogin(login) {
    const v = String(login || '').trim().toLowerCase();
    if (!v) return null;
    for (const c of Object.values(this.data.credentials || {})) {
      if (
        String(c.phone) === String(login).trim() ||
        (c.email && String(c.email).toLowerCase() === v) ||
        (c.username && String(c.username).toLowerCase() === v)
      ) {
        return c;
      }
    }
    return null;
  }

  async saveCredential({ phone, email, password, username }) {
    this.data.credentials = this.data.credentials || {};
    const prev = this.data.credentials[phone] || {};
    this.data.credentials[phone] = {
      ...prev,
      phone,
      email: email || prev.email || null,
      username: username || prev.username || null,
      password,
      created_at: prev.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await this.persist();
    return this.data.credentials[phone];
  }

  async emailTaken(email) {
    if (!email) return false;
    const v = String(email).toLowerCase();
    return Object.values(this.data.credentials || {}).some(
      (c) => c.email && String(c.email).toLowerCase() === v
    );
  }

  async usernameTaken(username) {
    if (!username) return false;
    const v = String(username).toLowerCase();
    return Object.values(this.data.credentials || {}).some(
      (c) => c.username && String(c.username).toLowerCase() === v
    );
  }

  /* ----------------------------- sessions -------------------------- */

  async createSession(token, phone, expiresAt) {
    this.data.sessions = this.data.sessions || {};
    this.data.sessions[token] = {
      token,
      phone,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    };
    await this.persist();
    return this.data.sessions[token];
  }

  async getSession(token) {
    const s = (this.data.sessions || {})[token];
    if (!s) return null;
    if (s.expires_at && new Date(s.expires_at).getTime() < Date.now()) return null;
    return s;
  }

  async deleteSession(token) {
    if (this.data.sessions && this.data.sessions[token]) {
      delete this.data.sessions[token];
      await this.persist();
    }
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

  /** Record that a question was consumed, without grading it. */
  async addUsage(record) {
    if (!this.data.usage) this.data.usage = [];
    const row = {
      id: this.data.usage.length + 1,
      phone: record.phone,
      kind: record.kind || 'practice',
      question_id: record.question_id || null,
      used_on: record.used_on,
      created_at: new Date().toISOString(),
    };
    this.data.usage.push(row);
    await this.persist();
    return row;
  }

  countUsageToday(phone, date) {
    const graded = this.data.answers.filter(
      (a) => a.phone === phone && a.answered_on === date
    ).length;
    const served = (this.data.usage || []).filter(
      (u) => u.phone === phone && u.used_on === date
    ).length;
    return graded + served;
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

  /* ------------------------------ admin ----------------------------- */

  /** Same shape as pgStore.adminSnapshot, for the file-backed fallback. */
  async adminSnapshot() {
    const users = this.allUsers();
    const payments = Object.values(this.data.payments || {}).sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );
    const byPhone = {};
    for (const a of this.data.answers || []) {
      const e = (byPhone[a.phone] = byPhone[a.phone] || { phone: a.phone, n: 0, correct: 0, last_at: null });
      e.n += 1;
      if (a.correct) e.correct += 1;
      if (!e.last_at || String(a.created_at) > String(e.last_at)) e.last_at = a.created_at;
    }
    const sessionsByPhone = {};
    for (const s of Object.values(this.data.sessions || {})) {
      const prev = sessionsByPhone[s.phone];
      if (!prev || String(s.created_at) > String(prev.last_at)) {
        sessionsByPhone[s.phone] = { phone: s.phone, last_at: s.created_at };
      }
    }
    return {
      users,
      payments,
      answerStats: Object.values(byPhone),
      sessionStats: Object.values(sessionsByPhone),
      mockCount: (this.data.mockExams || []).length,
      pinOrders: Object.values(this.data.pinOrders || {})
        .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
        .slice(0, 200),
      credentials: Object.values(this.data.credentials || {}).map((c) => ({ phone: c.phone, email: c.email })),
    };
  }

  /* --------------------------- payments ---------------------------- */

  getPayment(reference) {
    return this.data.payments[reference] || null;
  }

  async getLatestPendingPayment(phone) {
    const list = (this.data.payments || []).filter(
      (p) => p.phone === phone && p.status !== 'success'
    );
    list.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return list[0] || null;
  }

  async savePayment(payment) {
    this.data.payments[payment.reference] = payment;
    await this.persist();
    return payment;
  }

  /* --------------------------- pin orders -------------------------- */

  getPinOrder(reference) {
    return this.data.pinOrders[reference] || null;
  }

  async savePinOrder(order) {
    const prev = this.data.pinOrders[order.reference] || {};
    this.data.pinOrders[order.reference] = {
      ...prev,
      ...order,
      pins: order.pins || prev.pins || null,
      vendor_ref: order.vendor_ref || prev.vendor_ref || null,
      updated_at: new Date().toISOString(),
    };
    await this.persist();
    return this.data.pinOrders[order.reference];
  }

  async claimPinOrder(reference) {
    const o = this.data.pinOrders[reference];
    if (!o) return null;
    if (o.status === 'processing' || o.status === 'delivered') return null;
    o.status = 'processing';
    o.updated_at = new Date().toISOString();
    await this.persist();
    return o;
  }

  listPinOrders(phone, limit = 20) {
    return Object.values(this.data.pinOrders)
      .filter((o) => o.phone === phone)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      .slice(0, limit);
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
