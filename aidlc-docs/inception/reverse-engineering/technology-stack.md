# Technology Stack

All facts below come from repository configuration files; read-only survey. Source paths are cited inline.

## Languages and runtimes

| Item | Value | Source |
| --- | --- | --- |
| Primary language | TypeScript, ESM everywhere (`"type": "module"`) | `AGENTS.md#conventions`, root `package.json` |
| Node.js (required) | `^24.22.3 \|\| >=26.13.1` (`engines.node`) | root `package.json` |
| Package manager | `pnpm@11.28.5` (`packageManager`), also pinned in root `devDependencies` | root `package.json`, `pnpm-workspace.yaml` |
| TypeScript compiler | `^6.0.3` | root `package.json` devDependencies |
| TS target / module | `target: es2024`, `module: esnext`, `moduleResolution: bundler`, `jsx: react-jsx` (client), `lib: ES2024 + DOM` (client) / `ES2024` (node) | `tsconfig.base.json`, `tsconfig.base.client.json`, `tsconfig.node.base.json` |
| Strictness | `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax: false`, `allowImportingTsExtensions`, `rewriteRelativeImportExtensions` | `tsconfig.base.json`; `AGENTS.md#type-safety-and-documentation` |
| Compiler faces | Solution-only root `tsconfig.json` (`files: []`) referencing `tsconfig.host.json` + `tsconfig.client.json`; repo-wide programs seed a face config, never the root; `tsconfig.base.json` is a `paths` resolution facade with no `include`/`files` | `tsconfig.json`, `tsconfig.base.json`, `AGENTS.md#conventions` |
| Source launch | `node --import tsx/esm apps/cli/src/bin.ts` (ESM-only tsx hook; reached modules must stay ESM, no CJS-only exports) | root `package.json` `dsh`/`start:web` scripts, `AGENTS.md#conventions` |
| Secondary language | Python SDK/runtime (`python/`), C/C++ native addon (`native/system`, `@deepseek-ai/node-addon-system`), C# Windows computer-use (`experimental/cua-windows`), Win32 via `koffi` FFI | `AGENTS.md` layout, `python/README.md`, `native/README.md`, `packages/experimental/cua-windows` |

## Frameworks and libraries

| Item | Value | Source |
| --- | --- | --- |
| Plugin framework | Vendored Cordis, rescoped `@deepseek-ai/cordis` `4.2.0-alpha.2`; also `schemastery`, `cosmokit`, `cordis-plugin-loader`, `cordis-plugin-include`, `cordis-plugin-timer`, `cordis-plugin-http`, `im/*` | `vendor/cordis/package.json`, `vendor/README.md`, `AGENTS.md#vendoring-policy` |
| Schema validation | `zod@4.6.6`, `@deepseek-ai/schemastery@workspace:~` (46 and 33 packages respectively), `ajv@^8.20.0` (boot) | package.json dependency scan, root `package.json` |
| GUI | React `^19.3.1` / `react-dom`, Zustand/Immer observable store (client/store), `@tanstack/react-virtual` | `apps/desktop/package.json`, `apps/web/package.json`, `packages/client/store/package.json` |
| Desktop | Electron `^44.11.5`, `electron-builder ^26.17.0`, `electron-updater`, `@electron/notarize` | `apps/desktop/package.json`, `docs/architecture.md#desktop-application` |
| Web build | Vite `8.2.2` (root) / `^6.4.3` (apps), `@vitejs/plugin-react ^4.7.0`, `lightningcss` | root `package.json`, `apps/web/package.json`, `apps/desktop/package.json` |
| HTTP / network | `undici@8.12.4` (global dispatcher / HTTP proxy), `ws`, `got`, `eventsource-parser` (LLM SSE), `compression`, `serve-static` | dependency scan |
| RPC / Remote | Typert (`typert/*`) generated Remote metadata + Zod schemas; newline-delimited JSON-RPC stdio for SDK/ACP; `@agentclientprotocol/sdk@1.4.0` (ACP) | `docs/api-gateway.md`, `packages/typert/README.md`, `packages/sdk/protocol/package.json`, `packages/acp/acp/package.json` |
| Model Context Protocol | `@modelcontextprotocol/client|core@2.2.0`, `@modelcontextprotocol/sdk@^1.31.0`, `@modelcontextprotocol/server@2.2.0` | package.json dependency scan |
| LLM adapters | `@earendil-works/pi-ai@^1.3.0`, DeepSeek Messages API, `@anthropic-ai/claude-agent-sdk`, `@openai/codex`, `@anthropic-ai/sdk` (subagent providers) | `packages/llm/*`, `packages/subagent/*` package.json |
| Telemetry | OpenTelemetry `0.222.0` (`api`, `api-logs`, `sdk-logs`, `otlp-exporter-base`, `otlp-transformer`, `resources`, `core`), `got` transport | `packages/telemetry/otel/package.json`, `packages/host/product-telemetry-otel/package.json` |
| Persistence | SQLite (via native `@deepseek-ai/node-addon-system`, `koffi`), JSONL with optional zstd (`fflate`), JSON KV | `packages/session/session-persistence-sqlite`, `packages/session/session-persistence-jsonl`, `packages/storage/*` |
| Terminal / process | `node-pty@1.2.0-beta.15`, `@xterm/headless`, `@xterm/addon-serialize`, `execa`, `koffi@3.1.1` (Win32 FFI) | package.json dependency scan |
| External services/tools | `@vscode/ripgrep`, `sherpa-onnx-node`, `@playwright/mcp`, `chrome-devtools-mcp`, `@trycua/cua-driver`, `@larksuite/cli`, `@wecom/cli`, `@tencentcloud/tmeet`, `@deepseek-ai/libreoffice-kit` | package.json dependency scan |

## Build tooling

- **Artifacts**: `pnpm run build` = `build:artifacts` + `build:check` concurrently, driven by `tsx scripts/build.ts` (`--scope artifacts|check|typecheck`, `--profile official`). `build:artifacts` emits `tsc` `lib/types` declarations, `tsdown` runtime bundles, and Web bundles; `build:check` typechecks aggregate tests/scripts against the current artifacts (`AGENTS.md#commands`, `docs/development.md#typescript-project-layout`, root `package.json`).
- **Bundlers/compilers**: `tsdown ^0.22.2` (config `tsdown.config.ts`, `packages/tsdown.worker.ts`), `tsc -b`/`tsc -p tsconfig.host.json`, `vite` (apps/web, apps/desktop), `tsx ^4.23.13` for scripts and source launch.
- **Native**: `pnpm run build:native-system` builds the host addon through `native/system/scripts/build.ts`; `@yao-pkg/pkg` for packaged CLI, `@yarnpkg/cli-dist` for installer resolution checks.
- **Code generation**: 29 `scripts/gen-*.ts` generators (module graph, doc graphs, config/tool/client/cordis catalogs, tsconfig paths, CLI help, persistence/session-format catalogs, translation briefs, third-party notices) each with a `verify-*` freshness gate in CI (`package.json`, `scripts/`).
- **Desktop packaging**: electron-builder with macOS (arm64/x64), Windows (x64) packaging, notarization, `upload:*`/`purge:latest` release scripts; Windows signing docs in `apps/desktop/windows-signing/README.md` (`AGENTS.md#secrets--env`).

## Testing

- **Runner**: Vitest `^4.1.11` with `@vitest/coverage-v8 ^4.1.11` (V8 provider). Main config `vitest.config.ts`, shared helpers `vitest.shared.ts`, plus specialized configs: `vitest.e2e.config.ts`, `vitest.expected.config.ts`, `vitest.snapshot.config.ts`, `vitest.web.config.ts`, `vitest.web-stress.config.ts`, `vitest.web.perf.config.ts`, `vitest.bench.config.ts`.
- **Test layout**: `packages/*/*/tests/**/*.spec.{ts,tsx}`, plus `vendor/*/tests`, `apps/*/tests`, `scripts/**/*.spec.ts`, `website/tests`. Two Vitest projects: `thread-safe` (forks pool) and `process-bound` (forks + `--experimental-vm-modules`). Platform-specific exclusions for Windows/POSIX and per-host worker budgets live in `vitest.config.ts`.
- **Coverage gate (`test:coverage`)**: per-file 100% statements/branches/functions/lines over `packages/*/*/src`, with an explicit, enumerated exemption list; CI owns this gate (`AGENTS.md#run-relevant-checks-locally`, `docs/testing.md`).
- **Keyless recorded-session snapshots (`test:snapshot` / `test:snapshot:record` / `test:snapshot:refresh`)**: replay shipped profiles through `packages/test-support/llm-replay` (short-circuits `llm/stream` from recorded JSONL); ownership rules in `snapshots/AGENTS.md`. Every non-trivial model- or product-user-visible change updates a keyless snapshot (`AGENTS.md#testing-policy`). `test:web*` covers Web/browser snapshots; `test:expected` covers owner-local process expectations.
- **Real-API e2e (`test:e2e`)**: self-skips without `DEEPSEEK_API_KEY` (`docs/testing.md` key policy). `test-support/llm-mock-server` is a scriptable Messages HTTP/SSE fault server.
- **Both SDKs project the loop**: agent-loop, session-lifecycle, and `SessionEventMap` changes must update TypeScript and Python SDK expected outputs in the same PR (`AGENTS.md`).
- **Other test tooling**: `@testing-library/react`, `@testing-library/dom`, `jsdom 29.1.1`, `fast-check ^4.9.0` (property testing), `node --test` for `.github` policy tests, `pytest.ini` for the Python SDK.

## Lint and static analysis

- **Lint**: `oxlint 1.81.0` + `oxlint-tsgolint 7.0.2001`, driven by `tsx scripts/run-oxlint.ts` (`lint`/`lint:contracts-ready`), type-aware rules in `.oxlintrc.json` (with `.oxlintrc.staged.json` for staged fixes). `@stylistic/eslint-plugin` and `eslint-plugin-sonarjs` are present as rule/config dependencies, not the primary linter.
- **Clone detection**: `pnpm run duplication` uses `jscpd ^5.1.2` over `packages` and `scripts` (`.jscpd.json`).
- **Typecheck/docs**: `pnpm run typecheck` (build `--scope typecheck`), `doc-typecheck`, `verify-export-jsdoc`, `verify-no-unknown-casts`, `verify-empty-catch`, `verify-concrete-terms`, `verify-md-wrap`, `verify-md-links`, `verify-mermaid`, `verify-doc-budgets`, `verify-translation-*`, `verify-client-ui-i18n` (locale-owned Client UI copy).
- **Hygiene**: `pnpm run hygiene` = `tsx scripts/run-gates.ts hygiene` — `publint ^0.3.24` (`publint-all.ts`), workspace/package/dependency checks, NodeNext consumer check (`verify-node-next-types`, `verify-package-dependencies`, `verify-optional-dependency-imports`, `verify-runtime-closure`, `verify-npm-install-layout`), and `verify-application-entrypoints`.
- **Formatting**: `lefthook.yml` pre-commit runs `git diff --check` (files end with exactly one trailing newline); no Prettier/Biome config is present (`ls -a` shows `.oxlintrc*.json`, `.jscpd.json`, `lefthook.yml` only). `dsh-prose-standard` is a skill-based prose rule set, not a formatter.

## Gates in `scripts/`

`scripts/` holds 378 `.ts` files: 91 `verify-*.ts` static gates and 29 `gen-*.ts` generators. They are orchestrated by `scripts/run-gates.ts`, which defines named modes (`package.json` scripts `check:all`, `check:ci*`):

| Mode | Command | Purpose |
| --- | --- | --- |
| `check-all` | `pnpm run check:all` | All local gates |
| `ci-primary` / `ci-linux-primary` / `ci-static` / `ci-*-prebuilt` | `pnpm run check:ci*` | CI lane aggregates (lint, coverage, unit, snapshot, artifacts, consumers, build, bench, web snapshot) |
| `hygiene` | `pnpm run hygiene` | publint + workspace/package/dependency/NodeNext checks |
| `doc-sync` | `pnpm run doc-sync` | Documentation gates |
| `doc-quick` | `pnpm run test:docs` | Quick documentation checks (no build) |
| `i18n` | `pnpm run check:i18n` | Locale/translation gates |
| `node-compat` | `pnpm run check:node-compat` | Node compatibility checks |

Individual notable gates (all `tsx scripts/<name>.ts`, many with `--check` freshness modes): `verify-application-entrypoints.ts` (only `dsh` profiles launch Node apps), `verify-cordis-config.ts` (bare plugins must be in resolver manifest `dependencies`), `verify-package-dependencies.ts`, `verify-no-unknown-casts.ts`, `verify-empty-catch.ts`, `verify-export-jsdoc.ts`, `verify-no-bare-dispatcher.ts`, `verify-no-top-level-await.ts`, `verify-plugin-entry-exports.ts`, `verify-cordis-root.ts`, `verify-package-paths.ts`, `verify-dsh-package-licenses.ts`, `product-package-policy.ts` (nonexperimental packages need product use or explicit classification), `persistence-changes.ts` / `persistence-review.ts` / `verify-persistence-*` (declared persistence-type changes), `gen-module-graph.ts` (`docs/module-graph.md` freshness), `gen-doc-graphs.ts` (capability-seam and event matrices), `run-coverage-partitions.ts`, `check-workspace-constraints.ts` (`constraints`), `wine-windows-gates.sh` (Windows checks, CI-owned). See `AGENTS.md#review-rules` and `docs/development.md` for the source-plane vs artifact-plane rule: static gates resolve workspace imports through tsconfig `paths` to `src`; gates consuming built `lib/` declare that dependency.
