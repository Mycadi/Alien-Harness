-- Removes every event row of one Segment being reclaimed; the delete guard admits it when no Session still reaches it.
-- Binds: segment_id.
DELETE FROM events WHERE segment_id = ?;
