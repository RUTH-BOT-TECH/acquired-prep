'use strict';

/**
 * Postgres store — production driver (works on Neon/Supabase/any Postgres).
 * Same interface as JsonStore. Schema is created on boot (idempotent).
 */
let PgPool = null;

// Does users.avatar exist? Decided once, at startup, and read by saveUser().
// Module scope on purpose: init() builds its own local pool, so anything put on
// `this` inside it is written to an object that is not the store — which is
// exactly how a working migration still left the photograph unstored.
let avatarColumnReady = false;
try {
  // optional dependency — only required when STORAGE_DRIVER=postgres
  PgPool = require('pg').Pool;
} catch {
  PgPool = null;
}

/**
 * Password reset tokens, created on every boot rather than only on an empty
 * database. Stored hashed: anyone who reads this table still cannot use the
 * tokens, and the raw value only ever exists in the email.
 */
const RESET_TOKENS_DDL = `
CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash TEXT PRIMARY KEY,
  phone      TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reset_tokens_phone_idx ON reset_tokens (phone);
`;

/* In-flight mock CBT exams.
 *
 * They used to live only in a module-level Map inside routes/mock.js. On
 * Vercel the submit request is routinely served by a different function
 * instance than the one that started the paper, the Map is empty, and a
 * candidate who just spent 40 minutes gets "that exam has expired" on the
 * submit button. The paper now survives across instances in this table. */
const LIVE_EXAMS_DDL = `
CREATE TABLE IF NOT EXISTS live_exams (
  id            TEXT PRIMARY KEY,
  phone         TEXT,
  subjects      JSONB NOT NULL DEFAULT '[]'::jsonb,
  questions     JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_sec  INTEGER NOT NULL,
  deadline_ms   BIGINT NOT NULL,
  created_at_ms BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS live_exams_created_idx ON live_exams (created_at_ms);
`;

/* The agent / reseller programme tables. Same story as reset_tokens and
 * live_exams: added after launch, so SCHEMA (empty-database bootstrap) never
 * created them on an existing one. On the managed database the runtime role
 * has no CREATE privilege and the owner applies this once via the Supabase
 * SQL editor; the boot-time attempt is for self-hosted deployments where the
 * app role can create, and the error log is the alarm for everyone else. */
const AGENT_TABLES_DDL = `
CREATE TABLE IF NOT EXISTS agents (
  phone            TEXT PRIMARY KEY,
  code             TEXT NOT NULL UNIQUE,
  status           TEXT NOT NULL DEFAULT 'pending',
  bank_name        TEXT,
  bank_account     TEXT,
  bank_account_name TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at      TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS agent_sales (
  reference   TEXT PRIMARY KEY,
  agent_phone TEXT NOT NULL,
  code        TEXT,
  kind        TEXT NOT NULL DEFAULT 'premium',
  detail      TEXT,
  phone       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_sales_phone ON agent_sales (agent_phone);
CREATE TABLE IF NOT EXISTS agent_ledger (
  id          BIGSERIAL PRIMARY KEY,
  phone       TEXT NOT NULL,
  kind        TEXT NOT NULL,
  amount_kobo INTEGER NOT NULL,
  ref         TEXT,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_ledger_phone ON agent_ledger (phone, id);
CREATE TABLE IF NOT EXISTS vouchers (
  code        TEXT PRIMARY KEY,
  agent_phone TEXT NOT NULL,
  price_kobo  INTEGER NOT NULL DEFAULT 0,
  order_ref   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  redeemed_by TEXT,
  redeemed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_vouchers_agent ON vouchers (agent_phone);
CREATE TABLE IF NOT EXISTS payouts (
  id            BIGSERIAL PRIMARY KEY,
  phone         TEXT NOT NULL,
  amount_kobo   INTEGER NOT NULL,
  bank_name     TEXT,
  bank_account  TEXT,
  bank_account_name TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payouts_phone ON payouts (phone);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
`;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  phone            TEXT PRIMARY KEY,
  name             TEXT,
  score            INTEGER NOT NULL DEFAULT 0,
  streak           INTEGER NOT NULL DEFAULT 0,
  longest_streak   INTEGER NOT NULL DEFAULT 0,
  last_answer_date TEXT,
  subjects         JSONB NOT NULL DEFAULT '[]'::jsonb,
  avatar           TEXT,
  premium_until    DATE,
  is_banned        BOOLEAN NOT NULL DEFAULT FALSE,
  -- TRUE for demo rows created by scripts/seed, so they can be removed in one
  -- statement once the board has real students on it
  is_seed          BOOLEAN NOT NULL DEFAULT FALSE,
  agent_ref        TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS answers (
  id           BIGSERIAL PRIMARY KEY,
  phone        TEXT NOT NULL,
  subject      TEXT NOT NULL,
  question_id  TEXT NOT NULL,
  year         TEXT,
  user_answer  TEXT,
  correct      BOOLEAN NOT NULL,
  points       INTEGER NOT NULL DEFAULT 0,
  answered_on  TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS answers_phone_idx ON answers (phone);
CREATE INDEX IF NOT EXISTS answers_day_idx ON answers (phone, answered_on);

-- What a student consumed, kept separate from the answers table on purpose.
-- The answers table is the graded record - it feeds score, streaks and the
-- accuracy chart, and a row there with no choice made would read as a wrong
-- answer and quietly deflate those numbers. This table only answers one
-- question: how many questions has this account used today?
CREATE TABLE IF NOT EXISTS usage_events (
  id           BIGSERIAL PRIMARY KEY,
  phone        TEXT NOT NULL,
  kind         TEXT NOT NULL,
  question_id  TEXT,
  used_on      TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS usage_events_day_idx ON usage_events (phone, used_on);

CREATE TABLE IF NOT EXISTS daily_questions (
  subject      TEXT NOT NULL,
  day          TEXT NOT NULL,
  question_id  TEXT NOT NULL,
  PRIMARY KEY (subject, day)
);

CREATE TABLE IF NOT EXISTS credentials (
  phone        TEXT PRIMARY KEY,
  email        TEXT,
  username     TEXT,
  password     TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS credentials_email_idx
  ON credentials (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  phone      TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sessions_phone_idx ON sessions (phone);

CREATE TABLE IF NOT EXISTS mock_exams (
  id          BIGSERIAL PRIMARY KEY,
  phone       TEXT NOT NULL,
  subject     TEXT NOT NULL,
  total       INTEGER NOT NULL,
  correct     INTEGER NOT NULL DEFAULT 0,
  score       INTEGER NOT NULL DEFAULT 0,
  duration_s  INTEGER,
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  review_json TEXT
);
-- migration for databases created before answer-sheet replay existed
ALTER TABLE mock_exams ADD COLUMN IF NOT EXISTS review_json TEXT;
CREATE INDEX IF NOT EXISTS mock_exams_phone_idx ON mock_exams (phone);

CREATE TABLE IF NOT EXISTS live_exams (
  id            TEXT PRIMARY KEY,
  phone         TEXT,
  subjects      JSONB NOT NULL DEFAULT '[]'::jsonb,
  questions     JSONB NOT NULL DEFAULT '[]'::jsonb,
  duration_sec  INTEGER NOT NULL,
  deadline_ms   BIGINT NOT NULL,
  created_at_ms BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  reference    TEXT PRIMARY KEY,
  phone        TEXT NOT NULL,
  amount       INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',
  channel      TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at      TIMESTAMPTZ,
  -- The account number handed to this student, kept so reopening checkout
  -- shows the same one instead of minting another.
  virtual_account TEXT
);

CREATE TABLE IF NOT EXISTS pin_orders (
  reference    TEXT PRIMARY KEY,
  phone        TEXT NOT NULL,
  product_id   TEXT NOT NULL,
  label        TEXT,
  amount       INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',
  profile_code TEXT,
  email        TEXT,
  pins         JSONB,
  vendor_ref   TEXT,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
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
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at      TIMESTAMPTZ
);

/* Every payment reference an agent is attached to - commission attribution
 * and voucher purchase orders both live here, told apart by kind. */
CREATE TABLE IF NOT EXISTS agent_sales (
  reference   TEXT PRIMARY KEY,
  agent_phone TEXT NOT NULL,
  code        TEXT,
  kind        TEXT NOT NULL DEFAULT 'premium', -- premium|vouchers
  detail      TEXT,                            -- e.g. '{"count":3}' for voucher orders
  phone       TEXT,                            -- the buyer, so self-referral can be refused
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_sales_phone ON agent_sales (agent_phone);

/* The wallet: balance = SUM(amount_kobo). Every naira movement gets a row,
 * including reversals, so an agent can always see why their balance is what
 * it is. Refunds post a negative row; nothing is ever deleted. */
CREATE TABLE IF NOT EXISTS agent_ledger (
  id          BIGSERIAL PRIMARY KEY,
  phone       TEXT NOT NULL,
  kind        TEXT NOT NULL,                -- commission|voucher_margin|payout|payout_refund|adjustment
  amount_kobo INTEGER NOT NULL,             -- signed, kobo
  ref         TEXT,                         -- payment reference / payout id, for idempotency
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_ledger_phone ON agent_ledger (phone, id);

CREATE TABLE IF NOT EXISTS vouchers (
  code        TEXT PRIMARY KEY,
  agent_phone TEXT NOT NULL,
  price_kobo  INTEGER NOT NULL DEFAULT 0,
  order_ref   TEXT,                         -- which agent purchase minted it
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  redeemed_by TEXT,
  redeemed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_vouchers_agent ON vouchers (agent_phone);

CREATE TABLE IF NOT EXISTS payouts (
  id            BIGSERIAL PRIMARY KEY,
  phone         TEXT NOT NULL,
  amount_kobo   INTEGER NOT NULL,
  bank_name     TEXT,
  bank_account  TEXT,
  bank_account_name TEXT,
  status        TEXT NOT NULL DEFAULT 'pending', -- pending|paid|rejected
  note          TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payouts_phone ON payouts (phone);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT
);
`;

/**
 * Errors that mean "the connection went away", not "your query was wrong".
 *
 * Supabase's pooler recycles idle clients aggressively and drops sessions on
 * its own schedule; a cold Vercel lambda can also lose a socket between
 * requests. None of these should ever reach a student as a failed signup —
 * the identical query succeeds the moment a new connection opens.
 */
const TRANSIENT = [
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'Connection terminated',
  'connection timeout',
  'Client has encountered a connection error',
  'server closed the connection unexpectedly',
  'terminating connection due to administrator command',
  'sorry, too many clients already',
  'not queryable',
];

function isTransient(err) {
  if (!err) return false;
  const code = String(err.code || '');
  if (TRANSIENT.includes(code)) return true;
  const msg = String(err.message || '');
  return TRANSIENT.some((t) => msg.includes(t));
}

/**
 * Wrap a pool so a transient failure is retried once or twice before it
 * becomes the caller's problem.
 *
 * Retrying at the pool rather than in each of the ~200 query sites means
 * every existing method gets the behaviour for free, and no future method can
 * forget it. Backoff is short — a signup cannot wait seconds — and only
 * *connection* errors retry: a constraint violation or a bad query must fail
 * immediately, or a duplicate signup would be attempted three times.
 */
function withRetry(pool, attempts = 3) {
  const original = pool.query.bind(pool);
  let wrapped = false;

  pool.query = async function queryWithRetry(...args) {
    // A callback-style call cannot be retried safely; pass it straight through.
    if (typeof args[args.length - 1] === 'function') return original(...args);

    let lastErr;
    for (let i = 0; i < attempts; i++) {
      try {
        return await original(...args);
      } catch (err) {
        lastErr = err;
        if (!isTransient(err) || i === attempts - 1) throw err;
        // 60ms, 150ms — enough for the pooler to hand out a fresh socket
        await new Promise((r) => setTimeout(r, 60 + i * 90));
      }
    }
    throw lastErr;
  };
  wrapped = true;
  void wrapped;
  return pool;
}

class PgStore {
  constructor(connectionString) {
    if (!PgPool) {
      throw new Error(
        'Postgres driver selected but "pg" is not installed. Run: npm install pg'
      );
    }
    /* Supabase's pooler has two doors and they are not interchangeable.
     *
     *   5432  session mode    — each client holds its connection for the whole
     *                           request. pool_size 15 is the hard ceiling for
     *                           the entire project. A classroom signing up at
     *                           once exhausted it and 7 of 15 registrations
     *                           failed with a 500.
     *   6543  transaction     — a client borrows a connection per statement and
     *                           hands it straight back. This is the one a
     *                           serverless app must use.
     *
     * Getting this wrong is invisible until traffic arrives, so it is checked
     * at construction: on a hosted pooler, a 5432 URL is rewritten to 6543 and
     * said out loud rather than left to fail at the worst possible moment.
     */
    if (/pooler\.supabase\.com:5432/.test(connectionString) &&
        (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.FORCE_POOLER_MODE)) {
      const fixed = connectionString.replace(':5432/', ':6543/');
      console.warn(
        '[pg] DATABASE_URL uses Supabase session mode (5432), which caps the whole ' +
          'project at 15 concurrent clients. Using transaction mode (6543) instead. ' +
          'Set DATABASE_URL to the 6543 string to silence this.'
      );
      connectionString = fixed;
    }

    // Serverless-safe pool settings.
    //   • Supabase pooler caps connections, so keep the pool tiny — one
    //     connection per warm lambda, not five.
    //   • Vercel/Functions freeze between requests; an idle client held open
    //     gets killed by the pooler, so recycle aggressively.
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    this.pool = new PgPool({
      connectionString,
      ssl: /localhost|127\.0\.0\.1/.test(connectionString)
        ? false
        : { rejectUnauthorized: false },
      max: isServerless ? 1 : 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      allowExitOnIdle: true,
    });
    // never let a dropped backend crash the process (Supabase idles clients)
    this.pool.on('error', (err) => {
      console.warn('[pg] idle client error (recovering):', err.message);
    });

    // A dropped connection is retried before the caller ever sees it.
    withRetry(this.pool);
  }

  async init() {
    // Only run the DDL when the schema is actually missing.
    //
    // On a managed Postgres (Supabase) the runtime user is deliberately NOT the
    // table owner — it gets DML rights only, which is what we want. Running
    // `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` on every cold
    // start would still need ownership, so the app would refuse to boot on a
    // perfectly healthy database. Probe first; bootstrap only when empty.
    let present = false;
    try {
      const ready = await this.pool.query(
        `SELECT to_regclass('public.users') IS NOT NULL AS present`
      );
      present = Boolean(ready.rows[0] && ready.rows[0].present);
    } catch {
      // pg-mem (unit tests) and very old servers lack to_regclass
      const ready = await this.pool.query(
        `SELECT count(*)::int AS n FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'users'`
      );
      present = Boolean(ready.rows[0] && Number(ready.rows[0].n) > 0);
    }
    if (!present) {
      console.log('[pg] empty database → creating schema');
      await this.pool.query(SCHEMA);
    } else {
      // additive migrations — safe to run on every boot, and the runtime role
      // needs no table ownership for ADD COLUMN IF NOT EXISTS
      // Each statement must be awaited on its own: pool.query() returns a
      // Promise, so chaining .query() off it throws and the column never lands.
      await this.pool
        .query('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_seed BOOLEAN NOT NULL DEFAULT FALSE')
        .catch((err) => console.warn('[pg] is_seed migration skipped:', err.message));

      await this.pool
        .query('ALTER TABLE credentials ADD COLUMN IF NOT EXISTS username TEXT')
        .catch((err) => console.warn('[pg] username migration skipped:', err.message));

      // The JAMB-style passport photograph, added after launch for the same
      // reason as the columns above: SCHEMA only runs on an empty database.
      // TEXT, because a 240px JPEG travels as a data URL.
      // The runtime role is NOT the table owner here (it is acquired_app and
      // the table belongs to postgres), so this ALTER is expected to be
      // refused on production — confirmed with "must be owner of table users".
      // The column is applied once, as the owner, through the Supabase SQL
      // editor; all this does is log loudly if that has not happened yet.
      await this.pool
        .query('ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT').catch((err) => {
          if (!/must be owner/i.test(err.message || '')) {
            console.warn('[pg] avatar migration skipped:', err.message);
          }
        });

      // Referral attribution for the agent programme: the code the student
      // signed up with. Owner-only on managed Postgres (applied once through
      // the Supabase SQL editor); the attempt below covers self-hosted.
      await this.pool
        .query('ALTER TABLE users ADD COLUMN IF NOT EXISTS agent_ref TEXT')
        .catch((err) => {
          if (!/must be owner|permission denied/i.test(err.message || '')) {
            console.warn('[pg] agent_ref migration skipped:', err.message);
          }
        });

      // An ADD COLUMN that was refused must not take the rest of the app with
      // it: saveUser below writes this column, and a missing one would fail
      // every signup and every profile save, not just the photograph. Confirm
      // it is really there and fall back to the old statement if it is not.
      try {
        const col = await this.pool.query(
          "SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'avatar'"
        );
        avatarColumnReady = col.rowCount > 0;
      } catch {
        avatarColumnReady = false;
      }
      if (!avatarColumnReady) {
        console.error(
          '[pg] users.avatar is missing — passport photographs cannot be stored. ' +
            'Apply as the database owner: ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;'
        );
      }

      await this.pool
        .query(
          'CREATE UNIQUE INDEX IF NOT EXISTS credentials_username_idx ON credentials (lower(username)) WHERE username IS NOT NULL'
        )
        .catch((err) => console.warn('[pg] username index skipped:', err.message));

      // Added after launch, so it will never exist on a database that predates
      // it. SCHEMA only runs on an empty database, and this one is not empty —
      // which is exactly how the first version of password reset shipped and
      // then answered 500 on every request.
      // Loudly, not quietly. The first version of this swallowed the error into
      // a console.warn, and the feature then answered 500 in production for an
      // hour while every local test passed — the app's database role here has
      // no CREATE permission, so the migration never ran. A migration that
      // fails must say so at error level with the reason, because the symptom
      // (a 500 on one endpoint) looks nothing like the cause.
      await this.pool.query(RESET_TOKENS_DDL).catch((err) => {
        console.error(
          '[pg] reset_tokens NOT created — password reset will fail until this ' +
            'table exists. Apply it as the database owner. Reason:',
          err.message
        );
      });

      // Probe before creating: on Supabase the runtime role owns no tables and
      // has no CREATE privilege, so an unconditional CREATE TABLE would log a
      // permission error on every cold start even when the table is there.
      let liveExamsPresent = false;
      try {
        const probe = await this.pool.query(
          `SELECT to_regclass('public.live_exams') IS NOT NULL AS present`
        );
        liveExamsPresent = Boolean(probe.rows[0] && probe.rows[0].present);
      } catch {
        liveExamsPresent = false;
      }
      if (!liveExamsPresent) {
        await this.pool.query(LIVE_EXAMS_DDL).catch((err) => {
          console.error(
            '[pg] live_exams NOT created — CBT papers will expire on submit until ' +
              'this table exists. Apply it as the database owner. Reason:',
            err.message
          );
        });
      }

      // The agent programme tables (agents, agent_sales, agent_ledger,
      // vouchers, payouts, settings) — same dance once more. Missing tables
      // mean /agent answers 500, which looks like a crash and is really an
      // unapplied migration; say so at error level with the reason.
      let agentTablesPresent = false;
      try {
        const probe = await this.pool.query(
          `SELECT to_regclass('public.agents') IS NOT NULL AS present`
        );
        agentTablesPresent = Boolean(probe.rows[0] && probe.rows[0].present);
      } catch {
        agentTablesPresent = false;
      }
      if (!agentTablesPresent) {
        await this.pool.query(AGENT_TABLES_DDL).catch((err) => {
          console.error(
            '[pg] agent tables NOT created — the reseller programme will 500 until ' +
              'they exist. Apply AGENT_TABLES_DDL as the database owner. Reason:',
            err.message
          );
        });
      }

      // Verify, rather than trust the attempt. If the table is missing we still
      // boot — the rest of the app must not go down for one endpoint — but the
      // next person reading the logs sees why a reset failed.
      await this.pool
        .query(
          `SELECT to_regclass('public.reset_tokens') AS present`
        )
        .then((r) => {
          if (!r.rows[0] || !r.rows[0].present) {
            console.error('[pg] reset_tokens is absent after migration — password reset cannot work');
          }
        })
        .catch(() => undefined);
    }
    // keep cold starts fast when the instance was suspended (Neon free tier)
    this._warm = this.pool.query('SELECT 1').catch(() => {});
    return this;
  }

  async flush() {}

  /* ----------------------------- users ----------------------------- */

  async getUser(phone) {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE phone = $1', [phone]);
    return rows[0] ? this._mapUser(rows[0]) : null;
  }

  _mapUser(r) {
    return {
      ...r,
      score: Number(r.score),
      streak: Number(r.streak),
      avatar: r.avatar || null,
      longest_streak: Number(r.longest_streak),
      subjects: typeof r.subjects === 'string' ? JSON.parse(r.subjects) : r.subjects,
      premium_until: r.premium_until ? this._fmtDate(r.premium_until) : null,
      last_answer_date: r.last_answer_date ? this._fmtDate(r.last_answer_date) : null,
    };
  }

  _fmtDate(v) {
    if (!v) return null;
    if (typeof v === 'string') return v.slice(0, 10);
    return v.toISOString().slice(0, 10);
  }

  async saveUser(user) {
    // The base row is what every feature depends on; the photograph is a
    // luxury. They are written separately so a problem with `avatar` can
    // never fail a signup — losing a profile picture is recoverable, losing
    // registration is not.
    const base = await this.pool.query(
      `INSERT INTO users (phone, name, score, streak, longest_streak, last_answer_date, subjects, premium_until, is_banned, is_seed, created_at, updated_at, agent_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,COALESCE($11, now()),now(),$12)
       ON CONFLICT (phone) DO UPDATE SET
         name = EXCLUDED.name,
         score = EXCLUDED.score,
         streak = EXCLUDED.streak,
         longest_streak = EXCLUDED.longest_streak,
         last_answer_date = EXCLUDED.last_answer_date,
         subjects = EXCLUDED.subjects,
         premium_until = EXCLUDED.premium_until,
         is_banned = EXCLUDED.is_banned,
         is_seed = EXCLUDED.is_seed,
         agent_ref = COALESCE(EXCLUDED.agent_ref, users.agent_ref),
         updated_at = now()
       RETURNING *`,
      [
        user.phone,
        user.name || null,
        user.score || 0,
        user.streak || 0,
        user.longest_streak || 0,
        user.last_answer_date || null,
        JSON.stringify(user.subjects || []),
        user.premium_until || null,
        Boolean(user.is_banned),
        Boolean(user.is_seed),
        user.created_at || null,
        user.agent_ref || null,
      ]
    );

    if (avatarColumnReady) {
      try {
        const saved = await this.pool.query(
          'UPDATE users SET avatar = $2 WHERE phone = $1 RETURNING avatar',
          [user.phone, user.avatar || null]
        );
        // Report what the database actually holds, not what the caller handed
        // in — a response that echoes a value the save dropped is a lie the
        // screen then repeats.
        if (saved.rows[0]) base.rows[0].avatar = saved.rows[0].avatar;
      } catch (err) {
        // Once the column is genuinely missing, stop trying every save.
        if (err && /column .*avatar.* does not exist/i.test(err.message || '')) {
          avatarColumnReady = false;
          console.warn('[pg] users.avatar is missing — photographs cannot be stored');
        } else {
          console.warn('[pg] avatar update skipped:', err.message);
        }
      }
    }

    return this._mapUser(base.rows[0]);
  }

  async findUserByName(name) {
    if (!name) return null;
    const { rows } = await this.pool.query(
      'SELECT * FROM users WHERE lower(trim(name)) = lower(trim($1)) LIMIT 1',
      [name]
    );
    return rows[0] ? this._mapUser(rows[0]) : null;
  }

  async allUsers() {
    const { rows } = await this.pool.query('SELECT * FROM users');
    return rows.map((r) => this._mapUser(r));
  }

  /* ---------------------------- answers ---------------------------- */

  async addAnswer(record) {
    const { rows } = await this.pool.query(
      `INSERT INTO answers (phone, subject, question_id, year, user_answer, correct, points, answered_on)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        record.phone,
        record.subject,
        record.question_id,
        record.year || null,
        record.user_answer || null,
        Boolean(record.correct),
        record.points || 0,
        record.answered_on,
      ]
    );
    return rows[0];
  }

  async countAnswersToday(phone, date) {
    const { rows } = await this.pool.query(
      'SELECT COUNT(*)::int AS n FROM answers WHERE phone = $1 AND answered_on = $2',
      [phone, date]
    );
    return rows[0].n;
  }

  /**
   * Record that a question was consumed, without grading it.
   *
   * Degrades deliberately if the table is absent. The app's database role has
   * no CREATE privilege on this project, so the table is provisioned once by
   * the owner; until that happens a missing relation must not turn every
   * question request into a 500. When it cannot record, it says so once and
   * carries on — practice keeps working, and the paywall falls back to
   * counting graded answers only.
   */
  async addUsage(record) {
    try {
      const { rows } = await this.pool.query(
        `INSERT INTO usage_events (phone, kind, question_id, used_on)
         VALUES ($1,$2,$3,$4) RETURNING *`,
        [record.phone, record.kind || 'practice', record.question_id || null, record.used_on]
      );
      return rows[0];
    } catch (err) {
      if (/usage_events/.test(err.message || '') && /does not exist|undefined/.test(err.message || '')) {
        if (!this._warnedUsage) {
          this._warnedUsage = true;
          console.error(
            '[pg] usage_events is missing — the practice paywall is counting graded answers only. ' +
              'Create the table as the database owner (see docs/usage_events.sql).'
          );
        }
        return null;
      }
      throw err;
    }
  }

  /**
   * How many questions this account has consumed today.
   *
   * The paywall counts one thing: questions used. A graded answer and a
   * practice question served with its key are both a question the student has
   * spent, whether or not they typed a choice — so both are summed here rather
   * than counted in two separate places and drifting apart.
   */
  async countUsageToday(phone, date) {
    try {
      const { rows } = await this.pool.query(
        `SELECT (SELECT COUNT(*) FROM answers      WHERE phone = $1 AND answered_on = $2)
              + (SELECT COUNT(*) FROM usage_events WHERE phone = $1 AND used_on    = $2) AS n`,
        [phone, date]
      );
      return rows[0].n;
    } catch (err) {
      if (/usage_events/.test(err.message || '')) {
        // Fall back to graded answers only rather than failing the request.
        const { rows } = await this.pool.query(
          'SELECT COUNT(*)::int AS n FROM answers WHERE phone = $1 AND answered_on = $2',
          [phone, date]
        );
        return rows[0].n;
      }
      throw err;
    }
  }

  async recentQuestionIds(phone, limit = 80) {
    const { rows } = await this.pool.query(
      `SELECT question_id FROM (
         SELECT question_id, id FROM answers WHERE phone = $1 ORDER BY id DESC LIMIT $2
       ) t ORDER BY id ASC`,
      [phone, limit]
    );
    return rows.map((r) => r.question_id);
  }

  async userAnswers(phone) {
    const { rows } = await this.pool.query(
      'SELECT * FROM answers WHERE phone = $1 ORDER BY id ASC',
      [phone]
    );
    return rows;
  }

  async statsFor(phone) {
    const { rows } = await this.pool.query(
      `SELECT subject,
              COUNT(*)::int AS answered,
              SUM(CASE WHEN correct THEN 1 ELSE 0 END)::int AS correct
       FROM answers WHERE phone = $1 GROUP BY subject`,
      [phone]
    );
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
    const { rows } = await this.pool.query(
      'SELECT * FROM daily_questions WHERE subject = $1 AND day = $2',
      [subject, date]
    );
    return rows[0] ? { question_id: rows[0].question_id, date: rows[0].day, subject } : null;
  }

  async setDaily(subject, date, questionId) {
    await this.pool.query(
      `INSERT INTO daily_questions (subject, day, question_id) VALUES ($1,$2,$3)
       ON CONFLICT (subject, day) DO NOTHING`,
      [subject, date, questionId]
    );
    return this.getDaily(subject, date);
  }

  /* --------------------------- payments ---------------------------- */

  async getPayment(reference) {
    const { rows } = await this.pool.query('SELECT * FROM payments WHERE reference = $1', [reference]);
    return rows[0] || null;
  }

  /**
   * The most recent unpaid payment for this student, if any.
   *
   * Used to chase a transfer that arrived without a usable redirect. Returns
   * null on a database that predates the query rather than throwing — a
   * missing row must never turn "check my status" into an error.
   */
  async getLatestPendingPayment(phone) {
    try {
      const { rows } = await this.pool.query(
        `SELECT * FROM payments
          WHERE phone = $1 AND status <> 'success'
          ORDER BY created_at DESC
          LIMIT 1`,
        [phone]
      );
      return rows[0] || null;
    } catch {
      return null;
    }
  }

  async listPendingPayments(phone, limit = 5) {
    try {
      const { rows } = await this.pool.query(
        `SELECT * FROM payments
          WHERE phone = $1 AND status <> 'success'
          ORDER BY created_at DESC
          LIMIT $2`,
        [phone, Math.min(Number(limit) || 5, 20)]
      );
      return rows;
    } catch {
      return [];
    }
  }

  async listUnsettledPayments(limit = 30) {
    try {
      const { rows } = await this.pool.query(
        `SELECT * FROM payments
          WHERE status <> 'success'
          ORDER BY created_at DESC
          LIMIT $1`,
        [Math.min(Number(limit) || 30, 100)]
      );
      return rows;
    } catch {
      return [];
    }
  }

  async savePayment(payment) {
    // Only ever write columns this table is known to have. The payments table
    // predates virtual_account on live databases, and that column is added by
    // the owner — writing it unconditionally would 500 every payment on a
    // database that has not been migrated yet.
    const hasAccount = payment.virtual_account !== undefined;
    const { rows } = await this.pool.query(
      hasAccount
        ? `INSERT INTO payments (reference, phone, amount, status, channel, paid_at, virtual_account)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (reference) DO UPDATE SET
             status = CASE WHEN payments.status IN ('paid','success','successful','completed')
                      THEN payments.status ELSE EXCLUDED.status END,
             paid_at = COALESCE(payments.paid_at, EXCLUDED.paid_at),
             virtual_account = COALESCE(EXCLUDED.virtual_account, payments.virtual_account)
           RETURNING *`
        : `INSERT INTO payments (reference, phone, amount, status, channel, paid_at)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (reference) DO UPDATE SET
             status = CASE WHEN payments.status IN ('paid','success','successful','completed')
                      THEN payments.status ELSE EXCLUDED.status END,
             paid_at = COALESCE(payments.paid_at, EXCLUDED.paid_at)
           RETURNING *`,
      hasAccount
        ? [
            payment.reference,
            payment.phone,
            payment.amount,
            payment.status || 'pending',
            payment.channel || null,
            payment.paid_at || null,
            payment.virtual_account ? JSON.stringify(payment.virtual_account) : null,
          ]
        : [
            payment.reference,
            payment.phone,
            payment.amount,
            payment.status || 'pending',
            payment.channel || null,
            payment.paid_at || null,
          ]
    );
    return rows[0];
  }

  /* --------------------------- credentials -------------------------- */

  /* --------------------------- pin orders -------------------------- */

  async getPinOrder(reference) {
    const { rows } = await this.pool.query('SELECT * FROM pin_orders WHERE reference = $1', [
      reference,
    ]);
    return rows[0] || null;
  }

  async savePinOrder(order) {
    const { rows } = await this.pool.query(
      `INSERT INTO pin_orders (reference, phone, product_id, label, amount, status, profile_code, email, pins, vendor_ref, error)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (reference) DO UPDATE SET
         status = EXCLUDED.status,
         pins = COALESCE(EXCLUDED.pins, pin_orders.pins),
         vendor_ref = COALESCE(EXCLUDED.vendor_ref, pin_orders.vendor_ref),
         error = EXCLUDED.error,
         updated_at = now()
       RETURNING *`,
      [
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
        order.error || null,
      ]
    );
    return rows[0];
  }

  /** Atomic claim — see sqliteStore for the reasoning. */
  async claimPinOrder(reference) {
    const { rows } = await this.pool.query(
      `UPDATE pin_orders SET status = 'processing', updated_at = now()
       WHERE reference = $1 AND status NOT IN ('processing','delivered')
       RETURNING *`,
      [reference]
    );
    return rows[0] || null;
  }

  async listPinOrders(phone, limit = 20) {
    const { rows } = await this.pool.query(
      'SELECT * FROM pin_orders WHERE phone = $1 ORDER BY created_at DESC LIMIT $2',
      [phone, limit]
    );
    return rows;
  }

  /* -------------------------- password reset ------------------------ */

  async saveResetToken({ tokenHash, phone, expiresAt }) {
    await this.pool.query(
      `INSERT INTO reset_tokens (token_hash, phone, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (token_hash) DO NOTHING`,
      [tokenHash, phone, expiresAt]
    );
  }

  /** Returns the row only if it is unused and unexpired — one query, no race. */
  async takeResetToken(tokenHash) {
    const { rows } = await this.pool.query(
      `UPDATE reset_tokens SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        RETURNING phone, expires_at`,
      [tokenHash]
    );
    return rows[0] || null;
  }

  async purgeResetTokens(phone) {
    await this.pool
      .query('DELETE FROM reset_tokens WHERE phone = $1 AND (used_at IS NOT NULL OR expires_at < now())', [phone])
      .catch(() => undefined);
  }

  async countRecentResetTokens(phone, minutes = 60) {
    const { rows } = await this.pool.query(
      `SELECT COUNT(*)::int AS n FROM reset_tokens
        WHERE phone = $1 AND created_at > now() - ($2 || ' minutes')::interval`,
      [phone, String(minutes)]
    );
    return rows[0] ? rows[0].n : 0;
  }

  async deleteSessionsForPhone(phone) {
    await this.pool.query('DELETE FROM sessions WHERE phone = $1', [phone]);
  }

  async getCredential(phone) {
    const { rows } = await this.pool.query('SELECT * FROM credentials WHERE phone = $1', [phone]);
    return rows[0] || null;
  }

  /**
   * Attach an email to an account that does not have one.
   *
   * Signup treats email as optional, so most students arrived with a phone
   * number only. When one of them pays, the receipt has nowhere to go. This
   * fills that address in at the point of purchase without touching their
   * password — saveCredential() would overwrite it.
   *
   * Never replaces an existing address: an email someone already signed in
   * with must not be changed by a typed-at-checkout value.
   */
  async setCredentialEmail(phone, email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!phone || !clean) return null;
    const { rows } = await this.pool.query(
      `UPDATE credentials
          SET email = $2, updated_at = now()
        WHERE phone = $1
          AND (email IS NULL OR email = '')
        RETURNING *`,
      [phone, clean]
    );
    return rows[0] || null;
  }

  async getCredentialByLogin(login) {
    const v = String(login || '').trim();
    try {
      const { rows } = await this.pool.query(
        `SELECT * FROM credentials
          WHERE phone = $1 OR lower(email) = lower($1) OR lower(username) = lower($1)
          LIMIT 1`,
        [v]
      );
      return rows[0] || null;
    } catch (err) {
      // a database that predates the username column still has to let people
      // sign in by phone or email rather than failing the whole request
      if (!/username/i.test(err.message || '')) throw err;
      console.warn('[pg] credentials.username missing, falling back to phone/email login');
      const { rows } = await this.pool.query(
        'SELECT * FROM credentials WHERE phone = $1 OR lower(email) = lower($1) LIMIT 1',
        [v]
      );
      return rows[0] || null;
    }
  }

  async saveCredential({ phone, email, password, username }) {
    try {
      await this.pool.query(
        `INSERT INTO credentials (phone, email, username, password)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (phone) DO UPDATE SET
           email = COALESCE(EXCLUDED.email, credentials.email),
           username = COALESCE(EXCLUDED.username, credentials.username),
           password = EXCLUDED.password,
           updated_at = now()`,
        [phone, email || null, username || null, password]
      );
    } catch (err) {
      if (!/username/i.test(err.message || '')) throw err;
      console.warn('[pg] credentials.username missing, saving without it');
      await this.pool.query(
        `INSERT INTO credentials (phone, email, password)
         VALUES ($1,$2,$3)
         ON CONFLICT (phone) DO UPDATE SET
           email = COALESCE(EXCLUDED.email, credentials.email),
           password = EXCLUDED.password,
           updated_at = now()`,
        [phone, email || null, password]
      );
    }
    return this.getCredential(phone);
  }

  async usernameTaken(username) {
    if (!username) return false;
    try {
      const { rows } = await this.pool.query(
        'SELECT 1 AS x FROM credentials WHERE lower(username) = lower($1)',
        [username]
      );
      return rows.length > 0;
    } catch (err) {
      if (!/username/i.test(err.message || '')) throw err;
      return false; // column not migrated yet → nobody can hold the name
    }
  }

  async emailTaken(email) {
    if (!email) return false;
    const { rows } = await this.pool.query(
      'SELECT 1 AS x FROM credentials WHERE lower(email) = lower($1)',
      [email]
    );
    return rows.length > 0;
  }

  /* ------------------------------ admin ----------------------------- */

  /**
   * Everything the admin dashboard needs, in as few round trips as possible.
   *
   * `/health` reports uptimeSeconds of ~57 on this deployment, so a lambda is
   * recycled almost every minute. Every extra query is a fresh pool checkout
   * and an extra chance to be killed mid-flight, so the two list queries run
   * in parallel and every aggregate is computed here rather than fetched.
   *
   * `is_seed` rows are demo accounts created by scripts/seed. They are counted
   * separately and never included in revenue, because money from a fake student
   * is not money.
   */
  async adminSnapshot() {
    const [usersRes, paymentsRes, answersRes, sessionsRes, mocksRes, pinsRes, credsRes] =
      await Promise.all([
        this.pool.query('SELECT phone, name, score, streak, premium_until, is_banned, is_seed, created_at, last_answer_date FROM users'),
        this.pool.query('SELECT reference, phone, amount, status, channel, created_at, paid_at FROM payments ORDER BY created_at DESC'),
        this.pool.query(
          `SELECT phone, COUNT(*)::int AS n, MAX(created_at) AS last_at,
                  SUM(CASE WHEN correct THEN 1 ELSE 0 END)::int AS correct
             FROM answers GROUP BY phone`
        ),
        this.pool.query('SELECT phone, MAX(created_at) AS last_at FROM sessions GROUP BY phone'),
        this.pool.query('SELECT COUNT(*)::int AS n FROM mock_exams'),
        this.pool.query('SELECT reference, phone, product_id, amount, status, created_at FROM pin_orders ORDER BY created_at DESC LIMIT 200'),
        this.pool.query('SELECT phone, email FROM credentials'),
      ]);
    return {
      users: usersRes.rows,
      payments: paymentsRes.rows,
      answerStats: answersRes.rows,
      sessionStats: sessionsRes.rows,
      mockCount: mocksRes.rows[0] ? mocksRes.rows[0].n : 0,
      pinOrders: pinsRes.rows,
      credentials: credsRes.rows,
    };
  }

  /* ----------------------------- sessions --------------------------- */

  async createSession(token, phone, expiresAt) {
    await this.pool.query(
      'INSERT INTO sessions (token, phone, expires_at) VALUES ($1,$2,$3)',
      [token, phone, expiresAt]
    );
  }

  async getSession(token) {
    if (!token) return null;
    const { rows } = await this.pool.query('SELECT * FROM sessions WHERE token = $1', [token]);
    if (!rows[0]) return null;
    // expired → clean up and treat as absent, like the sqlite driver
    if (new Date(rows[0].expires_at).getTime() < Date.now()) {
      await this.pool.query('DELETE FROM sessions WHERE token = $1', [token]);
      return null;
    }
    return rows[0];
  }

  async deleteSession(token) {
    await this.pool.query('DELETE FROM sessions WHERE token = $1', [token]);
  }

  async purgeExpiredSessions() {
    await this.pool.query('DELETE FROM sessions WHERE expires_at < now()');
  }

  /* ------------------------------ mocks ----------------------------- */

  async createMockExam({ phone, subject, total }) {
    const { rows } = await this.pool.query(
      'INSERT INTO mock_exams (phone, subject, total) VALUES ($1,$2,$3) RETURNING id',
      [phone, subject, total]
    );
    return { id: Number(rows[0].id) };
  }

  async getMockExam(id) {
    const { rows } = await this.pool.query('SELECT * FROM mock_exams WHERE id = $1', [id]);
    return rows[0] || null;
  }

  async finishMockExam(id, { correct, score, durationS, review }) {
    const { rows } = await this.pool.query(
      `UPDATE mock_exams
          SET correct = $1, score = $2, duration_s = $3, finished_at = now(),
              review_json = $5
        WHERE id = $4
        RETURNING *`,
      [correct, score, durationS || null, id, review ? JSON.stringify(review) : null]
    );
    return rows[0] || this.getMockExam(id);
  }

  async mockExamsFor(phone, limit = 10) {
    const { rows } = await this.pool.query(
      'SELECT * FROM mock_exams WHERE phone = $1 ORDER BY id DESC LIMIT $2',
      [phone, limit]
    );
    return rows;
  }

  /* --------------------------- live exams --------------------------- */

  async saveLiveExam(exam) {
    await this.pool.query(
      `INSERT INTO live_exams (id, phone, subjects, questions, duration_sec, deadline_ms, created_at_ms)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO NOTHING`,
      [
        exam.id,
        exam.phone || null,
        JSON.stringify(exam.subjects || []),
        JSON.stringify(exam.questions || []),
        exam.durationSec,
        exam.deadline,
        exam.createdAt,
      ]
    );
  }

  async getLiveExam(id) {
    const { rows } = await this.pool.query('SELECT * FROM live_exams WHERE id = $1', [id]);
    return rows[0] || null;
  }

  async deleteLiveExam(id) {
    await this.pool.query('DELETE FROM live_exams WHERE id = $1', [id]);
  }

  async purgeLiveExams(olderThanMs) {
    await this.pool.query('DELETE FROM live_exams WHERE created_at_ms < $1', [olderThanMs]);
  }

  /* -------------------------- account purge ------------------------- */

  async deleteUser(phone) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM answers WHERE phone = $1', [phone]);
      await client.query('DELETE FROM mock_exams WHERE phone = $1', [phone]);
      await client.query('DELETE FROM sessions WHERE phone = $1', [phone]);
      await client.query('DELETE FROM credentials WHERE phone = $1', [phone]);
      await client.query('DELETE FROM users WHERE phone = $1', [phone]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return true;
  }

  /* ---------------------- agent / reseller programme ----------------------
   * Same method surface in every store: json, sqlite, pg. Money columns are
   * integers in KOBO everywhere — never floats. BIGSERIAL ids come back from
   * node-postgres as strings, so they are normalised to numbers on the way
   * out — the API must look identical whichever driver is behind it.
   */

  async getAgent(phone) {
    const { rows } = await this.pool.query('SELECT * FROM agents WHERE phone = $1', [
      String(phone || ''),
    ]);
    return rows[0] || null;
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
    await this.pool.query(
      `INSERT INTO agents (phone, code, status, bank_name, bank_account, bank_account_name, created_at, approved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (phone) DO UPDATE SET
         code = EXCLUDED.code, status = EXCLUDED.status,
         bank_name = EXCLUDED.bank_name, bank_account = EXCLUDED.bank_account,
         bank_account_name = EXCLUDED.bank_account_name, approved_at = EXCLUDED.approved_at`,
      [
        row.phone,
        row.code,
        row.status,
        row.bank_name,
        row.bank_account,
        row.bank_account_name,
        row.created_at,
        row.approved_at,
      ]
    );
    return this.getAgent(phone);
  }

  async listAgents() {
    const { rows } = await this.pool.query('SELECT * FROM agents ORDER BY created_at DESC');
    return rows;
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
    await this.pool.query(
      `INSERT INTO agent_sales (reference, agent_phone, code, kind, detail, phone, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (reference) DO UPDATE SET
         agent_phone = EXCLUDED.agent_phone, code = EXCLUDED.code,
         kind = EXCLUDED.kind, detail = EXCLUDED.detail, phone = EXCLUDED.phone`,
      [row.reference, row.agent_phone, row.code, row.kind, row.detail, row.phone, row.created_at]
    );
    return this.getAgentSale(reference);
  }

  async getAgentSale(reference) {
    const { rows } = await this.pool.query('SELECT * FROM agent_sales WHERE reference = $1', [
      String(reference || ''),
    ]);
    return rows[0] || null;
  }

  async listAgentSales(agentPhone) {
    const { rows } = await this.pool.query(
      'SELECT * FROM agent_sales WHERE agent_phone = $1 ORDER BY reference',
      [String(agentPhone || '')]
    );
    return rows;
  }

  async listUsersByAgentRef(code) {
    const wanted = String(code || '').trim().toUpperCase();
    if (!wanted) return [];
    const { rows } = await this.pool.query(
      'SELECT * FROM users WHERE upper(trim(agent_ref)) = $1',
      [wanted]
    );
    return rows;
  }

  /* ------------------------- customer care tickets ---------------------- */

  async ensureSupportTable() {
    if (this._supportReady) return;
    try {
      await this.pool.query(`CREATE TABLE IF NOT EXISTS support_tickets (
        id TEXT PRIMARY KEY,
        phone TEXT,
        name TEXT,
        category TEXT,
        message TEXT,
        bot_reply TEXT,
        answered BOOLEAN DEFAULT FALSE,
        status TEXT DEFAULT 'open',
        created_at TEXT,
        resolved_at TEXT,
        note TEXT
      )`);
    } catch (err) {
      // Same story as reset_tokens: the app role may not own the schema. The
      // table is created out-of-band by the database owner; if it is missing
      // the ticket save below will surface the real problem.
      console.warn('[pg] support_tickets NOT created — apply it as the database owner. Reason:', err.message);
    }
    this._supportReady = true;
  }

  async saveSupportTicket(t) {
    await this.ensureSupportTable();
    await this.pool.query(
      `INSERT INTO support_tickets (id, phone, name, category, message, bot_reply, answered, status, created_at, resolved_at, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         phone = EXCLUDED.phone, name = EXCLUDED.name, category = EXCLUDED.category,
         message = EXCLUDED.message, bot_reply = EXCLUDED.bot_reply, answered = EXCLUDED.answered,
         status = EXCLUDED.status, created_at = EXCLUDED.created_at,
         resolved_at = EXCLUDED.resolved_at, note = EXCLUDED.note`,
      [
        String(t.id),
        t.phone || null,
        t.name || null,
        t.category || 'other',
        t.message || '',
        t.bot_reply || null,
        Boolean(t.answered),
        t.status || 'open',
        t.created_at || new Date().toISOString(),
        t.resolved_at || null,
        t.note || null,
      ]
    );
    return this.getSupportTicket(t.id);
  }

  async getSupportTicket(id) {
    await this.ensureSupportTable();
    const { rows } = await this.pool.query('SELECT * FROM support_tickets WHERE id = $1', [
      String(id || ''),
    ]);
    return rows[0] || null;
  }

  async listSupportTickets(limit = 200, status = null) {
    await this.ensureSupportTable();
    const params = [];
    let sql = 'SELECT * FROM support_tickets';
    if (status) {
      params.push(String(status));
      sql += ' WHERE status = $1';
    }
    sql += ` ORDER BY created_at DESC LIMIT ${Math.min(Math.max(Number(limit) || 200, 1), 500)}`;
    const { rows } = await this.pool.query(sql, params);
    return rows;
  }

  async addAgentLedger(row) {
    const { rows } = await this.pool.query(
      `INSERT INTO agent_ledger (phone, kind, amount_kobo, ref, note)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [
        String(row.phone || ''),
        String(row.kind || 'adjustment'),
        Math.round(Number(row.amount_kobo) || 0),
        row.ref || null,
        row.note || null,
      ]
    );
    return { ...rows[0], id: Number(rows[0].id) };
  }

  async listAgentLedger(phone, limit = 50) {
    const { rows } = await this.pool.query(
      'SELECT * FROM agent_ledger WHERE phone = $1 ORDER BY id DESC LIMIT $2',
      [String(phone || ''), Math.min(Math.max(Number(limit) || 50, 1), 500)]
    );
    return rows.map((r) => ({ ...r, id: Number(r.id) }));
  }

  async sumAgentLedger(phone) {
    const { rows } = await this.pool.query(
      'SELECT COALESCE(SUM(amount_kobo), 0) AS total FROM agent_ledger WHERE phone = $1',
      [String(phone || '')]
    );
    return Number(rows[0]?.total || 0);
  }

  async hasLedgerRef(phone, ref) {
    const { rows } = await this.pool.query(
      'SELECT id FROM agent_ledger WHERE phone = $1 AND ref = $2',
      [String(phone || ''), String(ref || '')]
    );
    return rows.length > 0;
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
    await this.pool.query(
      `INSERT INTO vouchers (code, agent_phone, price_kobo, order_ref, created_at, redeemed_by, redeemed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (code) DO UPDATE SET
         agent_phone = EXCLUDED.agent_phone, price_kobo = EXCLUDED.price_kobo,
         order_ref = EXCLUDED.order_ref, redeemed_by = EXCLUDED.redeemed_by,
         redeemed_at = EXCLUDED.redeemed_at`,
      [
        row.code,
        row.agent_phone,
        Math.round(Number(row.price_kobo) || 0),
        row.order_ref,
        row.created_at,
        row.redeemed_by,
        row.redeemed_at,
      ]
    );
    return this.getVoucher(code);
  }

  async getVoucher(code) {
    const { rows } = await this.pool.query('SELECT * FROM vouchers WHERE code = $1', [
      String(code || '').toUpperCase(),
    ]);
    return rows[0] || null;
  }

  async listVouchers(agentPhone, limit = 200) {
    const { rows } = await this.pool.query(
      'SELECT * FROM vouchers WHERE agent_phone = $1 ORDER BY created_at DESC LIMIT $2',
      [String(agentPhone || ''), Math.min(Math.max(Number(limit) || 200, 1), 500)]
    );
    return rows;
  }

  async listVouchersByOrder(orderRef) {
    const { rows } = await this.pool.query('SELECT * FROM vouchers WHERE order_ref = $1', [
      String(orderRef || ''),
    ]);
    return rows;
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
      await this.pool.query(
        `UPDATE payouts SET phone = $1, amount_kobo = $2, bank_name = $3, bank_account = $4,
           bank_account_name = $5, status = $6, note = $7, decided_at = $8 WHERE id = $9`,
        [
          row.phone,
          row.amount_kobo,
          row.bank_name,
          row.bank_account,
          row.bank_account_name,
          row.status,
          row.note,
          row.decided_at,
          Number(row.id),
        ]
      );
      return this.getPayout(row.id);
    }
    const { rows } = await this.pool.query(
      `INSERT INTO payouts (phone, amount_kobo, bank_name, bank_account, bank_account_name, status, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        String(p.phone || ''),
        Math.round(Number(p.amount_kobo) || 0),
        p.bank_name || null,
        p.bank_account || null,
        p.bank_account_name || null,
        p.status || 'pending',
        p.note || null,
      ]
    );
    return { ...rows[0], id: Number(rows[0].id) };
  }

  async getPayout(id) {
    const { rows } = await this.pool.query('SELECT * FROM payouts WHERE id = $1', [Number(id)]);
    return rows[0] ? { ...rows[0], id: Number(rows[0].id) } : null;
  }

  async listPayouts(phone, limit = 100) {
    const lim = Math.min(Math.max(Number(limit) || 100, 1), 500);
    const { rows } = phone
      ? await this.pool.query(
          'SELECT * FROM payouts WHERE phone = $1 ORDER BY id DESC LIMIT $2',
          [String(phone), lim]
        )
      : await this.pool.query('SELECT * FROM payouts ORDER BY id DESC LIMIT $1', [lim]);
    return rows.map((r) => ({ ...r, id: Number(r.id) }));
  }

  async getSetting(key) {
    const { rows } = await this.pool.query('SELECT value FROM settings WHERE key = $1', [
      String(key || ''),
    ]);
    if (!rows[0]) return null;
    try {
      return JSON.parse(rows[0].value);
    } catch {
      return rows[0].value;
    }
  }

  async setSetting(key, value) {
    await this.pool.query(
      `INSERT INTO settings (key, value) VALUES ($1,$2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [String(key || ''), JSON.stringify(value)]
    );
    return value;
  }

  /* -------------------------- leaderboard -------------------------- */

  async leaderboard(limit = 10) {
    const { rows } = await this.pool.query(
      `SELECT phone, name, score, streak, longest_streak, last_answer_date,
              subjects, premium_until FROM users
       WHERE score > 0 AND is_banned = FALSE
       ORDER BY score DESC, streak DESC, created_at ASC LIMIT $1`,
      [limit]
    );
    return rows.map((r) => this._mapUser(r));
  }

  async rankOf(phone) {
    const { rows } = await this.pool.query(
      `SELECT COUNT(*)::int AS ahead FROM users
       WHERE score > (SELECT COALESCE(score, 0) FROM users WHERE phone = $1)
         AND score > 0 AND is_banned = FALSE`,
      [phone]
    );
    const total = await this.pool.query(
      'SELECT COUNT(*)::int AS n FROM users WHERE score > 0 AND is_banned = FALSE'
    );
    return rows[0]
      ? { rank: rows[0].ahead + 1, totalPlayers: total.rows[0].n }
      : { rank: null, totalPlayers: total.rows[0].n };
  }
}

module.exports = PgStore;
