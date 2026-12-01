# U9 session-integrity — Code Generation Plan

## Goal

Port the agnes-harness ledger integrity chain (design only; the agnes reducer, SQLite row schema, and ledger query path are not ported) to DSH as a sidecar seal over the existing session log.

## Steps

- [x] `src/chain.ts`: canonical JSON (sorted keys, `undefined` dropped), SHA-256 link bound to session id, previous link, and one event; `extendChain` refuses a `seq` gap.
- [x] `src/schema.ts`: `session_integrity` storage domain v1, `seals` table keyed by session id, validated by a zod schema.
- [x] `src/error.ts`: `SessionIntegrityError` with `SESSION_INTEGRITY_MISMATCH | _TRUNCATED | _SEQUENCE`.
- [x] `src/index.ts`: `SessionIntegrity` Service (`ctx.sessionIntegrity`) with `seal`, `verify`, per-session serial queue, and a `session/flush` listener that flushes persistence first; failure logs a warning and keeps the prior seal.
- [x] `Config`: `sealOnFlush` (default true), `pageSize` (1–5000, default 500).
- [x] Tests: `tests/integrity.spec.ts` with a fake read-handle persistence and real Storage/JsonStorage/Domains; covers chain primitives, empty session, incremental sealing, truncation, gaps, tampering, restart persistence, flush listener success/failure, and `sealOnFlush: false`.
- [x] README.md / README.zh.md / README.i18n.yaml with limitations (not a defense against a writer of both stores, post-flush events unsealed, `verify` linear).
- [x] Registrations: `tsconfig.host.json`, `product-package-policy.ts`, `verify-package-readme-model-experience.ts`, enterprise README rows, `gen-tsconfig-paths`, `pnpm install`, `gen-config-catalog`, `gen-plugin-packages`, `gen-cordis-catalog` (`SERVICE_PAGE` → `persistence.md`, `linkedTypePages` for `SealResult`/`VerifyResult`), `gen-doc-graphs` (`SERVICE_ROLES`), `gen-persistence-catalog`, bilingual capability-seams tables.

## Deferred from U11 (now done)

- [x] `scripts/verify-log-append-only.ts` + spec: fences the SQLite backend's current SQL and the JSONL backend's source against rewriting the `events` table or shrinking log files, and requires the `events_no_update`/`events_no_delete` triggers in the newest schema. Wired into `run-gates` as `log-append-only`.

## Decisions

- Sidecar seal, not a session-format change: no `SESSION_FORMAT_VERSION` bump; the seal is one record per session in its own domain.
- `seal` is incremental (reads only the last sealed event for truncation, then new events); `verify` re-reads the whole log.
- The domain name uses an underscore (`session_integrity`); the storage-domain validator rejects hyphens.
