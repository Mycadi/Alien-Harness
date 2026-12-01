# Wave 4 Build and Test — U9 session-integrity, U10 process-hardening

## Units

- **U9 `packages/enterprise/session-integrity`** — new package `@deepseek-ai/dsh-session-integrity`: hash-chain seals over stored session event logs, written at each `session/flush` and checked on demand.
- **U10 process-hardening** — gap analysis only; `dsh-subprocess-local` already implements every agnes `package-isolation` hardening pattern. Plan: `construction/plans/process-hardening-gap-analysis.md`.

## Build instructions

- `pnpm run gen-tsconfig-paths` — adds the new package's path mappings.
- `pnpm install --offline --force` — links the new workspace package (also reinstalls lefthook git hooks; known side effect).
- `pnpm run gen-config-catalog`, `pnpm run gen-plugin-packages`, `pnpm run gen-cordis-catalog`, `pnpm run gen-doc-graphs`, `pnpm run gen-persistence-catalog` — regenerate the catalogs and graphs that list the package, its `Config`, its service, and its storage domain.
- `pnpm run typecheck` — 5/5 gates pass.

## Unit test instructions

- `pnpm exec vitest run packages/enterprise/session-integrity --coverage --coverage.include='packages/enterprise/session-integrity/src/**'` — 22 tests, 100% statements, branches, functions, lines.
- `pnpm exec vitest run scripts/verify-log-append-only.spec.ts` — 8 tests, the append-only fence on synthetic files and on the repository backends.

## Integration test instructions

- The `session/flush` listener is covered through a fake persistence service plus the real Storage/JsonStorage/Domains stack; restart persistence (seal survives a new Context) is covered in `integrity.spec.ts`.
- No real-API e2e surface: the package registers nothing model-facing, so no recorded-session snapshot is required (verified by `verify-package-readme-model-experience`).

## Performance test instructions

- None. Sealing is incremental by construction (cost follows new events); the README documents `verify` as linear and on-demand-only.

## Summary of checks run

- `pnpm exec vitest run packages/enterprise/session-integrity` — pass.
- `pnpm exec vitest run scripts/verify-log-append-only.spec.ts` — pass.
- `pnpm exec oxlint packages/enterprise/session-integrity scripts/verify-log-append-only.ts scripts/verify-log-append-only.spec.ts` — clean.
- `pnpm run typecheck` — 5/5 gates pass.
- `pnpm run doc-sync` — 42/43 pass; the one failure is the pre-existing `project-doc-site.spec.ts` symlink EPERM on this host (environmental, unchanged by this wave).
- `pnpm run verify-translation-pairing` — all 1511 pairs consistent.

Not run: full `pnpm run build`, `pnpm run hygiene`, `pnpm run test` (whole suite). CI owns exhaustive coverage; focused gates above cover the change.
