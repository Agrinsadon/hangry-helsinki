-- schema.sql
-- The high score table. Safe to run more than once.

CREATE TABLE IF NOT EXISTS scores (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT        NOT NULL CHECK (char_length(name) BETWEEN 1 AND 20),
  score      INTEGER     NOT NULL CHECK (score >= 0),
  difficulty TEXT        NOT NULL CHECK (difficulty IN ('easy', 'normal', 'hard')),
  date       TIMESTAMPTZ NOT NULL DEFAULT now()   -- filled in by the database
);

-- Matches the top ten query, so it stays fast as the table grows.
CREATE INDEX IF NOT EXISTS scores_top_idx ON scores (difficulty, score DESC, date);
