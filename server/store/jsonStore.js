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
  agents: {}, // phone -> agent row
  agentSales: {}, // reference -> { reference, agent_phone, code, kind, detail, phone, created_at }
  agentLedger: [], // { id, phone, kind, amount_kobo, ref, note, created_at }
  vouchers: {}, // code -> voucher row
  payouts: [], // { id, phone, amount_kobo, ..., status, created_at, decided_at }
  settings: {}, // key -> parsed JSON value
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
        // Files written before the agent programme existed simply gain the
        // new collections empty — no migration, no version bump needed.
        this.data.agents = this.data.agents || {};
        this.data.agentSales = this.data.agentSales || {};
        this.data.agentLedger = this.data.agentLedger || [];
        this.data.vouchers = this.data.vouchers || {};
        this.data.payouts = this.data.payouts || [];
        this.data.settings = this.data.settings || {};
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
    return (await this.listPendingPayments(phone, 1))[0] || null;
  }

  async listPendingPayments(phone, limit = 5) {
    const list = Object.values(this.data.payments || {}).filter(
      (p) => p.phone === phone && p.status !== 'success'
    );
    list.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return list.slice(0, Math.min(Number(limit) || 5, 20));
  }

  async listUnsettledPayments(limit = 30) {
    const list = Object.values(this.data.payments || {}).filter((p) => p.status !== 'success');
    list.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return list.slice(0, Math.min(Number(limit) || 30, 100));
  }

  async savePayment(payment) {
    const prev = this.data.payments[payment.reference] || {};
    const SETTLED = new Set(['paid', 'success', 'successful', 'completed']);
    const wasSettled = SETTLED.has(String(prev.status || '').toLowerCase());
    const incoming = String(payment.status || '').toLowerCase();
    this.data.payments[payment.reference] = {
      ...prev,
      ...payment,
      /* A settled row must never be knocked back to 'pending' by a stale
       * re-save from checkout — that is how the dashboard lost real money
       * and a paid student was told to pay again. */
      status:
        wasSettled && !SETTLED.has(incoming)
          ? prev.status
          : payment.status || prev.status || 'pending',
      paid_at: prev.paid_at || payment.paid_at || null,
    };
    await this.persist();
    return this.data.payments[payment.reference];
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

  /* ---------------------- agent / reseller programme ----------------------
   * Same method surface in every store: json, sqlite, pg. Money columns are
   * integers in KOBO everywhere — never floats.
   */

  async getAgent(phone) {
    return this.data.agents[String(phone || '')] || null;
  }

  async saveAgent(agent) {
    const phone = String(agent.phone || '');
    const prev = this.data.agents[phone] || {};
    const row = {
      code: prev.code || agent.code,
      status: 'pending',
      bank_name: null,
      bank_account: null,
      bank_account_name: null,
      created_at: new Date().toISOString(),
      approved_at: null,
      ...prev,
      ...agent,
      phone,
    };
    this.data.agents[phone] = row;
    await this.persist();
    return row;
  }

  async listAgents() {
    return Object.values(this.data.agents).sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );
  }

  async saveAgentSale(sale) {
    const reference = String(sale.reference || '');
    if (!reference) throw new Error('agent sale needs a reference');
    this.data.agentSales[reference] = {
      kind: 'premium',
      detail: null,
      phone: null,
      created_at: new Date().toISOString(),
      ...this.data.agentSales[reference],
      ...sale,
      reference,
    };
    await this.persist();
    return this.data.agentSales[reference];
  }

  async getAgentSale(reference) {
    return this.data.agentSales[String(reference || '')] || null;
  }

  async listAgentSales(agentPhone) {
    const phone = String(agentPhone || '');
    return Object.values(this.data.agentSales || {}).filter((s) => s.agent_phone === phone);
  }

  async listUsersByAgentRef(code) {
    const wanted = String(code || '').trim().toUpperCase();
    if (!wanted) return [];
    return Object.values(this.data.users || {}).filter(
      (u) => String(u.agent_ref || '').trim().toUpperCase() === wanted
    );
  }

  /* ------------------------- customer care tickets ---------------------- */

  async saveSupportTicket(t) {
    this.data.supportTickets = this.data.supportTickets || [];
    const row = { ...t };
    const i = this.data.supportTickets.findIndex((x) => x.id === row.id);
    if (i >= 0) this.data.supportTickets[i] = row;
    else this.data.supportTickets.push(row);
    await this.persist();
    return row;
  }

  async getSupportTicket(id) {
    return (this.data.supportTickets || []).find((x) => x.id === String(id || '')) || null;
  }

  async listSupportTickets(limit = 200, status = null) {
    let rows = this.data.supportTickets || [];
    if (status) rows = rows.filter((x) => x.status === status);
    return [...rows]
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, Math.min(Math.max(Number(limit) || 200, 1), 500));
  }

  async addAgentLedger(row) {
    const id = this.data.agentLedger.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
    const entry = {
      id,
      phone: String(row.phone || ''),
      kind: String(row.kind || 'adjustment'),
      amount_kobo: Math.round(Number(row.amount_kobo) || 0),
      ref: row.ref || null,
      note: row.note || null,
      created_at: new Date().toISOString(),
    };
    this.data.agentLedger.push(entry);
    await this.persist();
    return entry;
  }

  async listAgentLedger(phone, limit = 50) {
    return this.data.agentLedger
      .filter((r) => r.phone === String(phone || ''))
      .sort((a, b) => b.id - a.id)
      .slice(0, limit);
  }

  async sumAgentLedger(phone) {
    return this.data.agentLedger
      .filter((r) => r.phone === String(phone || ''))
      .reduce((s, r) => s + (Number(r.amount_kobo) || 0), 0);
  }

  async hasLedgerRef(phone, ref) {
    return this.data.agentLedger.some(
      (r) => r.phone === String(phone || '') && r.ref && r.ref === String(ref || '')
    );
  }

  async saveVoucher(v) {
    const code = String(v.code || '').toUpperCase();
    if (!code) throw new Error('voucher needs a code');
    this.data.vouchers[code] = {
      agent_phone: null,
      price_kobo: 0,
      order_ref: null,
      created_at: new Date().toISOString(),
      redeemed_by: null,
      redeemed_at: null,
      ...this.data.vouchers[code],
      ...v,
      code,
    };
    await this.persist();
    return this.data.vouchers[code];
  }

  async getVoucher(code) {
    return this.data.vouchers[String(code || '').toUpperCase()] || null;
  }

  async listVouchers(agentPhone, limit = 200) {
    return Object.values(this.data.vouchers)
      .filter((v) => v.agent_phone === String(agentPhone || ''))
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
      .slice(0, limit);
  }

  async listVouchersByOrder(orderRef) {
    return Object.values(this.data.vouchers).filter((v) => v.order_ref === String(orderRef || ''));
  }

  async savePayout(p) {
    let id = p.id;
    if (!id) {
      id = this.data.payouts.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
    }
    const prev = this.data.payouts.find((r) => Number(r.id) === Number(id)) || {};
    const row = {
      status: 'pending',
      note: null,
      created_at: new Date().toISOString(),
      decided_at: null,
      ...prev,
      ...p,
      id,
      amount_kobo: Math.round(Number(p.amount_kobo ?? prev.amount_kobo) || 0),
    };
    const idx = this.data.payouts.findIndex((r) => Number(r.id) === Number(id));
    if (idx >= 0) this.data.payouts[idx] = row;
    else this.data.payouts.push(row);
    await this.persist();
    return row;
  }

  async getPayout(id) {
    return this.data.payouts.find((r) => Number(r.id) === Number(id)) || null;
  }

  async listPayouts(phone, limit = 100) {
    return this.data.payouts
      .filter((r) => (phone ? r.phone === String(phone) : true))
      .sort((a, b) => b.id - a.id)
      .slice(0, limit);
  }

  async getSetting(key) {
    const v = this.data.settings[String(key || '')];
    return v === undefined ? null : v;
  }

  async setSetting(key, value) {
    this.data.settings[String(key || '')] = value;
    await this.persist();
    return value;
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
