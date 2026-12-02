-- Every table of a database, to check that version 3 holds the event-row and cold tables before upgrading.
SELECT name FROM sqlite_schema WHERE type = 'table';
