# Build and Test: Wave 1 (U1 error-sanitization, U2 json-boundary, U11 guard ratchets)

Environment: `source /c/Users/65072/Tools/dsh-env.sh` (Node 24.22.3, pnpm 11.28.5), run from the repository root.

## Build
- `pnpm install`
- `pnpm exec tsc -b packages/util/error-sanitization packages/util/json-boundary`
- Full: `pnpm run build` (not run for Wave 1; the new packages are leaf libraries with no consumers yet).

## Unit tests and coverage
- `pnpm exec vitest run packages/util/error-sanitization packages/util/json-boundary scripts/guard-ratchets.spec.ts --coverage --coverage.include='packages/util/error-sanitization/src/**' --coverage.include='packages/util/json-boundary/src/**'`
- Result: 68 tests pass; 100% statements, branches, functions, lines (194/132/33/159).

## Gates
- `pnpm run verify-secrets`, `verify-no-unknown-casts`, `verify-empty-catch`, `verify-export-jsdoc`, `verify-package-dependencies`, `verify-product-use`, `verify-module-graph`, `verify-tsconfig-paths`, `verify-config-catalog`, `verify-translation-pairing`, README summary/limitations/model-experience gates: pass.
- `pnpm exec oxlint` on the new packages and scripts: clean. `tsc` over the new scripts with the host config: clean.
- `pnpm run doc-sync`: all pass except `scripts/project-doc-site.spec.ts` "refuses a target whose real path escapes the repository" (EPERM on `symlinkSync`; this Windows account cannot create symlinks). Not run on an unmodified tree, but the test touches none of the changed files.
- Opt-in ratchet: `pnpm run verify-baseline-ratchet --base <protected-ref>`.

## Integration and performance
- No unit consumes U1, U2 or U11 yet; integration tests start with U3/U6 (Wave 2-3). No performance tests apply.
