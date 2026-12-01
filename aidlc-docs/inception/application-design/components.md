# Application Design: Components

New group `packages/enterprise/` (README en/zh, row in `packages/README.md`). Names follow `@deepseek-ai/dsh-<name>`. Roles follow the capability-seam rule (Service Definition / Provider / Consumer).

| Component | Group | Type | Purpose | Source of ideas (agnes) |
|---|---|---|---|---|
| `error-sanitization` | util | Library | Redaction waterfall for secrets, PII, paths; worker error-frame sanitizer | `packages/error-sanitization` |
| `json-boundary` | util | Library | Validators for hostile JSON, model/tool JSON, image payloads | `packages/protocol-validation` |
| `principals` | enterprise | Service Definition | `ctx.principals`: principal kinds, org/department hierarchy, authorize/scope/mask decisions | `authz.json`, `PrincipalsSeam` |
| `principals-local` | enterprise | Provider | File-backed policy store for `principals` (real decisions, not allow-all) | new; `principals-local` was allow-all |
| `principals-remote-access` | enterprise | Consumer | Registers per-principal-kind policies on `ctx.remoteAccess`; emits decision Session events | new |
| `observability-export` | enterprise | Provider delta | Bounded queue, redaction modes, non-interference on collector failure, over `telemetry/otel` | `packages/observability` |
| `deployment-policy` | enterprise | Library plus Config | Operator-owned grant ceiling | `daemon-surfaces/.../deployment-policy.ts` |
| `resource-governance` | enterprise | Definition plus Consumer | Allowlist and schema refusal for MCP/skills; OAuth state sealer and epoch authorizer; hooks into `mcp/mcp-manager` and `skill` | `resource-control-contracts`, `oauth-state.ts`, `mcp-oauth-*` |
| `governance-store` | enterprise | Provider | Per-profile serial journals, atomic snapshots, trust state machine | `resource-control-store` |
| `package-signing` | enterprise | Consumer of `boot/plugin-manager` | Catalog signature verification, host grants, audit records | `package-manager` |
| `session-integrity` | enterprise | Consumer of `session` | Hash-chain verification over Session events | `core-ledger/src/log/integrity.ts` |
| `process-hardening` | enterprise or patch to `subprocess` | Delta | Missing cancellation/reaping/limit behavior, decided by gap analysis | `package-isolation` |
| `guard ratchets` | repo `scripts/` | Gates | Invariant fences and budget comparison | `tools/guards` |
| leaf extensions | enterprise | Plugins | approval tiers, privacy egress, hooks-runner, fs-checkpoint, artifact GC, owner refusal | `base/extensions/*`, `history-index` |

Text-only dependency order: error-sanitization and json-boundary have no enterprise dependencies; principals depends on json-boundary; principals-local and principals-remote-access depend on principals; resource-governance depends on principals, json-boundary, error-sanitization; governance-store depends on resource-governance contracts; package-signing depends on governance-store and deployment-policy; session-integrity depends on error-sanitization only.
