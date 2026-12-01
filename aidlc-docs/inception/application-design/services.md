# Application Design: Services and Orchestration

Method-level design is deferred to per-unit Functional Design (U3, U6, U7, U8, U9) because it depends on the concrete DSH APIs found while implementing each unit.

## Service `ctx.principals` (Definition: `enterprise/principals`)
- Abstract Cordis `Service`, not a TypeScript interface.
- Vocabulary: `PrincipalKind` (merge-extensible), `Decision` (`allow | deny` with reason code), `Scope` (row filter), `FieldMask`.
- Operations (contract level): `authorize(principal, action, resource)`, `scope(principal, resource-kind)`, `mask(principal, resource-kind)`.
- Failure rule: provider absent or policy unreadable gives `deny` with a `HarnessError` (fail closed).
- Provider `principals-local` reads a validated `cordis.yml` config path; Consumer `principals-remote-access` binds it to `ctx.remoteAccess.registerPolicy(kind, policy)` and emits a durable Session event per decision that influences model-visible content.

## Service `ctx.resourceGovernance` (Definition: `enterprise/resource-governance`)
- Operations: `admit(definition)` (schema refusal plus allowlist), `sealOAuthState`/`openOAuthState` (HMAC, replay-protected), `authorizeRequest` (re-read, epoch check).
- Consumers: `mcp/mcp-manager` add/edit/enable path; skill loader.
- Provider: `governance-store` persists allowlist, trust state, journals.

## Orchestration
1. Boot loads the enterprise bundle (cordis patch rows) only when the profile enables it.
2. Definition services register first; Providers and Consumers attach with `ctx.effect()` disposers.
3. Admin and policy changes pass `deployment-policy` ceiling before taking effect.
4. Security-relevant decisions are logged as Session events; `session-integrity` can verify the chain offline.

## Integration risks
- Hooks into existing packages (`mcp-manager`, `plugin-manager`) are changes to shared code; they must be minimal waterfall listeners or documented extension points, not rewrites.
- `SessionEventMap` additions require both SDK expected outputs to be updated.
