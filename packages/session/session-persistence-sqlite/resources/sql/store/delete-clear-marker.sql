-- Clears the in-progress marker after a Session's storage is reclaimed.
-- Binds: session_id.
DELETE FROM session_deletions WHERE session_id = ?;
