BEGIN;

CREATE TABLE IF NOT EXISTS exercises (
  id CHAR(64) PRIMARY KEY,
  slot SMALLINT DEFAULT NULL,
  text TEXT NOT NULL CHECK (length(btrim(text)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '1 hour'),
  CONSTRAINT exercises_slot_only_one_check CHECK (slot IS NULL OR slot = 1)
);

-- Upgrade older installations without removing exercise rows.
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS slot SMALLINT;
ALTER TABLE exercises ALTER COLUMN slot DROP NOT NULL;
ALTER TABLE exercises ALTER COLUMN slot DROP DEFAULT;

-- Normalize unexpected legacy values without removing their exercise rows.
UPDATE exercises SET slot = NULL WHERE slot IS DISTINCT FROM 1;

-- If earlier inserts left duplicate active slots, keep the newest one active.
WITH ranked_active AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at DESC, id DESC) AS position
  FROM exercises
  WHERE slot = 1
)
UPDATE exercises AS exercise
SET slot = NULL
FROM ranked_active
WHERE exercise.id = ranked_active.id
  AND ranked_active.position > 1;

-- On a legacy table with no active slot yet, activate its newest existing row.
UPDATE exercises
SET slot = 1
WHERE id = (
  SELECT id FROM exercises ORDER BY created_at DESC, id DESC LIMIT 1
)
AND NOT EXISTS (SELECT 1 FROM exercises WHERE slot = 1);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'exercises_slot_only_one_check'
      AND conrelid = 'exercises'::regclass
  ) THEN
    ALTER TABLE exercises
      ADD CONSTRAINT exercises_slot_only_one_check CHECK (slot IS NULL OR slot = 1);
  END IF;
END $$;

-- PostgreSQL allows multiple NULLs in a UNIQUE index, but only one slot = 1.
CREATE UNIQUE INDEX IF NOT EXISTS exercises_single_active_idx ON exercises (slot);
CREATE INDEX IF NOT EXISTS exercises_expires_at_idx ON exercises (expires_at);

COMMIT;
