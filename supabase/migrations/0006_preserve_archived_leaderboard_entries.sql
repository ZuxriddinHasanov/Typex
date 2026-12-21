-- Preserve historical archived leaderboard entries even when live leaderboards recalculate
ALTER TABLE leaderboard_entries
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

-- Mark any orphaned entries (from earlier inactive-user cleanups) as archived
UPDATE leaderboard_entries l
SET is_archived = true
WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.uid = l.uid);
