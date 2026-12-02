-- Removes the Session row itself, leaving its segments for the reclamation walk below.
-- Binds: session_id.
DELETE FROM sessions WHERE session_id = ?;
