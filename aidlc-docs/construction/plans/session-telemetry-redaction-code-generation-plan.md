# Code Generation Plan: U4 observability delta

Unit: `packages/enterprise/session-telemetry-redaction`. Requirement FR-4.

## Gap analysis against agnes `observability`
- DSH `telemetry/otel` already exports queues, retries, and batching. `session-telemetry` ships the `session-telemetry/record` waterfall with **no rules**, so exports leave exactly as captured.
- agnes metrics aggregation, trace correlation, and the diagnostic journal are skipped: DSH records no metrics or traces, and the session log is the audit source.
- **Ported**: the `metadata|content` redaction modes with bounded content and private roots, built on U1 `dsh-error-sanitization`.

## Steps
- [x] 1. Package with `Config` (mode, secrets, pii, paths, custom, maxStringLength) and a `prepend` listener that transforms `next()`'s result into a new record, keeping `sourceEvent`, `channel`, `time`, `severity`.
- [x] 2. Invalid custom pattern fails at load (`SESSION_TELEMETRY_REDACTION_INVALID_RULE`), so no record is exported unredacted.
- [x] 3. Tests with 100% coverage, including an end-to-end capture through `SessionTelemetryCoordinator` that checks the canonical log keeps the original text.
- [x] 4. READMEs (en + zh + i18n record), locale JSONs, enterprise group README rows.
- [x] 5. Registration: `tsconfig.host.json`, path map, product policy, model-experience list; regenerate catalogs.
- [x] 6. Run vitest coverage, tsc, oxlint, `doc-sync` (only the known symlink EPERM spec fails).

## Notes
- Redaction runs before truncation so a secret cannot survive by straddling the limit.
- The listener is `prepend` so load order cannot put another listener outside it. No Session event is needed: the exported copy is not model-visible.
