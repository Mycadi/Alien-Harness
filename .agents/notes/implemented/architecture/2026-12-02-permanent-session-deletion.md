# Agent Note: Permanent Session deletion

Status: implemented

English | [中文](2026-12-02-permanent-session-deletion.zh.md)

## Problem

The Workspace session menu could hide a Session (archive) but never remove one. Users asked for a 「删除会话」 entry that erases a Session for good. The harness, however, was built so a Session's stored log is append-only: `docs/architecture.md` said committed generations are never deleted, the SQLite store guarded `events` and `segment_paths` with `ABORT` triggers, and the design note that introduced those tables recorded "Sessions still cannot be deleted". A real delete therefore had to cross three seams at once: `SessionPersistence`, both shipped backends, and the Workspace projection.

## Decision

`SessionPersistence` gains a concrete `delete(id, options)` with a default that throws `SessionDeleteUnsupportedError`, so a third-party backend that never overrode it refuses loudly instead of pretending to delete. Its contract is irreversible removal of everything the backend keeps for one Session; an absent id resolves `false` (idempotent); an active write handle throws `SessionAlreadyOwnedError`, because the caller must release the Session's Agent first. A Session shared through a fork keeps its inherited prefix readable for every surviving sibling.

- **JSONL.** `delete` takes the session directory's kernel write lease, `rm`s the directory (every generation plus `session.lock`), and drops the process caches (`coldLogMemo`, `migrationPreparations`, listing headers). No tombstone remains, so the id is free to create again.
- **SQLite.** Schema version 4 adds a `session_deletions` marker table and relaxes the two `ABORT` triggers: `events_no_delete` admits a row only while a delete is in progress *and* no surviving Session's `segment_paths` still reaches its Segment; `paths_no_delete` admits a path row only for the head being reclaimed. One `IMMEDIATE` transaction writes the marker, deletes the Session row (so its own paths stop protecting its Segments), reads the Segments no sibling shares, deletes their derived rows, events, path rows and Segment rows children-first, and clears the marker. Cold archive files are removed after commit. Every ordinary `DELETE` outside that transaction stays refused.
- **Workspace.** `WorkspaceRegistry.forgetSession(id)` drops the id from the archived and pinned sets and detaches it from every account, emitting ordinary domain changes so the follow stream resyncs.

On the Host, `session/delete` releases the Agent this controller owns (retaining the `AgentHandle.disposer` that used to be discarded), calls `persistence.delete`, then `workspaceRegistry.forgetSession`. Running work stops through the Agent teardown, so the caller asks only whether to delete. A subagent's child is refused; an absent id resolves `deleted: false`. The Web row menu adds the entry below Archive behind a confirmation dialog, and the live removal broadcast or a list refresh drops the row.

## Alternatives considered

- **Tombstone instead of removal.** Marking a Session deleted while keeping its log would not satisfy "cannot be recovered"; the bytes would still exist and a future reader could surface them.
- **Reclaim the whole SQLite file.** Dropping and recreating the database would erase every Session, not one; the schema-version guard exists so a single Session's rows can go without rewriting the store.
- **Delete in the Client only.** Hiding the row Client-side leaves the stored log, so a reload or another Client would show it again.

## Consequences

Deletion is local to the Host that stores the Session: this repository has no account-side Session sync. Removing the SQLite trigger exception would require a new schema version; the v4 upgrade step only adds the marker table and swaps the two guards, so a version 3 database upgrades in place without rewriting rows. The derived tables lose the deleted Segments' rows and are refilled only if a rebuild is ever requested — they are rebuildable from events and never authoritative.

## Related

- [Handle-based session persistence](2026-08-27-handle-based-session-persistence.md) defines the service this verb extends.
- [SQLite event rows with derived tables](2026-11-25-sqlite-event-rows-and-derived-tables.md) introduced the append-only triggers and the "cannot be deleted" note this decision supersedes.
