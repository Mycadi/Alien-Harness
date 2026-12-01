# Code Quality Assessment

READ-ONLY assessment of `D:\code\deepseek-harness` at version `0.2.3-alpha.3`. This document records the testing policy, lint and docs quality, technical-debt markers, anti-patterns a port could introduce, and the repository gates a new package is most likely to trip. Counts were produced with Bash `grep`/`find` (the Grep tool is unavailable in this environment); all paths are relative to the workspace root `D:\code\deepseek-harness`.

## Test coverage policy and tooling

- **Tier model** (`docs/testing.md`): unit (`pnpm run test`), coverage gate (`pnpm run test:coverage`), real-API e2e (`test:e2e`), owner-local expected output (`test:expected`), performance benchmarks (`test:bench`), keyless recorded-session snapshot (`test:snapshot`), and Web browser snapshot (`test:web`).
- **Coverage gate is the CI gate, not `test`.** `vitest.config.ts`: v8 provider, `include: ['packages/*/*/src/**/*.{ts,tsx}']`, `thresholds: { perFile: true, statements: 100, branches: 100, functions: 100, lines: 100 }`. An uncovered line is treated as dead code to delete, not a missing test to bolt on. `scripts/coverage-uncovered-locations.cjs` is a custom reporter; `scripts/coverage-partitions.ts` splits the run into concurrent partitions; `scripts/coverage-fork-diagnostics.ts` reports unexpected fork exits (PID, file, code, signal). `packages/shell/pwsh-local/src` is exempt on `pwsh`-less hosts (CI runners ship `pwsh` and enforce the full bar).
- **Source-plane resolution only.** Every vitest config points `vite-tsconfig-paths` at `tsconfig.base.json`; bare workspace imports resolve to `src`, never to built `lib/` (stale artifacts load a second copy of module singletons). Built artifacts are consumed only explicitly (`lib`-mode subprocesses, built smokes).
- **Real implementation over mocks.** Mock only the expensive/non-deterministic boundary (LLM adapter, network, clock); keep everything downstream real. `makeBridgeHarness()` mounts the loop, session store, tool registry, and JSONL persistence with a `MockAdapter` as the only mock (`packages/acp/acp/tests/harness.ts`).
- **Real entry path.** Product-visible plugins need a non-unit REAL-composition test: boot a test-only `cordis.yml` through Loader and app/process; hand-built `ctx.plugin(...)` suites are insufficient. Published `bin` must run built `lib/bin.js` under plain `node` (`packages/examples/*/tests/built-bin.e2e.ts`, `packages/ptc-runtime/ptc-runtime-node/tests/built-lib.e2e.ts`), asserting a genuinely-missing config exits non-zero.
- **HMR-safety.** Every registry gets a test that disposes the contributing fiber and asserts cleanup.
- **Snapshots.** Every non-trivial model-, protocol-, or human-visible change adds or updates a keyless recorded-session scenario in the same PR (`snapshots/session`, `snapshots/sdk`, `snapshots/acp`, `snapshots/web`); Agent-loop, session-lifecycle, and `SessionEventMap` changes update both the TypeScript SDK (`snapshots/sdk`) and the Python SDK (`scripts/snapshots/python-sdk-single-exe/`) projections. CI enforces read-only `DSH_SNAPSHOT=replay` for the Web lane.
- **With-key policy.** "We are DeepSeek — do not ration real-API tests"; suites self-skip without `DEEPSEEK_API_KEY`; profile-level smokes live under `apps/cli/tests/profiles/`.
- **Concurrency.** Forked workers run several specs at once; only the process is isolated (ports, predictable paths, external namespaces, inherited children are not). A spec passing only alone is a test defect. `.agents/skills/dsh-ci-test-reliability/SKILL.md` owns allocation/restoration/teardown rules; `.agents/skills/dsh-ci-test-reliability/references/ci-flake-diagnosis.md` classifies probabilistic failures.

## Lint

- `.oxlintrc.json` (oxlint `1.81.0`): `no-var` (error); `typescript/no-explicit-any` (error, narrow suppression with justification only); `typescript/no-floating-promises`; `typescript/ban-ts-comment`; `typescript/no-empty-object-type: off` (merge-extensible maps); `typescript/no-namespace: off`. `.oxlintrc.staged.json` applies on pre-commit.
- Beyond oxlint, repo-specific linters are wired into `hygiene`/`doc-sync`: `no-unknown-casts`, `empty-catch`, `no-top-level-await`, `no-bare-dispatcher`, `css-selectors`, `theme-attributes`, `cordis-root`, `plugin-record-callers`, `client-packages`, `client-ui-i18n`, `client-route-resolution`, `optional-dependency-imports` (see the gate table).
- TypeScript is `strict: true` with `noImplicitAny`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters` (`tsconfig.base.json`). Remaining `any` must explain why narrowing is infeasible.
- `pnpm run duplication` runs cross-file TypeScript clone detection (jscpd). `pnpm run hygiene` runs publint plus workspace/package/dependency checks and a NodeNext consumer check. Files end with exactly one trailing newline; pre-commit and CI gate it with `git diff --check`.

## Documentation quality

- `docs/AGENTS.md` defines the tier taxonomy, current-state prose, "one physical line per paragraph", "one home per fact", fenced `ts` blocks that must compile, bilingual pairs that update together, and word budgets (`scripts/doc-budgets.manifest.json`; e.g. root `AGENTS.md` ≤ 2080, `architecture.md` ≤ 2400). A slop checklist and "keep comments local" rule come from `.agents/skills/dsh-prose-standard/SKILL.md`.
- Every module/export requires concise JSDoc for its non-obvious contract; function-like exports include `@param` / non-void `@returns` (`scripts/verify-export-jsdoc.ts`). Event JSDoc needs `@mode` and payload `@param`; public service methods document parameters and non-void returns.
- Package READMEs are bilingual (`README.md` + `README.zh.md` + `README.i18n.yaml` with per-heading `en:`/`zh:` hashes) and must end with `## Model Experience` then `## Known Limitations and Deferred Work` (`scripts/verify-package-readme-model-experience.ts`, `verify-package-readme-limitations.ts`); the English `## Summary` has a word limit (`verify-package-readme-summaries.ts`).
- `website/` is a VitePress projection; `pnpm run website:build` doubles as a dead-link check. Mermaid diagrams are gated (`verify-mermaid`); `verify-md-wrap` and `verify-md-links` gate prose formatting.
- Cookbooks are themselves bilingual (`docs/cookbook/*.md`, `*.zh.md`, `*.i18n.yaml`) covering adding a package, tool, remote API, settings card, LLM adapter, session-format version, vendored package, plugin preview, plus `extension-cookbook.md`. This is unusually thorough onboarding documentation.

## Technical debt markers

Counted over `packages`, `scripts`, `apps` with Bash `grep -rIn --exclude-dir=node_modules --exclude-dir=lib --exclude-dir=.git --include=*.ts --include=*.tsx --include=*.mts -w <MARKER>`:

| Marker | Count | Semantics (`docs/development.md`) |
| --- | --- | --- |
| `FIXME` | **7** | Release blocker — must be resolved before shipping. |
| `TODO` | **46** | Work intended soon. |
| `XXX` | **5** | Someday / speculative. |
| Total | **58** | — |

Verified `FIXME` locations (4 files): `packages/core/tool-registry-ptc/src/ptc.ts:478`, `packages/core/tool-registry-ptc/src/ts-types.ts:316`, `packages/guard/timeout-policy/src/index.ts:6`, `packages/jobs/tool-jobs/src/index.ts:478` and `:499`, `apps/web/tests/model-menu-observer.e2e.ts:146`. Representative `XXX` locations: `packages/llm/llm-pi-ai/src/stream.ts:41`, `packages/lsp/lsp-stdio/src/host.ts:107`, `packages/shell/bash-local/src/index.ts:150`, `packages/test-support/llm-replay/src/index.ts:835`. The marker density is low relative to the codebase size (3,077 `packages/*/src/*.ts` files), which is consistent with the strict gate regime.

## Anti-patterns (what the gates forbid, and what a port must avoid)

- `as unknown` / `<unknown>` casts: "No new assertions to `unknown`" — preserve or reduce the exact legacy baseline in `scripts/no-unknown-casts.baseline.json`; use typed values or validation (`scripts/verify-no-unknown-casts.ts`).
- Empty `catch` that does not name the error and why, or a `try` with more than one statement (`scripts/verify-empty-catch.ts`, `scripts/empty-catch.baseline.json`).
- Top-level `await` in a module (`scripts/verify-no-top-level-await.ts`); CJS-only exports (ESM everywhere, `"type": "module"`); `require()`/CJS in the `dsh` source-launch chain (tsx ESM hook).
- Waterfall listeners that return without calling `next()` (short-circuit the chain); typed events missing `@mode`/`@param`; `SessionEventMap` members lacking `ignorable: true` when older readers must skip them.
- Hardcoded tunables in plugins (`DEFAULT_*` constants are not configurability); hidden `?? default` inside `run()` instead of an explicit `resolve(request): Spec` step; bare `string` where an opaque cross-boundary id needs `Branded<B>`; unvalidated model/tool JSON, wire, or durable data; silent skip of a missing referent (misconfiguration must fail loud).
- Hand-built `ctx.plugin(...)` tests standing in for Loader composition; `ctx.plugin`-only default-export regressions (a guard only guards if the regression fails it — add `expect('default' in mod).toBe(false)` + `unwrapExports` round trip and prove it goes red).
- Keyword probes on the agent's own output instead of re-reading the world; shared fixtures placed in another `*.e2e.ts` (importing a spec re-registers `describe` and duplicates real API calls); `--import tsx` for Cordis-config subprocesses; mixing source-plane and artifact-plane resolution.
- Banned ambiguous origin label `prove` + `nance`; hardcoded Client UI copy (locale-owned); new Cordis root reads; bare (non-proxy-aware) dispatchers; theme attributes in feature plugins; over-broad `any` suppressions.
- Documentation drift: `README.md` without `README.zh.md`/`README.i18n.yaml`, obsolete `packages/...` references, stale `tsconfig` paths, unregistered tool/config/persistence catalog entries, and unacknowledged persistence-type changes.

## Repository gates most likely tripped by a new package

`scripts/run-gates.ts` defines `Mode` = `ci-*` | `check-all` | `hygiene` | `doc-sync` | `doc-quick` | `i18n`, with `PROGRAM_MODE_CAP = 8` and `BUILD_BACKED_NODE_COMPAT_VERSION = '24.22.3'`. `hygieneLeafGates()` (line 963) = rescope-vendor, publint, constraints, default-product-isolation, product-use, official-bundle-catalog, provider-data, package-dependencies, application-entrypoints, dsh-package-licenses, node-next-types, client-package-consumer-types, plus `sharedHygieneGates()` (line ~446: optional-dependency-imports, client-packages, i18nGates(false), client-ui-i18n, client-route-resolution, no-bare-dispatcher, plugin-record-callers, no-unknown-casts, empty-catch, css-selectors, theme-attributes, cordis-root, no-top-level-await, plugin-entry-exports). `docSyncLeafGates()` (line 988) owns the documentation leaves. `ciSharedStaticGates()` (line 416) adds runtime-closure, product-use, official-bundle-catalog, provider-data, application-entrypoints, constraints, package-dependencies, licenses, package-meta, cordis-config, and the shared hygiene gates. There are **91** `scripts/verify-*.ts` files.

Gates a new package most often trips, one line each on what they enforce:

| Gate / script | Enforces |
| --- | --- |
| `scripts/check-workspace-constraints.ts` (`constraints`) | Workspace package invariants: manifest fields, dependency-section conventions, cordis in peer + dev deps, `workspace:*`/`workspace:~`. |
| `scripts/verify-package-dependencies.ts` | npm dependency sections derived from the published faces (Host/Client) of each package. |
| `scripts/verify-version-sync.ts` | Every released manifest carries the root version (`0.2.3-alpha.3`). |
| `scripts/verify-dsh-package-licenses.ts` | DSH packages declare the correct `license` field (MIT). (Note: the file is `verify-dsh-package-licenses.ts`, NOT `verify-package-licenses.ts`.) |
| `scripts/verify-package-meta.ts` | Locale metadata, official SVG artwork, Node resource exports, publication selections. |
| `scripts/verify-plugin-entry-exports.ts` | Function plugin exports `name`, `inject`, `Config`, `apply`; service plugin default-exports the plugin class. |
| `scripts/verify-export-jsdoc.ts` | JSDoc on every non-vendored package export; `@param`/non-void `@returns` on function-like exports. |
| `scripts/verify-package-readme-summaries.ts` | English `## Summary` word limit. |
| `scripts/verify-package-readme-model-experience.ts` | `## Model Experience` section structure and final-section order. |
| `scripts/verify-package-readme-limitations.ts` | Canonical `## Known Limitations and Deferred Work` section (or `NO_LIMITATIONS` allowlist). |
| `scripts/verify-translation-pairing.ts` | `README.md`/`README.zh.md` heading hashes match `README.i18n.yaml`. |
| `scripts/verify-doc-budgets.ts` | Per-file word ceilings from `scripts/doc-budgets.manifest.json`. |
| `scripts/verify-tsconfig-paths.ts` | Generated `tsconfig.base.json` alias region is current (`pnpm run gen-tsconfig-paths`). |
| `scripts/verify-package-paths.ts` | No stale `packages/...` references in docs/config. |
| `scripts/verify-node-next-types.ts` | Published `d.ts` files resolve under NodeNext consumer resolution (build-backed). |
| `scripts/verify-client-package-consumer-types.ts` | Client face consumer types resolve (build-backed). |
| `publint` | `exports`/`main`/`types`/`files` of the published package are valid. |
| `scripts/verify-cordis-config.ts` | Every bare plugin name in a `cordis.patch.yml`/overlay resolves from the resolver manifest's `dependencies`; `./client` export ↔ `dsh.client` parity. |
| `scripts/verify-product-use.ts` | Maintained packages have default product reachability or an explicit `PRODUCT_PACKAGE_POLICY` classification. |
| `scripts/verify-default-product-isolation.ts` | Experimental packages stay out of shipped default profiles. |
| `scripts/verify-runtime-closure.ts` | The deploy manifest supplies every preset plugin. |
| `scripts/verify-official-bundle-catalog.ts` | `official-bundles/src/bundles.ts` PROFILES/OPTIONAL_BUNDLES agree with shipped bundles. |
| `scripts/verify-application-entrypoints.ts` | Only `dsh` profiles launch supported Node apps; no forbidden bins/demos/SDK argv escapes. |
| `scripts/verify-no-unknown-casts.ts` | No new `as unknown` / `<unknown>` beyond `scripts/no-unknown-casts.baseline.json`. |
| `scripts/verify-empty-catch.ts` | Empty `catch` names the error and why, with a one-statement `try`. |
| `scripts/verify-no-top-level-await.ts` | No module-scope `await`. |
| `scripts/verify-cordis-root.ts` | No new Cordis root reads. |
| `scripts/verify-plugin-record-callers.ts` | Plugin-record callers go through the sanctioned seam. |
| `scripts/verify-client-ui-i18n.ts` | No hardcoded Client UI copy. |
| `scripts/verify-no-bare-dispatcher.ts` | Proxy-aware dispatchers only. |
| `scripts/verify-optional-dependency-imports.ts` | Optional dependencies are imported only through sanctioned paths. |
| `scripts/verify-tool-catalog.ts` / `verify-config-catalog.ts` / `verify-persistence-catalog.ts` / `verify-session-format-catalog.ts` | New tools, config fields, persistence types, and session formats are registered in the generated catalogs. |
| `scripts/verify-persistence-changes.ts` / `verify-persistence-releases.ts` / `verify-persistence-formats.ts` | Declared persistence-type changes are acknowledged; released Session format references are consistent. |
| `scripts/verify-mermaid.ts` | Mermaid diagrams parse (alphanumeric/underscore node IDs, quoted labels). |
| `scripts/verify-md-wrap.ts` / `verify-md-links.ts` / `verify-concrete-terms.ts` / `verify-doc-refs.ts` | Prose wrap, dead links, concrete terms, and doc cross-references. |
| `scripts/verify-package-readme-summaries.ts` → `verify-upgrade-guides.ts` | Every externally perceptible breaking change has an upgrade guide. |
| `scripts/verify-module-graph.ts` | The package import graph stays acyclic/layered (`check-all` only). |

### Practical verification order for a new package

From `docs/cookbook/adding-a-package.md` and `AGENTS.md`: `pnpm install` → `pnpm run doc-sync` (or `test:docs` for quick checks) → `pnpm run constraints && pnpm run typecheck && pnpm run lint` → `pnpm run build` (= `build:artifacts` then `build:check`) → `pnpm run hygiene`. Match evidence to the surface: focused behavior tests, model/user-output snapshots, `doc-sync` for docs, built smokes for published paths, real-API e2e for providers. Never default to the full suite; CI owns exhaustive coverage and the platform matrix. `test:coverage`, not `test`, is the CI coverage gate. Follow `.agents/skills/dsh-pre-push-checks/SKILL.md` before pushing and report only commands actually run.
