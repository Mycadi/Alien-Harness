# Build and Test: Wave 2 (U3 principals, U4 session-telemetry-redaction, U5 deployment-policy)

Environment: `source /c/Users/65072/Tools/dsh-env.sh` (Node 24.22.3, pnpm 11.28.5), run from the repository root.

## Build
- `pnpm install --offline` after `pnpm run gen-tsconfig-paths`.
- `pnpm run typecheck` (host, client and aggregate programs, includes tests): pass.
- Full `pnpm run build` not run; the new packages have no consumers outside Wave 2.

## Unit tests and coverage
- `pnpm exec vitest run packages/enterprise --coverage --coverage.include='packages/enterprise/*/src/**'`
- Result: 69 tests pass; 100% statements, branches, functions, lines (248/150/59/205).

## Gates
- `pnpm run lint`: clean.
- `pnpm run doc-sync`: all pass except `scripts/project-doc-site.spec.ts` "refuses a target whose real path escapes the repository" (EPERM on `symlinkSync`; this Windows account cannot create symlinks).
- `pnpm run verify-translation-pairing`: 1507 pairs consistent.

## Integration
- U3 bridge to `remoteAccess` and U4 capture through `SessionTelemetryCoordinator` are covered by package tests. U5 has no consumer until U8 (package-signing).
- No performance tests apply.
