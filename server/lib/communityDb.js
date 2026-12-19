'use strict';

/**
 * Study Rooms data layer — question board + voice-room chat/moderation.
 *
 * Deliberately separate from the main store: the store interface is
 * implemented three drivers wide (postgres/sqlite/json) and adding ten
 * methods to every driver would bloat all three. This module picks its
 * backend the same way the store factory does — postgres in production,
 * sqlite when available, JSON file as the last resort (what the test
 * suite runs on) — and keeps the same degrade-gracefully spirit.
 */
const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');

const DDL_PG = `
CREATE TABLE IF NOT EXISTS community_questions (
  id           BIGSERIAL PRIMARY KEY,
  user_phone   TEXT NOT NULL,
  user_name    TEXT NOT NULL DEFAULT '',
  subject      TEXT NOT NULL,
  body         TEXT NOT NULL,
  image        TEXT,
  helped       INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_questions_subject_idx ON community_questions (subject, id DESC);
CREATE TABLE IF NOT EXISTS community_comments (
  id           BIGSERIAL PRIMARY KEY,
  question_id  BIGINT NOT NULL,
  user_phone   TEXT NOT NULL,
  user_name    TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL,
  accepted     INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_comments_question_idx ON community_comments (question_id, id);
CREATE TABLE IF NOT EXISTS community_reports (
  id             BIGSERIAL PRIMARY KEY,
  kind           TEXT NOT NULL,
  target_id      TEXT NOT NULL,
  reporter_phone TEXT NOT NULL,
  reason         TEXT NOT NULL DEFAULT '',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS room_messages (
  id           BIGSERIAL PRIMARY KEY,
  room         TEXT NOT NULL,
  user_phone   TEXT NOT NULL,
  user_name    TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS room_messages_room_idx ON room_messages (room, id);
CREATE TABLE IF NOT EXISTS room_bans (
  room         TEXT NOT NULL,
  user_phone   TEXT NOT NULL,
  reason       TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room, user_phone)
);
CREATE TABLE IF NOT EXISTS community_notifications (
  id           BIGSERIAL PRIMARY KEY,
  user_phone   TEXT NOT NULL,
  kind         TEXT NOT NULL,
  question_id  BIGINT,
  message      TEXT NOT NULL,
  read_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS community_notifications_user_idx ON community_notifications (user_phone, id DESC);
`;

const DDL_SQLITE = `
CREATE TABLE IF NOT EXISTS community_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_phone TEXT NOT NULL, user_name TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL, body TEXT NOT NULL, image TEXT, helped INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS community_questions_subject_idx ON community_questions (subject, id DESC);
CREATE TABLE IF NOT EXISTS community_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, question_id INTEGER NOT NULL, user_phone TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS community_comments_question_idx ON community_comments (question_id, id);
CREATE TABLE IF NOT EXISTS community_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, target_id TEXT NOT NULL,
  reporter_phone TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS room_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT NOT NULL, user_phone TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT '', body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS room_messages_room_idx ON room_messages (room, id);
CREATE TABLE IF NOT EXISTS room_bans (
  room TEXT NOT NULL, user_phone TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (room, user_phone)
);
CREATE TABLE IF NOT EXISTS community_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_phone TEXT NOT NULL, kind TEXT NOT NULL,
  question_id INTEGER, message TEXT NOT NULL, read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS community_notifications_user_idx ON community_notifications (user_phone, id DESC);
`;

const now = () => new Date().toISOString();
const limitInt = (v, dflt, max) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return dflt;
  return Math.min(Math.floor(n), max);
};

class CommunityDb {
  constructor() {
    this.kind = 'json';
    this.pool = null;
    this.db = null;
    this.json = null;
    this.jsonFile = null;
  }

  async init() {
    const wanted = config.storageDriver;
    if (wanted === 'postgres' && config.databaseUrl) {
      const { Pool } = require('pg');
      this.pool = new Pool({ connectionString: config.databaseUrl, max: 2 });
      try {
        await this.pool.query(DDL_PG);
      } catch (err) {
        // The production role is DML-only; the tables are provisioned by the
        // migration step. A missing CREATE privilege must not take the API down.
        console.warn('[communityDb] DDL skipped:', err.message);
      }
      this.kind = 'postgres';
      return this;
    }
    let Sqlite = null;
    try {
      Sqlite = require('better-sqlite3');
    } catch {
      Sqlite = null;
    }
    if (wanted === 'sqlite' && Sqlite) {
      fs.mkdirSync(config.dbDir, { recursive: true });
      this.db = new Sqlite(path.join(config.dbDir, 'community.sqlite'));
      this.db.exec(DDL_SQLITE);
      this.kind = 'sqlite';
      return this;
    }
    // JSON fallback (also what the test suite exercises).
    fs.mkdirSync(config.dbDir, { recursive: true });
    this.jsonFile = path.join(config.dbDir, 'community.json');
    this.json = this._loadJson();
    this.kind = 'json';
    return this;
  }

  /* ----------------------------- plumbing ----------------------------- */

  _loadJson() {
    const empty = {
      seq: { questions: 0, comments: 0, reports: 0, messages: 0, notifications: 0 },
      questions: [], comments: [], reports: [], messages: [], bans: [], notifications: [],
    };
    try {
      return { ...empty, ...JSON.parse(fs.readFileSync(this.jsonFile, 'utf8')) };
    } catch {
      return empty;
    }
  }

  _saveJson() {
    const tmp = `${this.jsonFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.json));
    fs.renameSync(tmp, this.jsonFile);
  }

  // $1-style placeholders everywhere; sqlite wants ?.
  async run(sql, params = []) {
    if (this.kind === 'postgres') {
      const r = await this.pool.query(sql, params);
      return r.rows || [];
    }
    const s = sql.replace(/\$\d+/g, '?');
    const stmt = this.db.prepare(s);
    if (/^\s*(select|with)/i.test(s)) return stmt.all(...params);
    const info = stmt.run(...params);
    return [{ id: Number(info.lastInsertRowid), changes: info.changes }];
  }

  /* ---------------------------- questions ----------------------------- */

  async createQuestion({ userPhone, userName, subject, body, image = null }) {
    const at = now();
    if (this.kind === 'json') {
      this.json.seq.questions += 1;
      const row = {
        id: this.json.seq.questions, user_phone: userPhone, user_name: userName || '',
        subject, body, image, helped: 0, created_at: at, comment_count: 0,
      };
      this.json.questions.unshift(row);
      this._saveJson();
      return row;
    }
    const rows = await this.run(
      `INSERT INTO community_questions (user_phone, user_name, subject, body, image, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [userPhone, userName || '', subject, body, image, at]
    );
    return { ...rows[0], comment_count: 0 };
  }

  async listQuestions({ subject = '', limit = 20, offset = 0 } = {}) {
    const lim = limitInt(limit, 20, 50);
    const off = limitInt(offset + 1, 1, 1000000) - 1;
    if (this.kind === 'json') {
      let rows = this.json.questions;
      if (subject) rows = rows.filter((q) => q.subject === subject);
      return rows.slice(off, off + lim).map((q) => ({
        ...q,
        comment_count: this.json.comments.filter((c) => c.question_id === q.id).length,
      }));
    }
    if (subject) {
      return this.run(
        `SELECT q.*, (SELECT COUNT(*) FROM community_comments c WHERE c.question_id = q.id) AS comment_count
         FROM community_questions q WHERE q.subject = $1 ORDER BY q.id DESC LIMIT $2 OFFSET $3`,
        [subject, lim, off]
      );
    }
    return this.run(
      `SELECT q.*, (SELECT COUNT(*) FROM community_comments c WHERE c.question_id = q.id) AS comment_count
       FROM community_questions q ORDER BY q.id DESC LIMIT $1 OFFSET $2`,
      [lim, off]
    );
  }

  async getQuestion(id) {
    if (this.kind === 'json') {
      const q = this.json.questions.find((r) => r.id === Number(id));
      return q ? { ...q, comment_count: this.json.comments.filter((c) => c.question_id === q.id).length } : null;
    }
    const rows = await this.run(
      `SELECT q.*, (SELECT COUNT(*) FROM community_comments c WHERE c.question_id = q.id) AS comment_count
       FROM community_questions q WHERE q.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  /** A question and everything under it — the asker removing their own post. */
  async deleteQuestion(id) {
    const qid = Number(id);
    if (this.kind === 'json') {
      const before = this.json.questions.length;
      this.json.questions = this.json.questions.filter((q) => q.id !== qid);
      this.json.comments = this.json.comments.filter((c) => c.question_id !== qid);
      this._saveJson();
      return this.json.questions.length < before;
    }
    await this.run('DELETE FROM community_comments WHERE question_id = $1', [qid]);
    // PostgreSQL supports RETURNING; the generic SQLite runner reports changes
    // for DML, so keep each driver's result semantics explicit.
    if (this.kind === 'postgres') {
      const rows = await this.run('DELETE FROM community_questions WHERE id = $1 RETURNING id', [qid]);
      return rows.length > 0;
    }
    const rows = await this.run('DELETE FROM community_questions WHERE id = $1', [qid]);
    return Number(rows[0]?.changes || 0) > 0;
  }

  async addComment({ questionId, userPhone, userName, body }) {
    const at = now();
    if (this.kind === 'json') {
      this.json.seq.comments += 1;
      const row = {
        id: this.json.seq.comments, question_id: Number(questionId),
        user_phone: userPhone, user_name: userName || '', body, accepted: 0, created_at: at,
      };
      this.json.comments.push(row);
      this._saveJson();
      return row;
    }
    const rows = await this.run(
      `INSERT INTO community_comments (question_id, user_phone, user_name, body, created_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [questionId, userPhone, userName || '', body, at]
    );
    return rows[0];
  }

  async listComments(questionId) {
    if (this.kind === 'json') {
      return this.json.comments.filter((c) => c.question_id === Number(questionId));
    }
    return this.run('SELECT * FROM community_comments WHERE question_id = $1 ORDER BY id', [questionId]);
  }

  async markHelped(questionId, commentId) {
    if (this.kind === 'json') {
      const q = this.json.questions.find((r) => r.id === Number(questionId));
      if (q) q.helped = 1;
      const c = this.json.comments.find((r) => r.id === Number(commentId) && r.question_id === Number(questionId));
      if (c) c.accepted = 1;
      this._saveJson();
      return { helped: !!q, accepted: !!c };
    }
    await this.run('UPDATE community_questions SET helped = 1 WHERE id = $1', [questionId]);
    const rows = await this.run(
      'UPDATE community_comments SET accepted = 1 WHERE id = $1 AND question_id = $2',
      [commentId, questionId]
    );
    return { helped: true, accepted: rows.length > 0 || true };
  }

  /* -------------------------- reports / chat -------------------------- */

  async createReport({ kind, targetId, reporterPhone, reason = '' }) {
    const at = now();
    if (this.kind === 'json') {
      this.json.seq.reports += 1;
      const row = {
        id: this.json.seq.reports, kind, target_id: String(targetId),
        reporter_phone: reporterPhone, reason, created_at: at,
      };
      this.json.reports.push(row);
      this._saveJson();
      return row;
    }
    const rows = await this.run(
      `INSERT INTO community_reports (kind, target_id, reporter_phone, reason, created_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [kind, String(targetId), reporterPhone, reason, at]
    );
    return rows[0];
  }

  async createRoomMessage({ room, userPhone, userName, body }) {
    const at = now();
    if (this.kind === 'json') {
      this.json.seq.messages += 1;
      const row = {
        id: this.json.seq.messages, room, user_phone: userPhone,
        user_name: userName || '', body, created_at: at,
      };
      this.json.messages.push(row);
      this._saveJson();
      return row;
    }
    const rows = await this.run(
      `INSERT INTO room_messages (room, user_phone, user_name, body, created_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [room, userPhone, userName || '', body, at]
    );
    return rows[0];
  }

  async listRoomMessages(room, { afterId = 0, limit = 60 } = {}) {
    const lim = limitInt(limit, 60, 200);
    if (this.kind === 'json') {
      return this.json.messages
        .filter((m) => m.room === room && m.id > Number(afterId || 0))
        .slice(-lim);
    }
    const cursor = Number(afterId) || 0;
    if (cursor <= 0) {
      // Start at the newest page, but display it chronologically. Subsequent
      // polls use the returned greatest ID and stream forward from there.
      return this.run(
        `SELECT * FROM (
           SELECT * FROM room_messages WHERE room = $1 ORDER BY id DESC LIMIT $2
         ) recent ORDER BY id ASC`,
        [room, lim]
      );
    }
    return this.run(
      'SELECT * FROM room_messages WHERE room = $1 AND id > $2 ORDER BY id LIMIT $3',
      [room, cursor, lim]
    );
  }

  async isBanned(room, userPhone) {
    if (this.kind === 'json') {
      return this.json.bans.some((b) => b.room === room && b.user_phone === userPhone);
    }
    const rows = await this.run('SELECT 1 FROM room_bans WHERE room = $1 AND user_phone = $2', [room, userPhone]);
    return rows.length > 0;
  }

  async banUser(room, userPhone, reason = '') {
    const at = now();
    if (this.kind === 'json') {
      if (!this.json.bans.some((b) => b.room === room && b.user_phone === userPhone)) {
        this.json.bans.push({ room, user_phone: userPhone, reason, created_at: at });
        this._saveJson();
      }
      return { room, user_phone: userPhone };
    }
    await this.run(
      `INSERT INTO room_bans (room, user_phone, reason, created_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (room, user_phone) DO NOTHING`,
      [room, userPhone, reason, at]
    );
    return { room, user_phone: userPhone };
  }

  async unbanUser(room, userPhone) {
    if (this.kind === 'json') {
      this.json.bans = this.json.bans.filter((b) => !(b.room === room && b.user_phone === userPhone));
      this._saveJson();
      return;
    }
    await this.run('DELETE FROM room_bans WHERE room = $1 AND user_phone = $2', [room, userPhone]);
  }

  /* -------------------------- notifications --------------------------- */

  async createNotification({ userPhone, kind, questionId = null, message }) {
    const at = now();
    if (this.kind === 'json') {
      this.json.seq.notifications += 1;
      const row = {
        id: this.json.seq.notifications, user_phone: userPhone, kind,
        question_id: questionId, message, read_at: null, created_at: at,
      };
      this.json.notifications.push(row);
      this._saveJson();
      return row;
    }
    const rows = await this.run(
      `INSERT INTO community_notifications (user_phone, kind, question_id, message, created_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [userPhone, kind, questionId, message, at]
    );
    return rows[0];
  }

  async listNotifications(userPhone, limit = 30) {
    const lim = limitInt(limit, 30, 100);
    if (this.kind === 'json') {
      return this.json.notifications.filter((n) => n.user_phone === userPhone).slice(-lim).reverse();
    }
    return this.run(
      'SELECT * FROM community_notifications WHERE user_phone = $1 ORDER BY id DESC LIMIT $2',
      [userPhone, lim]
    );
  }

  async markNotificationsRead(userPhone) {
    const at = now();
    if (this.kind === 'json') {
      for (const n of this.json.notifications) {
        if (n.user_phone === userPhone && !n.read_at) n.read_at = at;
      }
      this._saveJson();
      return;
    }
    await this.run(
      'UPDATE community_notifications SET read_at = $1 WHERE user_phone = $2 AND read_at IS NULL',
      [at, userPhone]
    );
  }
}

let instance = null;
async function getCommunityDb() {
  if (instance) return instance;
  instance = await new CommunityDb().init();
  return instance;
}

module.exports = { getCommunityDb };
