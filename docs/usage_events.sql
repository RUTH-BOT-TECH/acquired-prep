-- Run this in Supabase → SQL Editor → New query → Run
CREATE TABLE IF NOT EXISTS usage_events (
  id           BIGSERIAL PRIMARY KEY,
  phone        TEXT NOT NULL,
  kind         TEXT NOT NULL,
  question_id  TEXT,
  used_on      TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS usage_events_day_idx ON usage_events (phone, used_on);
GRANT SELECT, INSERT, UPDATE, DELETE ON usage_events TO acquired_app;
GRANT USAGE, SELECT ON SEQUENCE usage_events_id_seq TO acquired_app;
