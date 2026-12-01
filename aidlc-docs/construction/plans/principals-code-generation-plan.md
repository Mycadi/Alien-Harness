# Code Generation Plan: U3 principals

Units: `packages/enterprise/principals`, `principals-local`, `principals-remote-access`. Requirement FR-3. Design decisions D1-D12 are in `construction/principals/functional-design/functional-design.md`.

## Gap analysis against agnes `principals` / `principals-local`
- DSH `remoteAccess` already does method-level RBAC for non-owner Peers. It has no organization hierarchy, row scope, field mask, limits, approval, expiry, or decision id. **Port the data-level decision model as a new capability seam.**
- The agnes local Provider allows every request. **Replaced** by a JSON policy file with ordered first-match rules, expiry, and `reload()`.
- The bridge only maps method-level answers (`effect`, `reason`) into `remoteAccess`; row filters and masks stay with Consumers that read the decision.
- Session events for model-visible decisions are not written here. U6 owns that.

## Steps
- [x] 1. `principals` Service Definition: types, matching helpers, hierarchy, the `user` principal kind (`PrincipalMap` merge), events `principals/decision` and `principals/changed`.
- [x] 2. `principals-local` Provider: strict zod policy schema, bounded loading via `dsh-json-boundary`, first-match evaluation with expiry, `reload()`.
- [x] 3. `principals-remote-access` bridge: `RemoteAccessPolicy` for `user`, configured `governedActions`, invalidate on `principals/changed`.
- [x] 4. Tests for all three packages, per-file 100% coverage.
- [x] 5. READMEs (en + zh + i18n records) for the group and three packages, locale JSONs, `docs/subsystems/principals.md` (+ zh).
- [x] 6. Registration: `tsconfig.host.json`, path map, product policy, model-experience list, `packages/README*`, seam entry in `gen-doc-graphs.ts`, `SERVICE_PAGE`/`EVENT_SCOPE_PAGE`, type-link exemptions; regenerate catalogs and graphs (including the hand-kept `capability-seams.zh.md`).
- [x] 7. Acknowledge the persistence-type change: the `user` principal is a new variant of the persisted message-source principal (`docs/persistence-changes/2026-11-30-enterprise-user-principal.md`, decision `same-version`).
- [x] 8. Run vitest coverage, tsc, oxlint, and `doc-sync`.

## Notes
- A package that merges into `PrincipalMap` changes the persisted `principal` union, so adding an enterprise principal kind always needs a persistence acknowledgement.
- `ctx.principals` is a proxy; tests assert behavior, not identity.
