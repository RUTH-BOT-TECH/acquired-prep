'use strict';

/**
 * SQLite store — the default production store (better-sqlite3).
 * Synchronous, fast, single-file, zero-configuration: ideal for a Nigerian
 * VPS/Render/Railway deployment handling a few thousand students.
 *
 * If the native binding cannot be loaded (some serverless platforms), the
 * store factory falls back to the JSON store automatically.
 */
const fs = require('node:fs');
const path = require('node:path');

let Database = null;
try {
  Database = require('better-sqlite3');
} catch {
  Database = null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  phone            TEXT PRIMARY KEY,
  name             TEXT,
  score            INTEGER NOT NULL DEFAULT 0,
  streak           INTEGER NOT NULL DEFAULT 0,
  longest_streak   INTEGER NOT NULL DEFAULT 0,
  last_answer_date TEXT,
  subjects         TEXT NOT NULL DEFAULT '[]',
  session          TEXT NOT NULL DEFAULT '{}',
  avatar           TEXT,
  premium_until    TEXT,
  is_banned        INTEGER NOT NULL DEFAULT 0,
  is_seed          INTEGER NOT NULL DEFAULT 0,
  agent_ref        TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS answers (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  phone        TEXT NOT NULL,
  subject      TEXT NOT NULL,
  question_id  TEXT NOT NULL,
  year         TEXT,
  user_answer  TEXT,
  correct      INTEGER NOT NULL,
  points       INTEGER NOT NULL DEFAULT 0,
  answered_on  TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_answers_phone ON answers (phone);
CREATE INDEX IF NOT EXISTS idx_answers_day ON answers (phone, answered_on);

CREATE TABLE IF NOT EXISTS usage_events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  phone        TEXT NOT NULL,
  kind         TEXT NOT NULL,
  question_id  TEXT,
  used_on      TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS usage_events_day_idx ON usage_events (phone, used_on);

CREATE TABLE IF NOT EXISTS daily_questions (
  subject     TEXT NOT NULL,
  day         TEXT NOT NULL,
  question_id TEXT NOT NULL,
  PRIMARY KEY (subject, day)
);

CREATE TABLE IF NOT EXISTS credentials (
  phone        TEXT PRIMARY KEY,
  email        TEXT,
  username     TEXT,
  password     TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_credentials_email
  ON credentials (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  phone      TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_phone ON sessions (phone);

CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash TEXT PRIMARY KEY,
  phone      TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_phone ON reset_tokens (phone);

CREATE TABLE IF NOT EXISTS mock_exams (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  phone       TEXT NOT NULL,
  subject     TEXT NOT NULL,
  total       INTEGER NOT NULL,
  correct     INTEGER NOT NULL DEFAULT 0,
  score       INTEGER NOT NULL DEFAULT 0,
  duration_s  INTEGER,
  started_at  TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT,
  review_json TEXT
);

CREATE TABLE IF NOT EXISTS live_exams (
  id            TEXT PRIMARY KEY,
  phone         TEXT,
  subjects      TEXT NOT NULL DEFAULT '[]',
  questions     TEXT NOT NULL DEFAULT '[]',
  duration_sec  INTEGER NOT NULL,
  deadline_ms   INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  reference   TEXT PRIMARY KEY,
  phone       TEXT NOT NULL,
  amount      INTEGER NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',
  channel     TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_phone ON payments (phone);

CREATE TABLE IF NOT EXISTS pin_orders (
  reference    TEXT PRIMARY KEY,
  phone        TEXT NOT NULL,
  product_id   TEXT NOT NULL,
  label        TEXT,
  amount       INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',
  profile_code TEXT,
  email        TEXT,
  pins         TEXT,
  vendor_ref   TEXT,
  error        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pin_orders_phone ON pin_orders (phone);

/* ---------------------- agent / reseller programme ---------------------- */

CREATE TABLE IF NOT EXISTS agents (
  phone            TEXT PRIMARY KEY,
  code             TEXT NOT NULL UNIQUE,
  status           TEXT NOT NULL DEFAULT 'pending', -- pending|approved|rejected|suspended
  bank_name        TEXT,
  bank_account     TEXT,
  bank_account_name TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  approved_at      TEXT
);

/* Every payment reference an agent is attached to — commission attribution
 * and voucher purchase orders both live here, told apart by kind. */
CREATE TABLE IF NOT EXISTS agent_sales (
  reference   TEXT PRIMARY KEY,
  agent_phone TEXT NOT NULL,
  code        TEXT,
  kind        TEXT NOT NULL DEFAULT 'premium', -- premium|vouchers
  detail      TEXT,                            -- e.g. '{"count":3}' for voucher orders
  phone       TEXT,                            -- the buyer, so self-referral can be refused
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_agent_sales_phone ON agent_sales (agent_phone);

/* The wallet: balance = SUM(amount_kobo). Every naira movement gets a row,
 * including reversals, so an agent can always see why their balance is what
 * it is. Refunds post a negative row; nothing is ever deleted. */
CREATE TABLE IF NOT EXISTS agent_ledger (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  phone       TEXT NOT NULL,
  kind        TEXT NOT NULL,                -- commission|voucher_margin|payout|payout_refund|adjustment
  amount_kobo INTEGER NOT NULL,             -- signed, kobo
  ref         TEXT,                         -- payment reference / payout id, for idempotency
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_agent_ledger_phone ON agent_ledger (phone, id);

CREATE TABLE IF NOT EXISTS vouchers (
  code        TEXT PRIMARY KEY,
  agent_phone TEXT NOT NULL,
  price_kobo  INTEGER NOT NULL DEFAULT 0,
  order_ref   TEXT,                         -- which agent purchase minted it
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  redeemed_by TEXT,
  redeemed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_vouchers_agent ON vouchers (agent_phone);

CREATE TABLE IF NOT EXISTS payouts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  phone         TEXT NOT NULL,
  amount_kobo   INTEGER NOT NULL,
  bank_name     TEXT,
  bank_account  TEXT,
  bank_account_name TEXT,
  status        TEXT NOT NULL DEFAULT 'pending', -- pending|paid|rejected
  note          TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_payouts_phone ON payouts (phone);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
`;

class SqliteStore {
  static isAvailable() {
    return Boolean(Database);
  }

  constructor(dbDir) {
    if (!Database) throw new Error('better-sqlite3 is not installed (run: npm install better-sqlite3)');
    fs.mkdirSync(dbDir, { recursive: true });
    this.file = path.join(dbDir, 'acquired.sqlite');

    // One-time migration: the app shipped earlier as 'aceutme.sqlite'.
    // Adopt the legacy file when the new one holds NO data yet — a bare
    // file may already exist because the server created it on first boot.
    const legacy = path.join(dbDir, 'aceutme.sqlite');
    const legacyHasData = () => {
      if (!fs.existsSync(legacy)) return false;
      try {
        const old = new Database(legacy, { readonly: true });
        const row = old.prepare('select count(*) as c from users').get();
        old.close();
        return row && row.c > 0;
      } catch {
        return false;
      }
    };
    const newHasData = () => {
      if (!fs.existsSync(this.file)) return false;
      try {
        const cur = new Database(this.file, { readonly: true });
        const row = cur.prepare('select count(*) as c from users').get();
        cur.close();
        return row && row.c > 0;
      } catch {
        return false;
      }
    };
    if (!newHasData() && legacyHasData()) {
      try {
        const old = new Database(legacy);
        old.pragma('wal_checkpoint(TRUNCATE)'); // fold the WAL back in first
        old.close();
      } catch {
        /* checkpoint is best-effort */
      }
      for (const suffix of ['-wal', '-shm']) {
        const stale = this.file + suffix;
        if (fs.existsSync(stale)) fs.rmSync(stale);
      }
      fs.copyFileSync(legacy, this.file);
      console.log('[store] migrated legacy aceutme.sqlite → acquired.sqlite');
    }

    this.db = new Database(this.file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(SCHEMA);
    // lightweight migrations (safe to run every boot)
    const mockCols = this.db.prepare('PRAGMA table_info(mock_exams)').all().map((c) => c.name);
    if (!mockCols.includes('review_json')) {
      this.db.exec('ALTER TABLE mock_exams ADD COLUMN review_json TEXT');
    }
    const cols = this.db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    if (!cols.includes('session')) {
      this.db.exec("ALTER TABLE users ADD COLUMN session TEXT NOT NULL DEFAULT '{}'");
    }
  }

  async init() {
    // additive migrations for databases created before a column existed.
    // Each one is guarded so this stays safe to run on every boot.
    try {
      const cols = this.db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
      if (!cols.includes('is_seed')) {
        this.db.exec('ALTER TABLE users ADD COLUMN is_seed INTEGER NOT NULL DEFAULT 0');
        console.log('[sqlite] added users.is_seed');
      }
    } catch { /* table not created yet — the schema above covers it */ }

    // passport photograph (added with the JAMB-style candidate slip)
    try {
      if (!cols.includes('avatar')) {
        this.db.exec('ALTER TABLE users ADD COLUMN avatar TEXT');
        console.log('[sqlite] added users.avatar');
      }
    } catch { /* schema above covers a fresh database */ }

    // referral attribution (added with the agent reseller programme): the
    // agent code the student signed up with, if any. Commission follows it.
    try {
      const ucols = this.db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
      if (!ucols.includes('agent_ref')) {
        this.db.exec('ALTER TABLE users ADD COLUMN agent_ref TEXT');
        console.log('[sqlite] added users.agent_ref');
      }
    } catch { /* schema above covers a fresh database */ }

    // username support (added with the Myschool-style signup form)
    try {
      const ccols = this.db.prepare('PRAGMA table_info(credentials)').all().map((c) => c.name);
      if (!ccols.includes('username')) {
        this.db.exec('ALTER TABLE credentials ADD COLUMN username TEXT');
        console.log('[sqlite] added credentials.username');
      }
      this.db.exec(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_credentials_username ON credentials (lower(username)) WHERE username IS NOT NULL'
      );
    } catch { /* credentials table not created yet */ }

    return this;
  }

  async flush() {
    try { this.db.pragma('wal_checkpoint(TRUNCATE)'); } catch { /* ignore */ }
  }

  /* ----------------------------- users ----------------------------- */

  _mapUser(row) {
    if (!row) return null;
    return {
      ...row,
      score: Number(row.score),
      streak: Number(row.streak),
      longest_streak: Number(row.longest_streak),
      is_banned: Boolean(row.is_banned),
      is_seed: Boolean(row.is_seed),
      subjects: this._parse(row.subjects),
      session: this._parseObject(row.session),
    };
  }

  _parse(v) {
    try { return JSON.parse(v || '[]'); } catch { return []; }
  }

  _parseObject(v) {
    try { const o = JSON.parse(v || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
  }

  async getUser(phone) {
    return this._mapUser(this.db.prepare('SELECT * FROM users WHERE phone = ?').get(phone));
  }

  async saveUser(user) {
    this.db
      .prepare(
        `INSERT INTO users (phone, name, score, streak, longest_streak, last_answer_date, subjects, session, avatar, agent_ref, premium_until, is_banned, is_seed, created_at, updated_at)
         VALUES (@phone, @name, @score, @streak, @longest_streak, @last_answer_date, @subjects, @session, @avatar, @agent_ref, @premium_until, @is_banned, @is_seed, @created_at, datetime('now'))
         ON CONFLICT (phone) DO UPDATE SET
           name = excluded.name,
           score = excluded.score,
           streak = excluded.streak,
           longest_streak = excluded.longest_streak,
           last_answer_date = excluded.last_answer_date,
           subjects = excluded.subjects,
           session = excluded.session,
           avatar = excluded.avatar,
           agent_ref = COALESCE(excluded.agent_ref, users.agent_ref),
           premium_until = excluded.premium_until,
           is_banned = excluded.is_banned,
           is_seed = excluded.is_seed,
           updated_at = datetime('now')`
      )
      .run({
        phone: user.phone,
        name: user.name ?? null,
        score: Number(user.score || 0),
        streak: Number(user.streak || 0),
        longest_streak: Number(user.longest_streak || 0),
        last_answer_date: user.last_answer_date || null,
        subjects: JSON.stringify(user.subjects || []),
        session: JSON.stringify(user.session || {}),
        avatar: user.avatar || null,
        agent_ref: user.agent_ref || null,
        premium_until: user.premium_until || null,
        is_banned: user.is_banned ? 1 : 0,
        is_seed: user.is_seed ? 1 : 0,
        created_at: user.created_at || new Date().toISOString(),
      });
    return this.getUser(user.phone);
  }

  async findUserByName(name) {
    if (!name) return null;
    return this._mapUser(
      this.db.prepare('SELECT * FROM users WHERE lower(trim(name)) = lower(trim(?)) LIMIT 1').get(name)
    );
  }

  async allUsers() {
    return this.db.prepare('SELECT * FROM users').all().map((r) => this._mapUser(r));
  }

  /* ---------------------------- answers ---------------------------- */

  async addAnswer(record) {
    const info = this.db
      .prepare(
        `INSERT INTO answers (phone, subject, question_id, year, user_answer, correct, points, answered_on)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.phone,
        record.subject,
        record.question_id,
        record.year || null,
        record.user_answer || null,
        record.correct ? 1 : 0,
        record.points || 0,
        record.answered_on
      );
    return { id: info.lastInsertRowid, ...record };
  }

  async countAnswersToday(phone, date) {
    return this.db
      .prepare('SELECT COUNT(*) AS n FROM answers WHERE phone = ? AND answered_on = ?')
      .get(phone, date).n;
  }

  async addUsage(record) {
    return this.db
      .prepare('INSERT INTO usage_events (phone, kind, question_id, used_on) VALUES (?,?,?,?)')
      .run(record.phone, record.kind || 'practice', record.question_id || null, record.used_on);
  }

  async countUsageToday(phone, date) {
    const graded = this.db
      .prepare('SELECT COUNT(*) AS n FROM answers WHERE phone = ? AND answered_on = ?')
      .get(phone, date).n;
    const served = this.db
      .prepare('SELECT COUNT(*) AS n FROM usage_events WHERE phone = ? AND used_on = ?')
      .get(phone, date).n;
    return graded + served;
  }

  async recentQuestionIds(phone, limit = 80) {
    return this.db
      .prepare('SELECT question_id FROM answers WHERE phone = ? ORDER BY id DESC LIMIT ?')
      .all(phone, limit)
      .map((r) => r.question_id);
  }

  async userAnswers(phone) {
    return this.db.prepare('SELECT * FROM answers WHERE phone = ? ORDER BY id ASC').all(phone);
  }

  async statsFor(phone) {
    const rows = this.db
      .prepare(
        `SELECT subject, COUNT(*) AS answered,
                SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) AS correct
         FROM answers WHERE phone = ? GROUP BY subject`
      )
      .all(phone);
    const bySubject = {};
    let answered = 0;
    let correct = 0;
    for (const r of rows) {
      bySubject[r.subject] = { answered: r.answered, correct: r.correct };
      answered += r.answered;
      correct += r.correct;
    }
    return {
      answered,
      correct,
      wrong: answered - correct,
      accuracy: answered ? Math.round((correct / answered) * 100) : 0,
      bySubject,
    };
  }

  /* -------------------------- daily picks -------------------------- */

  async getDaily(subject, date) {
    const row = this.db
      .prepare('SELECT * FROM daily_questions WHERE subject = ? AND day = ?')
      .get(subject, date);
    return row ? { question_id: row.question_id, date: row.day, subject } : null;
  }

  async setDaily(subject, date, questionId) {
    this.db
      .prepare('INSERT OR IGNORE INTO daily_questions (subject, day, question_id) VALUES (?, ?, ?)')
      .run(subject, date, questionId);
    return this.getDaily(subject, date);
  }

  /* --------------------------- payments ---------------------------- */

  async getPayment(reference) {
    return this.db.prepare('SELECT * FROM payments WHERE reference = ?').get(reference) || null;
  }

  async getLatestPendingPayment(phone) {
    const row = this.db
      .prepare(
        `SELECT * FROM payments WHERE phone = ? AND status <> 'success'
          ORDER BY created_at DESC LIMIT 1`
      )
      .get(phone);
    return row || null;
  }

  async listPendingPayments(phone, limit = 5) {
    return this.db
      .prepare(
        `SELECT * FROM payments WHERE phone = ? AND status <> 'success'
          ORDER BY created_at DESC LIMIT ?`
      )
      .all(phone, Math.min(Number(limit) || 5, 20));
  }

  async listUnsettledPayments(limit = 30) {
    return this.db
      .prepare(
        `SELECT * FROM payments WHERE status <> 'success'
          ORDER BY created_at DESC LIMIT ?`
      )
      .all(Math.min(Number(limit) || 30, 100));
  }

  async savePayment(payment) {
    this.db
      .prepare(
        `INSERT INTO payments (reference, phone, amount, status, channel, paid_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (reference) DO UPDATE SET
           status = CASE WHEN payments.status IN ('paid','success','successful','completed')
                    THEN payments.status ELSE excluded.status END,
           paid_at = COALESCE(payments.paid_at, excluded.paid_at)`
      )
      .run(
        payment.reference,
        payment.phone,
        payment.amount,
        payment.status || 'pending',
        payment.channel || null,
        payment.paid_at || null
      );
    return this.getPayment(payment.reference);
  }

  /* --------------------------- pin orders -------------------------- */

  async getPinOrder(reference) {
    const row = this.db.prepare('SELECT * FROM pin_orders WHERE reference = ?').get(reference);
    return row ? deserialisePinOrder(row) : null;
  }

  async savePinOrder(order) {
    this.db
      .prepare(
        `INSERT INTO pin_orders (reference, phone, product_id, label, amount, status, profile_code, email, pins, vendor_ref, error)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (reference) DO UPDATE SET
           status = excluded.status,
           pins = COALESCE(excluded.pins, pin_orders.pins),
           vendor_ref = COALESCE(excluded.vendor_ref, pin_orders.vendor_ref),
           error = excluded.error,
           updated_at = datetime('now')`
      )
      .run(
        order.reference,
        order.phone,
        order.product_id,
        order.label || null,
        order.amount,
        order.status || 'pending',
        order.profile_code || null,
        order.email || null,
        order.pins ? JSON.stringify(order.pins) : null,
        order.vendor_ref || null,
        order.error || null
      );
    return this.getPinOrder(order.reference);
  }

  /**
   * Atomically move an order into 'processing'. Returns the row only if THIS
   * caller won the race — one PIN, one charge, no matter how many webhooks and
   * pollers arrive at once.
   */
  async claimPinOrder(reference) {
    const row = this.db
      .prepare(
        `UPDATE pin_orders SET status = 'processing', updated_at = datetime('now')
         WHERE reference = ? AND status NOT IN ('processing','delivered')
         RETURNING *`
      )
      .get(reference);
    return row ? deserialisePinOrder(row) : null;
  }

  async listPinOrders(phone, limit = 20) {
    const rows = this.db
      .prepare('SELECT * FROM pin_orders WHERE phone = ? ORDER BY created_at DESC LIMIT ?')
      .all(phone, limit);
    return rows.map(deserialisePinOrder);
  }

  /* --------------------------- credentials ------------------------- */

  /* -------------------------- password reset ------------------------ */

  async saveResetToken({ tokenHash, phone, expiresAt }) {
    this.db
      .prepare(
        'INSERT OR IGNORE INTO reset_tokens (token_hash, phone, expires_at) VALUES (?, ?, ?)'
      )
      .run(tokenHash, phone, expiresAt);
  }

  async takeResetToken(tokenHash) {
    const row = this.db
      .prepare(
        `SELECT phone, expires_at FROM reset_tokens
          WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`
      )
      .get(tokenHash, new Date().toISOString());
    if (!row) return null;
    this.db.prepare('UPDATE reset_tokens SET used_at = ? WHERE token_hash = ?').run(
      new Date().toISOString(),
      tokenHash
    );
    return row;
  }

  async purgeResetTokens(phone) {
    this.db
      .prepare('DELETE FROM reset_tokens WHERE phone = ? AND (used_at IS NOT NULL OR expires_at < ?)')
      .run(phone, new Date().toISOString());
  }

  async countRecentResetTokens(phone, minutes = 60) {
    const since = new Date(Date.now() - minutes * 60_000).toISOString();
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM reset_tokens WHERE phone = ? AND created_at > ?')
      .get(phone, since);
    return row ? row.n : 0;
  }

  async deleteSessionsForPhone(phone) {
    this.db.prepare('DELETE FROM sessions WHERE phone = ?').run(phone);
  }

  async getCredential(phone) {
    return this.db.prepare('SELECT * FROM credentials WHERE phone = ?').get(phone) || null;
  }

  async getCredentialByLogin(login) {
    const v = String(login || '').trim();
    return this.db.prepare(
      `SELECT * FROM credentials
        WHERE phone = ? OR lower(email) = lower(?) OR lower(username) = lower(?)
        LIMIT 1`
    ).get(v, v, v) || null;
  }

  async saveCredential({ phone, email, password, username }) {
    this.db.prepare(
      `INSERT INTO credentials (phone, email, username, password) VALUES (?, ?, ?, ?)
       ON CONFLICT (phone) DO UPDATE SET
         email = COALESCE(excluded.email, credentials.email),
         username = COALESCE(excluded.username, credentials.username),
         password = excluded.password,
         updated_at = datetime('now')`
    ).run(phone, email || null, username || null, password);
    return this.getCredential(phone);
  }

  async usernameTaken(username) {
    if (!username) return false;
    const row = this.db
      .prepare('SELECT 1 AS x FROM credentials WHERE lower(username) = lower(?)')
      .get(username);
    return Boolean(row);
  }

  async emailTaken(email) {
    if (!email) return false;
    const row = this.db.prepare('SELECT 1 AS x FROM credentials WHERE lower(email) = lower(?)').get(email);
    return Boolean(row);
  }

  /** Permanently remove a student and everything attached to them. */
  async deleteUser(phone) {
    const tx = this.db.transaction((ph) => {
      this.db.prepare('DELETE FROM answers WHERE phone = ?').run(ph);
      this.db.prepare('DELETE FROM mock_exams WHERE phone = ?').run(ph);
      this.db.prepare('DELETE FROM sessions WHERE phone = ?').run(ph);
      this.db.prepare('DELETE FROM credentials WHERE phone = ?').run(ph);
      this.db.prepare('DELETE FROM users WHERE phone = ?').run(ph);
    });
    tx(phone);
    return true;
  }

  /* ------------------------------ admin ----------------------------- */

  /** Same shape as pgStore.adminSnapshot, so local dev matches production. */
  async adminSnapshot() {
    return {
      users: this.db.prepare('SELECT phone, name, score, streak, premium_until, is_banned, is_seed, created_at, last_answer_date FROM users').all(),
      payments: this.db.prepare('SELECT reference, phone, amount, status, channel, created_at, paid_at FROM payments ORDER BY created_at DESC').all(),
      answerStats: this.db
        .prepare(
          `SELECT phone, COUNT(*) AS n, MAX(created_at) AS last_at,
                  SUM(CASE WHEN correct THEN 1 ELSE 0 END) AS correct
             FROM answers GROUP BY phone`
        )
        .all(),
      sessionStats: this.db.prepare('SELECT phone, MAX(created_at) AS last_at FROM sessions GROUP BY phone').all(),
      mockCount: (this.db.prepare('SELECT COUNT(*) AS n FROM mock_exams').get() || {}).n || 0,
      pinOrders: this.db.prepare('SELECT reference, phone, product_id, amount, status, created_at FROM pin_orders ORDER BY created_at DESC LIMIT 200').all(),
      credentials: this.db.prepare('SELECT phone, email FROM credentials').all(),
    };
  }

  /* ---------------------------- sessions --------------------------- */

  async createSession(token, phone, expiresAt) {
    this.db.prepare('INSERT INTO sessions (token, phone, expires_at) VALUES (?, ?, ?)')
      .run(token, phone, expiresAt);
  }

  async getSession(token) {
    if (!token) return null;
    const row = this.db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now()) {
      this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
    return row;
  }

  async deleteSession(token) {
    this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  async purgeExpiredSessions() {
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
  }

  /* --------------------------- mock exams -------------------------- */

  async createMockExam({ phone, subject, total }) {
    const info = this.db.prepare(
      'INSERT INTO mock_exams (phone, subject, total, started_at) VALUES (?, ?, ?, ?)'
    ).run(phone, subject, total, new Date().toISOString());
    return { id: info.lastInsertRowid };
  }

  async getMockExam(id) {
    return this.db.prepare('SELECT * FROM mock_exams WHERE id = ?').get(id) || null;
  }

  async finishMockExam(id, { correct, score, durationS, review }) {
    this.db.prepare(
      `UPDATE mock_exams SET correct = ?, score = ?, duration_s = ?, finished_at = ?, review_json = ?
       WHERE id = ?`
    ).run(
      correct,
      score,
      durationS || null,
      new Date().toISOString(),
      review ? JSON.stringify(review) : null,
      id
    );
    return this.getMockExam(id);
  }

  async mockExamsFor(phone, limit = 10) {
    return this.db.prepare(
      'SELECT * FROM mock_exams WHERE phone = ? ORDER BY id DESC LIMIT ?'
    ).all(phone, limit);
  }

  /* --------------------------- live exams --------------------------- */

  async saveLiveExam(exam) {
    this.db.prepare(
      `INSERT OR IGNORE INTO live_exams (id, phone, subjects, questions, duration_sec, deadline_ms, created_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      exam.id,
      exam.phone || null,
      JSON.stringify(exam.subjects || []),
      JSON.stringify(exam.questions || []),
      exam.durationSec,
      exam.deadline,
      exam.createdAt
    );
  }

  async getLiveExam(id) {
    return this.db.prepare('SELECT * FROM live_exams WHERE id = ?').get(id) || null;
  }

  async deleteLiveExam(id) {
    this.db.prepare('DELETE FROM live_exams WHERE id = ?').run(id);
  }

  async purgeLiveExams(olderThanMs) {
    this.db.prepare('DELETE FROM live_exams WHERE created_at_ms < ?').run(olderThanMs);
  }

  /* ---------------------- agent / reseller programme ----------------------
   * Same method surface in every store: json, sqlite, pg. Money columns are
   * integers in KOBO everywhere — never floats.
   */

  async getAgent(phone) {
    return this.db.prepare('SELECT * FROM agents WHERE phone = ?').get(String(phone || '')) || null;
  }

  async saveAgent(agent) {
    const phone = String(agent.phone || '');
    const prev = (await this.getAgent(phone)) || {};
    const row = {
      code: agent.code || prev.code || `AG-${phone.slice(-4)}`,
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
    this.db
      .prepare(
        `INSERT INTO agents (phone, code, status, bank_name, bank_account, bank_account_name, created_at, approved_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (phone) DO UPDATE SET
           code = excluded.code, status = excluded.status,
           bank_name = excluded.bank_name, bank_account = excluded.bank_account,
           bank_account_name = excluded.bank_account_name, approved_at = excluded.approved_at`
      )
      .run(
        row.phone,
        row.code,
        row.status,
        row.bank_name,
        row.bank_account,
        row.bank_account_name,
        row.created_at,
        row.approved_at
      );
    return this.getAgent(phone);
  }

  async listAgents() {
    return this.db.prepare('SELECT * FROM agents ORDER BY created_at DESC').all();
  }

  async saveAgentSale(sale) {
    const reference = String(sale.reference || '');
    if (!reference) throw new Error('agent sale needs a reference');
    const prev = (await this.getAgentSale(reference)) || {};
    const row = {
      kind: 'premium',
      detail: null,
      phone: null,
      created_at: new Date().toISOString(),
      ...prev,
      ...sale,
      reference,
    };
    this.db
      .prepare(
        `INSERT INTO agent_sales (reference, agent_phone, code, kind, detail, phone, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (reference) DO UPDATE SET
           agent_phone = excluded.agent_phone, code = excluded.code,
           kind = excluded.kind, detail = excluded.detail, phone = excluded.phone`
      )
      .run(row.reference, row.agent_phone, row.code, row.kind, row.detail, row.phone, row.created_at);
    return this.getAgentSale(reference);
  }

  async getAgentSale(reference) {
    return (
      this.db.prepare('SELECT * FROM agent_sales WHERE reference = ?').get(String(reference || '')) ||
      null
    );
  }

  async listAgentSales(agentPhone) {
    return this.db
      .prepare('SELECT * FROM agent_sales WHERE agent_phone = ? ORDER BY reference')
      .all(String(agentPhone || ''));
  }

  async listUsersByAgentRef(code) {
    const wanted = String(code || '').trim().toUpperCase();
    if (!wanted) return [];
    return this.db
      .prepare('SELECT * FROM users WHERE upper(trim(agent_ref)) = ?')
      .all(wanted);
  }

  /* ------------------------- customer care tickets ---------------------- */

  ensureSupportTable() {
    if (this._supportReady) return;
    this.db.exec(`CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      phone TEXT,
      name TEXT,
      category TEXT,
      message TEXT,
      bot_reply TEXT,
      answered INTEGER DEFAULT 0,
      status TEXT DEFAULT 'open',
      created_at TEXT,
      resolved_at TEXT,
      note TEXT
    )`);
    this._supportReady = true;
  }

  async saveSupportTicket(t) {
    this.ensureSupportTable();
    this.db
      .prepare(
        `INSERT INTO support_tickets (id, phone, name, category, message, bot_reply, answered, status, created_at, resolved_at, note)
         VALUES (@id, @phone, @name, @category, @message, @bot_reply, @answered, @status, @created_at, @resolved_at, @note)
         ON CONFLICT (id) DO UPDATE SET
           phone = excluded.phone, name = excluded.name, category = excluded.category,
           message = excluded.message, bot_reply = excluded.bot_reply, answered = excluded.answered,
           status = excluded.status, created_at = excluded.created_at,
           resolved_at = excluded.resolved_at, note = excluded.note`
      )
      .run({
        id: String(t.id),
        phone: t.phone || null,
        name: t.name || null,
        category: t.category || 'other',
        message: t.message || '',
        bot_reply: t.bot_reply || null,
        answered: t.answered ? 1 : 0,
        status: t.status || 'open',
        created_at: t.created_at || new Date().toISOString(),
        resolved_at: t.resolved_at || null,
        note: t.note || null,
      });
    return this.getSupportTicket(t.id);
  }

  async getSupportTicket(id) {
    this.ensureSupportTable();
    return this.db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(String(id || '')) || null;
  }

  async listSupportTickets(limit = 200, status = null) {
    this.ensureSupportTable();
    const lim = Math.min(Math.max(Number(limit) || 200, 1), 500);
    if (status) {
      return this.db
        .prepare('SELECT * FROM support_tickets WHERE status = ? ORDER BY created_at DESC LIMIT ?')
        .all(String(status), lim);
    }
    return this.db.prepare('SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT ?').all(lim);
  }

  async addAgentLedger(row) {
    const info = this.db
      .prepare(
        `INSERT INTO agent_ledger (phone, kind, amount_kobo, ref, note)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        String(row.phone || ''),
        String(row.kind || 'adjustment'),
        Math.round(Number(row.amount_kobo) || 0),
        row.ref || null,
        row.note || null
      );
    return this.db.prepare('SELECT * FROM agent_ledger WHERE id = ?').get(info.lastInsertRowid);
  }

  async listAgentLedger(phone, limit = 50) {
    return this.db
      .prepare('SELECT * FROM agent_ledger WHERE phone = ? ORDER BY id DESC LIMIT ?')
      .all(String(phone || ''), Math.min(Math.max(Number(limit) || 50, 1), 500));
  }

  async sumAgentLedger(phone) {
    const row = this.db
      .prepare('SELECT COALESCE(SUM(amount_kobo), 0) AS total FROM agent_ledger WHERE phone = ?')
      .get(String(phone || ''));
    return Number(row?.total || 0);
  }

  async hasLedgerRef(phone, ref) {
    return Boolean(
      this.db
        .prepare('SELECT id FROM agent_ledger WHERE phone = ? AND ref = ?')
        .get(String(phone || ''), String(ref || ''))
    );
  }

  async saveVoucher(v) {
    const code = String(v.code || '').toUpperCase();
    if (!code) throw new Error('voucher needs a code');
    const prev = (await this.getVoucher(code)) || {};
    const row = {
      agent_phone: null,
      price_kobo: 0,
      order_ref: null,
      created_at: new Date().toISOString(),
      redeemed_by: null,
      redeemed_at: null,
      ...prev,
      ...v,
      code,
    };
    this.db
      .prepare(
        `INSERT INTO vouchers (code, agent_phone, price_kobo, order_ref, created_at, redeemed_by, redeemed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (code) DO UPDATE SET
           agent_phone = excluded.agent_phone, price_kobo = excluded.price_kobo,
           order_ref = excluded.order_ref, redeemed_by = excluded.redeemed_by,
           redeemed_at = excluded.redeemed_at`
      )
      .run(
        row.code,
        row.agent_phone,
        Math.round(Number(row.price_kobo) || 0),
        row.order_ref,
        row.created_at,
        row.redeemed_by,
        row.redeemed_at
      );
    return this.getVoucher(code);
  }

  async getVoucher(code) {
    return (
      this.db.prepare('SELECT * FROM vouchers WHERE code = ?').get(String(code || '').toUpperCase()) ||
      null
    );
  }

  async listVouchers(agentPhone, limit = 200) {
    return this.db
      .prepare('SELECT * FROM vouchers WHERE agent_phone = ? ORDER BY created_at DESC LIMIT ?')
      .all(String(agentPhone || ''), Math.min(Math.max(Number(limit) || 200, 1), 500));
  }

  async listVouchersByOrder(orderRef) {
    return this.db
      .prepare('SELECT * FROM vouchers WHERE order_ref = ?')
      .all(String(orderRef || ''));
  }

  async savePayout(p) {
    if (p.id) {
      const prev = (await this.getPayout(p.id)) || {};
      const row = {
        status: 'pending',
        note: null,
        created_at: new Date().toISOString(),
        decided_at: null,
        ...prev,
        ...p,
        id: p.id,
        amount_kobo: Math.round(Number(p.amount_kobo ?? prev.amount_kobo) || 0),
      };
      this.db
        .prepare(
          `UPDATE payouts SET phone = ?, amount_kobo = ?, bank_name = ?, bank_account = ?,
             bank_account_name = ?, status = ?, note = ?, decided_at = ? WHERE id = ?`
        )
        .run(
          row.phone,
          row.amount_kobo,
          row.bank_name,
          row.bank_account,
          row.bank_account_name,
          row.status,
          row.note,
          row.decided_at,
          row.id
        );
      return this.getPayout(row.id);
    }
    const info = this.db
      .prepare(
        `INSERT INTO payouts (phone, amount_kobo, bank_name, bank_account, bank_account_name, status, note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(p.phone || ''),
        Math.round(Number(p.amount_kobo) || 0),
        p.bank_name || null,
        p.bank_account || null,
        p.bank_account_name || null,
        p.status || 'pending',
        p.note || null
      );
    return this.getPayout(info.lastInsertRowid);
  }

  async getPayout(id) {
    return this.db.prepare('SELECT * FROM payouts WHERE id = ?').get(Number(id)) || null;
  }

  async listPayouts(phone, limit = 100) {
    const lim = Math.min(Math.max(Number(limit) || 100, 1), 500);
    return phone
      ? this.db
          .prepare('SELECT * FROM payouts WHERE phone = ? ORDER BY id DESC LIMIT ?')
          .all(String(phone), lim)
      : this.db.prepare('SELECT * FROM payouts ORDER BY id DESC LIMIT ?').all(lim);
  }

  async getSetting(key) {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(String(key || ''));
    if (!row) return null;
    try {
      return JSON.parse(row.value);
    } catch {
      return row.value;
    }
  }

  async setSetting(key, value) {
    this.db
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`
      )
      .run(String(key || ''), JSON.stringify(value));
    return value;
  }

  /* -------------------------- leaderboard -------------------------- */

  async leaderboard(limit = 10) {
    return this.db
      .prepare(
        `SELECT phone, name, score, streak, longest_streak, last_answer_date,
                subjects, premium_until, created_at
         FROM users WHERE score > 0 AND is_banned = 0
         ORDER BY score DESC, streak DESC, created_at ASC LIMIT ?`
      )
      .all(limit)
      .map((r) => this._mapUser(r));
  }

  async rankOf(phone) {
    const me = this.db.prepare('SELECT score FROM users WHERE phone = ?').get(phone);
    const total = this.db
      .prepare('SELECT COUNT(*) AS n FROM users WHERE score > 0 AND is_banned = 0')
      .get().n;
    if (!me || Number(me.score) <= 0) return { rank: null, totalPlayers: total };
    const ahead = this.db
      .prepare('SELECT COUNT(*) AS n FROM users WHERE score > ? AND is_banned = 0')
      .get(Number(me.score)).n;
    return { rank: ahead + 1, totalPlayers: total };
  }
}

function deserialisePinOrder(row) {
  return {
    ...row,
    pins: row.pins ? safeJson(row.pins) : null,
  };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

module.exports = SqliteStore;
