-- ============================================
-- FALGOUT FISHING APP — SUPABASE SCHEMA v2
-- ============================================
-- Run this entire script in Supabase SQL Editor
-- (Project → SQL Editor → New Query → paste → Run)
--
-- Safe to run multiple times — uses IF NOT EXISTS / DROP IF EXISTS
-- If you already ran v1, this script adds the polls, poll_votes,
-- and messages tables without touching catches.
-- ============================================

-- ============ CATCHES TABLE ============
CREATE TABLE IF NOT EXISTS catches (
  id BIGSERIAL PRIMARY KEY,
  angler TEXT NOT NULL,
  species TEXT NOT NULL,
  length NUMERIC,
  location TEXT,
  lure TEXT,
  notes TEXT,
  photo TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS catches_timestamp_idx ON catches (timestamp DESC);
ALTER TABLE catches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can read catches" ON catches;
CREATE POLICY "anyone can read catches" ON catches FOR SELECT USING (true);

DROP POLICY IF EXISTS "anyone can insert catches" ON catches;
CREATE POLICY "anyone can insert catches" ON catches FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "anyone can delete catches" ON catches;
CREATE POLICY "anyone can delete catches" ON catches FOR DELETE USING (true);


-- ============ POLLS TABLE ============
CREATE TABLE IF NOT EXISTS polls (
  id BIGSERIAL PRIMARY KEY,
  question TEXT NOT NULL,
  options JSONB NOT NULL,            -- array of strings: ["Option A", "Option B"]
  created_by TEXT NOT NULL,
  closed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS polls_created_at_idx ON polls (created_at DESC);
ALTER TABLE polls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can read polls" ON polls;
CREATE POLICY "anyone can read polls" ON polls FOR SELECT USING (true);

DROP POLICY IF EXISTS "anyone can insert polls" ON polls;
CREATE POLICY "anyone can insert polls" ON polls FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "anyone can update polls" ON polls;
CREATE POLICY "anyone can update polls" ON polls FOR UPDATE USING (true);

DROP POLICY IF EXISTS "anyone can delete polls" ON polls;
CREATE POLICY "anyone can delete polls" ON polls FOR DELETE USING (true);


-- ============ POLL VOTES TABLE ============
CREATE TABLE IF NOT EXISTS poll_votes (
  id BIGSERIAL PRIMARY KEY,
  poll_id BIGINT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  voter TEXT NOT NULL,
  option_index INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (poll_id, voter)            -- one vote per person per poll
);
CREATE INDEX IF NOT EXISTS poll_votes_poll_idx ON poll_votes (poll_id);
ALTER TABLE poll_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can read votes" ON poll_votes;
CREATE POLICY "anyone can read votes" ON poll_votes FOR SELECT USING (true);

DROP POLICY IF EXISTS "anyone can insert votes" ON poll_votes;
CREATE POLICY "anyone can insert votes" ON poll_votes FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "anyone can update votes" ON poll_votes;
CREATE POLICY "anyone can update votes" ON poll_votes FOR UPDATE USING (true);


-- ============ MESSAGES TABLE ============
CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS messages_created_at_idx ON messages (created_at DESC);
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can read messages" ON messages;
CREATE POLICY "anyone can read messages" ON messages FOR SELECT USING (true);

DROP POLICY IF EXISTS "anyone can insert messages" ON messages;
CREATE POLICY "anyone can insert messages" ON messages FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "anyone can delete messages" ON messages;
CREATE POLICY "anyone can delete messages" ON messages FOR DELETE USING (true);


-- ============ ENABLE REAL-TIME ============
-- Add all four tables to the realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'catches'
  ) THEN ALTER PUBLICATION supabase_realtime ADD TABLE catches; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'polls'
  ) THEN ALTER PUBLICATION supabase_realtime ADD TABLE polls; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'poll_votes'
  ) THEN ALTER PUBLICATION supabase_realtime ADD TABLE poll_votes; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'messages'
  ) THEN ALTER PUBLICATION supabase_realtime ADD TABLE messages; END IF;
END $$;

-- ============================================
-- DONE! Verify with:
--   SELECT * FROM catches; SELECT * FROM polls;
--   SELECT * FROM poll_votes; SELECT * FROM messages;
-- All should return zero rows but with proper columns.
-- ============================================
