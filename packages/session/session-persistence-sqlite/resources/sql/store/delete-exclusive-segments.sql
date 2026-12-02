-- Lists the Segments one head reaches that no surviving Session shares, children before parents (descending id, which
-- follows insertion order) so foreign keys stay satisfied during reclamation.
-- Binds: head segment_id.
SELECT s.segment_id FROM segment_paths p
JOIN segments s ON s.segment_id = p.member_id
WHERE p.segment_id = ?
  AND NOT EXISTS (SELECT 1 FROM sessions x JOIN segment_paths q ON q.segment_id = x.head_segment_id
    WHERE q.member_id = p.member_id)
ORDER BY s.segment_id DESC;
