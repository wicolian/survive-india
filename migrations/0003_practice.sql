-- A right try still counts every time. Days count only once since the last slip.
-- Older tries have no date. Leave them undated rather than inventing a day.
ALTER TABLE slips ADD COLUMN right_at INTEGER;
ALTER TABLE slips ADD COLUMN right_days INTEGER NOT NULL DEFAULT 0;
ALTER TABLE slips ADD COLUMN sentences INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN skipped_day INTEGER;
