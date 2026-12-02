-- Removes cold archive locators for the Segments a Session's head reaches, once their archive files are queued for
-- removal. Binds: head segment_id.
DELETE FROM cold_segments
WHERE segment_id IN (SELECT member_id FROM segment_paths WHERE segment_id = ?);
