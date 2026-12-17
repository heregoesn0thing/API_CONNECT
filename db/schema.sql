CREATE TABLE IF NOT EXISTS exercises (
  id CHAR(64) PRIMARY KEY,
  slot SMALLINT NOT NULL DEFAULT 1,
  text TEXT NOT NULL CHECK (length(btrim(text)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '1 hour'),
  CONSTRAINT exercises_slot_only_one_check CHECK (slot = 1)
);

-- Migrate an existing table and retain only its most recently created exercise.
ALTER TABLE exercises ADD COLUMN IF NOT EXISTS slot SMALLINT;
DELETE FROM exercises
WHERE id <> (SELECT id FROM exercises ORDER BY created_at DESC, id DESC LIMIT 1);
UPDATE exercises SET slot = 1 WHERE slot IS DISTINCT FROM 1;
ALTER TABLE exercises ALTER COLUMN slot SET DEFAULT 1;
ALTER TABLE exercises ALTER COLUMN slot SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'exercises_slot_only_one_check'
      AND conrelid = 'exercises'::regclass
  ) THEN
    ALTER TABLE exercises
      ADD CONSTRAINT exercises_slot_only_one_check CHECK (slot = 1);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS exercises_single_active_idx ON exercises (slot);
CREATE INDEX IF NOT EXISTS exercises_expires_at_idx ON exercises (expires_at);
