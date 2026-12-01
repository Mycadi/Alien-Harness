# Code Generation Plan: U6 resource-governance

Unit: `packages/enterprise/resource-governance`, plus admission events in `mcp-manager` and `skill`. Requirement FR-6.

## Gap analysis against agnes `resource-control-*`
- DSH `mcp-manager` and `skill` accept any entry or provider the settings layer hands them; nothing lets an operator restrict what a customer-authored configuration may start or load.
- **Ported**: default-deny stdio executable allowlist, shell executable refusal, reserved environment names, HTTP host allowlist, and a skill provider allowlist.
- **Added beyond agnes**: https-only, no credentials in the URL, `*.suffix` host patterns that never match the apex.
- **Skipped**: the HMAC-sealed OAuth state and the per-request epoch authorizer. DSH's OAuth callback is in-process and per attempt, compares state in constant time, and reacts to credential updates, so the sealed state would add a second mechanism for the same guarantee.
- The resource store, trust state machine, and scan decisions move to U7.

## Steps
- [x] 1. `mcp-manager/admit` bail event (declared in `index.ts`, not `types.ts`, so the client program stays free of host types); called at validation, mount, and probe.
- [x] 2. `skills/admit` bail event in `skill`; called per provider-listed candidate, refused ones are logged and dropped.
- [x] 3. Tests for the new branches in both packages, keeping 100% per-file coverage.
- [x] 4. `rules.ts` (pure rules) and `index.ts` (`Config`, load-time validation, two listeners).
- [x] 5. Tests with 100% coverage, including a real `SkillRegistry` run.
- [x] 6. READMEs (en + zh + i18n), locale JSONs, README notes in `mcp-manager` and `skill`, enterprise group rows.
- [x] 7. Registration: `tsconfig.host.json`, path map, product policy, model-experience list, type-link exemptions in `gen-cordis-catalog`; regenerate catalogs.
- [x] 8. vitest coverage, `pnpm run typecheck`, oxlint, `doc-sync` (only the known symlink EPERM spec fails).

## Notes
- Moving the event declaration out of `types.ts` fixed a client typecheck failure: importing `entry.ts` there pulled host types into the client program.
- Load order matters: the plugin must load before `dsh-mcp-manager`. A server already mounted is not stopped by a later listener.
