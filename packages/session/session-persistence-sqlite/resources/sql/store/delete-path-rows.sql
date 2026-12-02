-- Removes the path rows that belong to a head Segment being reclaimed; the guard admits them through its marker.
-- Binds: head segment_id.
DELETE FROM segment_paths WHERE segment_id = ?;
