# Code Generation Plan: U7 governance-store

Unit: `packages/enterprise/governance-store`. Requirement FR-7.

## Gap analysis against agnes `resource-control-store`
- DSH has no durable record of an operator's decision about a Skill or MCP server, and nothing that binds a decision to the revision reviewed.
- **Ported**: serial per-profile transactions, the Skill trust state machine (first-sight trust, rebinding on edit, review-required Skills, removed-Skill tombstones), revision-bound MCP trust, and refusal of ids the record cannot hold.
- **Replaced**: agnes's own file writer and recovery journal become `dsh-storage-domain`, which already writes atomically and drains writes on close.
- **Skipped**: the RPC operation protocol, which has no DSH counterpart.
- **Deferred**: enforcement. `SkillCandidate` has no revision or capability hash, so the store is not yet consulted by `skills/admit`. U8 and U12 are its first consumers.

## Steps
- [x] 1. `schema.ts` (record types, zod schema, id patterns) and `error.ts`.
- [x] 2. `trust.ts`: pure rules for scan decisions, effective Skill state, MCP definition and start.
- [x] 3. `store.ts`: `governance` domain, `GovernanceStore.open`, per-profile queue, reads and changes.
- [x] 4. Tests over the real Storage, JsonStorage, and Domains plugins in a temporary directory; 100% per-file coverage.
- [x] 5. READMEs (en + zh + i18n), enterprise and packages group rows.
- [x] 6. Registration: `tsconfig.host.json`, path map, product policy, model-experience list, library exemption in `doc-standard.spec.ts`.
- [x] 7. vitest coverage, `pnpm run typecheck`, oxlint, `doc-sync` (only the known symlink EPERM spec fails).

## Notes
- Tests found three defects in the first draft: a refusal thrown synchronously instead of rejecting, a re-definition at the same MCP revision resetting the decision, and a removed Skill staying in the discovered set so it could never be decided again. All fixed.
- Id validation is explicit in the store: a `__proto__` key was not refused by the record schema alone.
