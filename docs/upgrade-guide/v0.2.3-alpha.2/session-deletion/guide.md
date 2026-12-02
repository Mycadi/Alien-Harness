---
kind: upgrade-guide
description: "Sessions can now be permanently deleted, through a new SessionPersistence.delete method and a session/delete Remote verb."
---

# Permanent Session deletion

English | [中文](guide.zh.md)

## Change

In 0.2.3-alpha.2, a Session can be deleted for good from the Workspace session menu. Before upgrading, a stored Session could only be archived; its log was append-only and no API removed it. After upgrading, `SessionPersistence.delete(id, options?)` erases one Session's storage, and the Host exposes it as the `session/delete` Remote verb. The JSONL and SQLite backends both implement it; the SQLite trigger guards admit a delete only for storage no surviving fork references, and the schema upgrades to version 4 in place. `session/delete` releases the Session's Agent, which stops any running work, before it removes the storage.

## Migration

1. A third-party `SessionPersistence` backend that stores Sessions must override `delete`. The inherited default throws `SessionDeleteUnsupportedError`, so a backend that does not override it refuses the deletion rather than reporting success.
2. A Client that calls the new verb receives `session/delete-refused` for a subagent's child Session, `session/writer-held` while another owner holds the write handle, and `session/delete-unsupported` when the composed backend implements no removal. An absent identity resolves `{ deleted: false }`.
3. A SQLite deployment upgrades its database to schema version 4 on the next open. Back up the database first: the step adds the `session_deletions` marker table and replaces the `events_no_delete` and `paths_no_delete` triggers, and a failed step leaves the database unchanged.
