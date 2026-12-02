-- Records the head Segment of a Session whose permanent removal is in progress; the delete guards read it.
-- Binds: session_id, head segment_id.
INSERT INTO session_deletions (session_id, head_segment_id) VALUES (?, ?);
