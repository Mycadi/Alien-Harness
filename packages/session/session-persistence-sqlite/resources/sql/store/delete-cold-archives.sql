-- Collects the archive file names of the Segments a Session's head reaches.
-- Binds: head segment_id.
SELECT c.archive FROM cold_segments c
WHERE c.segment_id IN (SELECT member_id FROM segment_paths WHERE segment_id = ?);
