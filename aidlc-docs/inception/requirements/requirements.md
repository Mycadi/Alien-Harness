# Requirements: Port well-built agnes-harness governance features into deepseek-harness

## Intent Analysis
- **User request**: "把D:\code\agnes-harness项目内企业级功能全部迁移到当前项目内" refined to "你认为D:\code\agnes-harness 做得好的功能迁移到项目中"; the user plans secondary development of their own enterprise harness on this base.
- **Request type**: Migration plus new feature (capability seams).
- **Scope**: System-wide, cross-repo (source is read-only).
- **Complexity**: Complex. Different kernel architectures (agnes daemon/Host/Core vs DSH all-plugin Cordis), repo-wide gates, two licenses.
- **Depth**: Standard (decisions were delegated by the user; see `requirement-verification-questions.md`).
- **Evidence**: `reverse-engineering/source-agnes-enterprise-inventory.md`, `source-agnes-quality-assessment.md`, `architecture.md` section "Enterprise Plug-in Seams".

## Key facts shaping the requirements
- agnes has no packaged "enterprise" product; its enterprise value is a governance control plane whose RBAC seam (`authz.json`, `PrincipalsSeam`) is contract-only.
- DSH already has single-user primitives for authn, remote-access authz, approval, credentials, OTel, MCP OAuth and plugin-manager; it lacks multi-principal policy, centrally governed resource allowlists, redaction library, tamper-evident session log, and supply-chain signing.
- Only the shortlist items 1-4 and 11 are free of agnes runtime coupling; the rest need re-implementation on DSH seams.

## Functional Requirements
FR-1. **error-sanitization** (util group): secret, PII and path redaction waterfall plus worker error-frame sanitizer, usable by any package.
FR-2. **JSON boundary validation** (util group): hostile-input validators for JSON data, model/tool JSON and image payloads, expressed with DSH's schema library.
FR-3. **Principals/authz seam** (enterprise group): Service Definition for principals and authorization decisions derived from agnes `authz.json` (org, department, row scope, field mask), a local file-backed Provider, and a Consumer bridge registering policies on `ctx.remoteAccess`. Every decision that reaches a model request is a Session event.
FR-4. **Observability delta** (enterprise group): bounded export queue, `metadata|content` redaction modes, and "collector failure never changes execution" on top of existing `telemetry/otel`; port only what `telemetry/otel` lacks, determined by gap analysis.
FR-5. **Deployment-policy ceiling** (enterprise group): operator-owned grant ceiling that refuses self-authorization from the customer deployment directory; fail-closed, config from `cordis.yml`.
FR-6. **Resource governance** (enterprise group): schema-level refusal rules for MCP and skill definitions (no shell executables, no credentials in URLs, no `LD_PRELOAD`-class env), an approved-resources allowlist enforced in `mcp/mcp-manager` and skill loading, HMAC replay-protected OAuth state, and per-request re-read with epoch fail-closed authorization.
FR-7. **Durable governance journals** (enterprise group): serial per-profile transactions, atomic snapshot writes, Skill/MCP trust state machine; stored through DSH `storage`/`fs`.
FR-8. **Package signing and grants** (enterprise group): signed catalog verification (Sigstore/Ed25519), host grants, audit records, generation-archive verification layered on `boot/plugin-manager`.
FR-9. **Session-log integrity** (enterprise group): JCS plus SHA-256 hash chain with constant-time verification over DSH Session events; adheres to `SESSION_FORMAT_VERSION` rules.
FR-10. **Process isolation hardening** (enterprise group): compare agnes `package-isolation` against `subprocess`/`sandbox`; port missing process-group cancellation, output limits and abort-race fixes.
FR-11. **Guard ratchets** (repo `scripts/`): single-decision-site fence, append-only-ledger fence, protected-branch budget comparison, secret scan, missing history fails closed.
FR-12. **Small extensions** (enterprise group, each gated by gap analysis): approval policy tiers, privacy/egress consent, hooks-runner, fs-checkpoint, artifact GC anchor proof, history-index owner refusal.

## Non-Functional Requirements
NFR-1. Fail closed on missing or malformed policy; typed `HarnessError` failures; visible reports of unknown outcomes (`AGENTS.md` error handling).
NFR-2. Registrations are `ctx.effect()`/`ctx.on()` disposers; waterfall listeners call `next()`; no changes to `agent-loop` unless `docs/architecture.md` is updated.
NFR-3. Tunables are validated `Config` fields in `cordis.yml`; no hardcoded `DEFAULT_*` tunables.
NFR-4. Strict TypeScript, no new `as unknown`, JSDoc on all exports, branded opaque ids.
NFR-5. Per-file 100% coverage on `packages/*/*/src`; snapshot tests for model- or user-visible output; TypeScript and Python SDK expected outputs updated when session events change.
NFR-6. Bilingual README (en and zh) and `README.i18n.yaml` per package and per new group; one-line-per-paragraph docs per `docs/AGENTS.md`.
NFR-7. Licensing: agnes is Apache-2.0 (some packages Apache-2.0 AND MIT). Verbatim files carry their notices, a "changed from agnes-harness" note, and entries in `THIRD_PARTY_NOTICES.md`.
NFR-8. Session persistence: any new durable format or event follows `docs/session-format-status.md`; SQLite uses monotonic `SCHEMA_VERSION`.
NFR-9. Breaking externally visible changes are recorded in an upgrade guide.

## Out of Scope
Do-not-migrate list from the quality assessment: superagent, loop-jev/loop-default, judgment, core-child-control, mcp-resources, web-admin and daemon-admin as code, agnes daemon/Host/Core kernels, IM bridges, cloud broker code. An IdP-backed (SSO/OIDC/SAML) principals provider and enterprise admin UI are left to the user's own work.

## Constraints and risks
- Local toolchain mismatch (Node 22.14.0, pnpm 9.15.9, no `node_modules`); gates cannot run until the user installs Node >=24.22.3 and pnpm 11.28.5. Code written before then is unverified.
- Both repos are pre-stable; `SAFETY.md` of DSH disclaims a security boundary, so "enterprise" here means governance primitives, not a certified boundary.
- No git commits or pushes without an explicit request.

## Success Criteria
Each unit lands as a package or change set that passes its gates (typecheck, lint, hygiene, doc-sync, per-file coverage, relevant snapshots) once the toolchain is available, with README and notices complete, and is loadable from a profile or bundle.
