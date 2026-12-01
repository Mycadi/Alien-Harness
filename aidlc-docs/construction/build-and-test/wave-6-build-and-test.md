# Wave 6 Build and Test: U13 judgment, U14 memory-file, U15 plugin-authoring

## Units

- **U13 `packages/session/judgment`** (`@deepseek-ai/dsh-judgment`): side-model yes/no judgments with `stop` and `title` uses.
- **U14 `packages/context/memory-file`** (`@deepseek-ai/dsh-memory-file`): workspace Markdown memory and the `memory_write` tool.
- **U15 `packages/boot/plugin-authoring`** (`@deepseek-ai/dsh-plugin-authoring`): candidate, review, publish workflow for agent-drafted plugins.
- **U16 hot upgrade**: evaluated, not built. Plan: `construction/plans/readme-features-gap-analysis.md`.

## Build instructions

- `pnpm run gen-tsconfig-paths`, `pnpm install --offline` (refreshes `pnpm-lock.yaml` importers).
- `pnpm run gen-config-catalog`, `gen-plugin-packages`, `gen-cordis-catalog`, `gen-doc-graphs`, `gen-persistence-catalog`.
- `pnpm --silent run persistence-changes --update 2026-11-30-enterprise-user-principal --decision same-version --prose .artifacts/persistence-change.prose.json` records the new message sources and log-only events.
- `pnpm run typecheck`: 5/5 gates pass.

## Unit test instructions

- `pnpm exec vitest run packages/session/judgment packages/context/memory-file packages/boot/plugin-authoring --coverage --coverage.include='packages/session/judgment/src/**' --coverage.include='packages/context/memory-file/src/**' --coverage.include='packages/boot/plugin-authoring/src/**'`: 158 tests, 100% statements, branches, functions, lines.

## Integration test instructions

- The services are covered through real Cordis contexts with fake `llm`, `approval`, and `pluginManager` services. No real-API e2e surface: every behavior is opt-in and off by default, so no recorded-session snapshot changes.

## Performance test instructions

- None.

## Summary of checks run

- Three package suites 158/158, 100% coverage; oxlint clean.
- `pnpm run typecheck`: 5/5.
- `pnpm run doc-sync`: 42/43; the one failure is the known `project-doc-site.spec.ts` symlink EPERM on this host.
- `pnpm run verify-translation-pairing`: 1514 pairs consistent.

Not run: full `pnpm run build`, `pnpm run hygiene`, whole `pnpm run test`, the Python and TypeScript SDK expected outputs (no loop or default-session change).
