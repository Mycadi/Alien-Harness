# Code Generation Plan: U5 deployment-policy

Unit: `packages/enterprise/deployment-policy`. Requirement FR-5.

## Gap analysis against agnes `deployment-policy`
- DSH has no operator-owned limit on what a customer-authored deployment may grant itself.
- **Ported**: the per-source grant ceiling, the rule that the policy file must resolve outside the deployment directory, and prefix coverage (`files/*`).
- Reimplemented on `dsh-json-boundary` (bounded JSON) and `HarnessError` codes. Grants are opaque strings; mapping grants to capabilities stays with the Consumer.

## Steps
- [x] 1. `grants.ts`: `isGrant` and `covers` (exact entry covers itself; `prefix/*` covers beneath it, never the bare prefix or a wider pattern).
- [x] 2. `DeploymentPolicy` service: `Config`, real-path containment check, bounded load, strict schema, `ceilingFor`, `check`, `reload` (failed reload empties the ceiling, emits `deployment-policy/changed`, rethrows).
- [x] 3. Tests with 100% coverage, including `..` and link escapes, schema violations and reload recovery.
- [x] 4. READMEs (en + zh + i18n record), locale JSONs, `docs/subsystems/deployment-policy.md` (+zh), enterprise group README rows.
- [x] 5. Registration: `tsconfig.host.json`, path map, product policy, model-experience list, `gen-cordis-catalog`, `gen-doc-graphs`, zh capability-seams mirror; regenerate catalogs.
- [x] 6. Run vitest coverage, typecheck, lint, `doc-sync` (only the known symlink EPERM spec fails).

## Notes
- A failed reload fails closed (empty ceiling) so a corrupted file cannot leave stale grants in force.
