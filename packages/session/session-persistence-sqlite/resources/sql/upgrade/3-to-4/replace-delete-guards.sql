-- Adds the controlled whole-Session reclamation path to a version 3 database in place: the delete marker table and the
-- two guards that let a delete drop storage no surviving Session references while every ordinary write stays refused.

CREATE TABLE session_deletions (
  session_id TEXT PRIMARY KEY,
  head_segment_id INTEGER NOT NULL
) STRICT;

DROP TRIGGER IF EXISTS paths_no_delete;
CREATE TRIGGER paths_no_delete BEFORE DELETE ON segment_paths
WHEN NOT EXISTS (SELECT 1 FROM session_deletions d WHERE d.head_segment_id = OLD.segment_id)
BEGIN SELECT RAISE(ABORT, 'segment ancestry is immutable'); END;

DROP TRIGGER IF EXISTS events_no_delete;
CREATE TRIGGER events_no_delete BEFORE DELETE ON events
WHEN NOT EXISTS (SELECT 1 FROM session_deletions)
  OR EXISTS (SELECT 1 FROM sessions s JOIN segment_paths p ON p.segment_id = s.head_segment_id
    WHERE p.member_id = OLD.segment_id)
BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
