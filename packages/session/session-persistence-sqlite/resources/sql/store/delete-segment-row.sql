-- Removes one Segment row being reclaimed; callers delete children before parents.
-- Binds: segment_id.
DELETE FROM segments WHERE segment_id = ?;
