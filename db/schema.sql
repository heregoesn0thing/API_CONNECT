CREATE TABLE IF NOT EXISTS exercises (
  id CHAR(64) PRIMARY KEY,
  text TEXT NOT NULL CHECK (length(btrim(text)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '1 hour')
);

CREATE INDEX IF NOT EXISTS exercises_expires_at_idx ON exercises (expires_at);
