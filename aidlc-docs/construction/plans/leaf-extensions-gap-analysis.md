# U12 leaf extensions — Gap Analysis (no delta)

## Question

Which of agnes's small portable extensions (`approval-policy`, `privacy`, `hooks-runner`, `fs-checkpoint`, `artifacts-local` GC anchor proof, `history-index` owner refusal) fill a real DSH gap?

## Finding per extension

### approval-policy (tiers + auto-review) — covered

- DSH already separates the knobs: `dsh-user-approval` owns `ApprovalPolicy` (`ask` | `never`) with runtime validation and notices; `dsh-permission-presets` bundles sandbox mode with approval policy as named user-facing presets, including the Auto review integration's current-session-only preset.
- The agnes auto-review decorator (model-mediated tool-call review with risk levels and a JCS-hash scope binding) maps onto `permission-presets`' Auto review integration; porting the agnes prompt/instruction text would duplicate an owned surface.
- The agnes delegated-approval machinery (`core/src/child/approval.ts`) is bound to the agnes parent/child session tree and `core-child-control` store; DSH subagents do not delegate approvals across a session tree.

### privacy (consent tiers + egress gates) — covered, one deliberate gap

- Consent-tier semantics: DSH treats telemetry as opt-in with consumers owning authorization and redaction (`dsh-otel` summary: "Mounting alone ... sends nothing. Business consumers own authorization, redaction, field selection"). `dsh-session-telemetry-redaction` owns the redaction rules that agnes's `ANON` tier applies.
- Egress receipt chain (SHA-256 chain over sent bytes, recorded after send, `EgressCommitError` for a sent-but-unrecorded receipt): DSH has no outbound content-upload path in the migrated scope — there is no trajectory upload to gate. The agnes design depends on `eventLog.append('egress', ...)`; the DSH equivalent would need a new session event, which the model-visible ⟺ logged rule requires. Deferred until the user's enterprise harness adds an upload path; the pattern is recorded here as the design reference.

### hooks-runner — covered

- `dsh-hook-protocol` + `dsh-hooks-claude-code`/`dsh-hooks-codex` already run command hooks through `ctx.shell` with credential scrub, process-group cancellation, and timeout machinery, and normalize `permissionDecision` to `allow`/`deny`/`ask`.
- Agnes's HTTP hook transport and per-invocation workspace sandbox proxy are agnes-host architecture (daemon IPC, `WORKSPACE_HOOK_SANDBOX` symbol authority); DSH deliberately parses-and-skips non-command hook types. No gap.

### fs-checkpoint (shadow-git checkpoint/rollback) — covered in part, deferred by ownership

- `dsh-workspace-changes` already snapshots git working trees, tree diffs, and numstat through the subprocess capability.
- The agnes shadow-git store (per-turn snapshots, 20 protected turns, 500 MiB workspace cap, serial per-workspace queue) is a durability product feature, not an enterprise governance feature; `session-snapshot` test support owns recorded-session capture. Rollback-on-turn is out of the enterprise scope the user chose.

### artifacts-local (GC anchor proof) — covered

- DSH has no content-addressed artifact store to collect: attachments live in the session storage domain and spill files retain whole-stream recovery artifacts until external cleanup (`spill-local` sweeps only its own exact-shaped roots).
- Agnes's GC proves ledger anchors unchanged under a deletion lock before each unlink. DSH's equivalent guarantee is the SQLite `events_no_update`/`events_no_delete` append-only triggers (now fenced by `scripts/verify-log-append-only.ts`) plus the sidecar seal from U9. The agnes host-requirement list (fd-relative no-follow unlinks, dev/ino identity binding) is native-addon work with no DSH consumer.

### history-index owner refusal — covered

- Agnes refuses cross-principal history reads (`DENIED`/`NOT_FOUND`, self visible, principals per session row). DSH already enforces this through `dsh-api-remote-access`: `session/list` and `session/search` filter every row through `ctx.remoteAccess.allows({ kind: 'session', id })`, and `dsh-principals-remote-access` connects `governedActions` to principals decisions. The read model (`dsh-session-query` + SQLite FTS5) keeps a separate derived database, as agnes does.

## Decision

No code delta for U12. Every extension is either already covered by an owned DSH surface or is out of the enterprise scope the user chose. The one deliberate deferral — the egress receipt chain — is recorded above as the design reference for when the user's enterprise harness adds a content-upload path.

This document is the deliverable, so a future comparison does not repeat the survey.
