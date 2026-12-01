# Build and Test: Wave 3 (U6 resource-governance, U7 governance-store, U8 package-signing)

Environment: `source /c/Users/65072/Tools/dsh-env.sh` (Node 24.22.3, pnpm 11.28.5), run from the repository root.

## Build
- `pnpm run gen-tsconfig-paths`, then `pnpm install --offline --force` after adding or renaming a package.
- `pnpm run typecheck` (host, client and aggregate programs, includes tests): pass.
- Full `pnpm run build` and `pnpm run hygiene` not run.

## Unit tests and coverage
- `pnpm exec vitest run <pkg> --coverage --coverage.include='<pkg>/src/**' --coverage.reporter=text`
- `packages/enterprise/package-signing`: 29 tests, 100% statements, branches, functions, lines.
- `packages/boot/plugin-manager`: new admission test passes; coverage stays 100%. One unrelated test, `plugin-reference.spec.ts` "reports the real files of a linked package", fails with EPERM on `symlinkSync`.
- `mcp-manager` and `skill` (new `mcp-manager/admit` and `skills/admit` events): 100% coverage held.

## Gates
- `pnpm exec oxlint` on the touched packages: clean.
- `pnpm run doc-sync`: all pass except `scripts/project-doc-site.spec.ts` (EPERM on `symlinkSync`; this Windows account cannot create symlinks).

## Integration
- U8 listener against the real `plugin-manager/admit-install` event is covered through `ctx.serial` in `plugin.spec.ts`; the `installBundle` dispatch and rollback are covered in the plugin-manager spec.
- U5 `deployment-policy` still has no consumer. U7 `governance-store` is not yet consulted by `skills/admit`.
- No performance tests apply.
