# Code Structure

Read-only reverse engineering of `D:\code\deepseek-harness` at version `0.2.3-alpha.3` (root `package.json`). The repository is a pnpm TypeScript monorepo implementing an "all-plugin Cordis agent harness": nearly every behavior is a Cordis plugin that contributes services, typed events, and reversible effects. This document describes the build system, module hierarchy, and the exact, verified file layout a ported enterprise feature (admin control plane, resource governance, multi-principal identity, policy, audit, package isolation) must adopt to compile and pass the repository gates.

Text alternative for the diagrams below: the compiler is a two-face solution (`tsconfig.json` → host/client aggregates → per-package leaf configs over `tsconfig.base.json`); a new Host package is referenced by exactly one aggregate. A plugin is loaded by `dsh --profile <name>` → ordered bundles → `cordis.patch.yml` insert rows → plugin `name`/`apply`, and each bare plugin name must appear in the resolving bundle's `dependencies`.

## Build System

### Workspace manager

- `pnpm-workspace.yaml` declares package globs: `vendor/*`, `vendor/im/*`, `packages/*/*`, `native/system`, `native/system/packages/*`, `apps/*`, `benchmarks`, `website`, `python/sdk-runtime`, plus `overrides`, `allowBuilds`, and `patchedDependencies`.
- Root `package.json` (`@deepseek-ai/dsh-root`) fixes `packageManager: pnpm@11.28.5` and `engines.node: ^24.22.3 || >=26.13.1` (see `docs/development.md`).
- Package naming: `@deepseek-ai/dsh-<name>` at `packages/<group>/<pkg>/`. Package groups are listed in `packages/README.md`. Vendor packages are rescoped Cordis/cosmokit/schemastery copies under `vendor/`.
- Dependency-section conventions: DSH workspace deps use `workspace:*`; vendor/native deps use `workspace:~`. Every harness package declares `@deepseek-ai/cordis` in **both** `peerDependencies` and `devDependencies`.

### TypeScript project layout (Host/Client faces)

The compiler is deliberately split into two `ts.Program`s so the Host and Client `cordis` `Context` declaration merges never collide (`docs/development.md#typescript-project-layout`).

| File | Role |
| --- | --- |
| `tsconfig.json` | Solution file: `extends ./tsconfig.base.json`, `files: []`, `references` → `tsconfig.host.json` + `tsconfig.client.json`. Never add `include`/`files` entries. |
| `tsconfig.base.json` | Paths/options facade only: `target es2024`, `module esnext`, `moduleResolution bundler`, `strict: true`, `noImplicitAny`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `composite`, `declaration`, `declarationMap`, `allowImportingTsExtensions`, `rewriteRelativeImportExtensions`, `types: ["node"]`. Contains a large hand-written `paths` map plus a generated region delimited by `// BEGIN generated package aliases — pnpm run gen-tsconfig-paths` … `// END generated package aliases`. Bare workspace imports resolve to `src`, never to built `lib/`. Never add `include`/`files` here. |
| `tsconfig.host.json` | Host aggregate: `noEmit`, `rewriteRelativeImportExtensions: false`, a large `include` list (`packages/*/*/tests`, `scripts`, `website`, `apps/web/tests`), exclusions for `packages/client/*/src/**` and `*.client.*`, and an explicit `references` list of every Host package. A new Host package must be added here. |
| `tsconfig.client.json` | Client aggregate: extends `tsconfig.base.client.json`, `noEmit: true`, includes client tests/benchmarks, references Client packages. |
| `tsconfig.base.client.json` | Client-specific base. Client leaf configs extend it, declare `dsh.client`, export `./client`, and use `packages/client/tsdown.client.ts`. |
| Per-package `tsconfig.json` | Leaf config (see "Key Modules" below). |

Adding a package under an **existing** group needs no edit to `tsconfig.base.json` (its wildcard already covers the group); a brand-new group would add a wildcard candidate. Seven packages have split leaf configs because they compile on both faces: `api/remotes`, `api/gateway`, `api/session-controller`, `api/workspace-controller`, `client/connection`, `session-query/session-log-export`, `experimental/liveshare-protocol`. Three shared leaves also exist (`host/webserver`, `compaction/compaction`, `typert/registry`).

### Build artifacts

- `tsdown.config.ts`: keyed on `DSH_BUILD_FACE` (`host` / `client`), scans `vendor/*/package.json` and `packages/*/*/package.json`, entry `lib/types/{index,startup}.js`, `format: ['esm']`, applies `decoratorPlugin()` on the Host face. tsdown consumes the JS already emitted by `tsc`.
- Build order: `pnpm run build:artifacts` (Typert Remote generation, then `tsc` emitting `lib/types`, then tsdown bundling runtime, then Web) and `pnpm run build:check` (typecheck aggregate tests/scripts against the built artifacts). `pnpm run build` runs both concurrently. Develop with `build:artifacts`; claim completion only after `build:check`.
- Typert generation emits `typert.host.js`, `typert.host.d.ts`, `typert.remote-client.js`, `typert.remote-client.d.ts[.map]` (see "API Documentation").
- The `dsh` CLI source launch uses `node --import tsx/esm apps/cli/src/bin.ts` (root `package.json` `scripts.dsh`); ESM only, no CJS-only exports. Config subprocesses run built `lib/` under plain Node via the shared dual-mode launcher (`docs/testing.md#test-subprocess-launch-modes`).
- `pnpm install` uses `allowBuilds` for native addons; `pnpm run clean` removes build outputs.

### Test tooling

- `vitest.config.ts`: v8 coverage, `include: ['packages/*/*/src/**/*.{ts,tsx}']`, excludes `packages/*/*/src/{types.ts,bin.ts,worker.ts}` and friends, `thresholds: { perFile: true, statements: 100, branches: 100, functions: 100, lines: 100 }`. A custom reporter lives at `scripts/coverage-uncovered-locations.cjs`; partitions at `scripts/coverage-partitions.ts`; a `pwsh`-less exemption exists for `packages/shell/pwsh-local/src`.
- Every vitest config points `vite-tsconfig-paths` at `tsconfig.base.json` so bare workspace imports resolve to the **source plane** (`src`), never to built `lib/`.
- `vitest` version `4.1.11`, TypeScript `^6.0.3`, tsdown `^0.22.2`, oxlint `1.81.0`, jscpd, publint, mermaid `11.17.2` (root `devDependencies`).

### Lint

`.oxlintrc.json`: `no-var`; `typescript/no-explicit-any` (error, narrow suppressions only); `typescript/no-floating-promises`; `typescript/ban-ts-comment`; `typescript/no-empty-object-type: off` (merge-extensible maps); `typescript/no-namespace: off`. `.oxlintrc.staged.json` applies on pre-commit. Lefthook owns pre-commit/pre-push hooks (`docs/development.md`).

## Key Modules

### Module hierarchy

```mermaid
flowchart TD
    ROOT["tsconfig.json solution, files empty"]
    HOST["tsconfig.host.json aggregate"]
    CLIENT["tsconfig.client.json aggregate"]
    BASE["tsconfig.base.json paths facade"]
    LEAF["packages/group/pkg/tsconfig.json leaf"]
    SRC["src/index.ts Service or apply plugin"]
    PROFILE["dsh --profile name"]
    BUNDLE["official-bundles bundles.ts PROFILES"]
    PATCH["bundle cordis.patch.yml insert rows"]
    LOAD["Cordis Loader resolves name to package"]
    ROOT --> HOST
    ROOT --> CLIENT
    HOST --> BASE
    CLIENT --> BASE
    BASE --> LEAF
    LEAF --> SRC
    PROFILE --> BUNDLE
    BUNDLE --> PATCH
    PATCH --> LOAD
    LOAD --> SRC
```

Text alternative: `tsconfig.json` (a solution with `files: []`) references both aggregates; each aggregate builds on `tsconfig.base.json` and points at per-package leaf configs that compile `src/index.ts`. At runtime, `dsh --profile <name>` selects an ordered bundle list from `official-bundles`, each bundle contributes `cordis.patch.yml` insert rows, and the Cordis Loader resolves each row's `name` to a package's `apply`/default export.

### Top-level directory map

`vendor/` (vendored Cordis), `packages/` (`@deepseek-ai/dsh-<pkg>` at `packages/<group>/<pkg>/`), `python/`, `native/`, `benchmarks/`, `.agents/` (skills/notes), `docs/`, `scripts/` (gates and generators), `website/` (VitePress projection), `apps/` (`cli`, `desktop`, `web`, …), `snapshots/` (session-driven fixtures), `aidlc-docs/` (this analysis).

Groups under `packages/` include `core/` (agent/session API), `api/` (remote BFF), `typert/` (type graphs), `llm/`, `shell/`, `subprocess/`, `ssh/`, `terminal/`, `ptc-runtime/`, `sandbox/`, `deliverables/`, `fs/`, `lsp/`, `skill/`, `web/`, `computer-use/`, `browser-use/`, `compaction/`, `context/`, `subagent/`, `team/`, `jobs/`, `bundle/`, `workflow/`, `todo/`, `plan/`, `goal/`, `schedule/`, `preset/`, `guard/`, `extensions/`, `session/`, `session-query/`, `attachment/`, `spill/`, `storage/`, `workspace/`, `feedback/`, `identity/`, `settings/`, `credentials/`, `account/`, `acp/`, `interaction/`, `boot/`, `sdk/`, `host/`, `client/`, `mcp/`, `experimental/`, `test-support/`, `util/`. `packages/experimental/` holds evaluated capabilities without a product-support commitment; its status is independent of optional delivery.

### Representative small package (library, no service): `packages/identity/anonymous-user-id/`

Real files: `package.json`, `README.md`, `README.zh.md`, `README.i18n.yaml`, `src/index.ts`, `tests/anonymous-user-id.spec.ts`, `tsconfig.json`.

- `package.json`: `name: '@deepseek-ai/dsh-anonymous-user-id'`, `version: '0.2.3-alpha.3'` (matches root), `publishConfig: { access: 'public' }`, `repository.directory`, `license: MIT`, `type: module`, `main: lib/index.js`, `types: lib/types/index.d.ts`, `exports` (`.`, `./src/*`, `./package.json`), `files`: `lib/index.js`, `lib/types/**/*.d.ts`, `lib/types/**/*.d.ts.map`, `lib/**/*.js.map`, `src`. `peerDependencies` and mirrored `devDependencies` carry `dsh-brand`, `dsh-home-paths` (`workspace:*`) and `@deepseek-ai/cordis` (`workspace:~`).
- `tsconfig.json`: `extends "../../../tsconfig.base.json"`, `rootDir: src`, `outDir: lib/types`, `include: ["src"]`, `references` → `../../util/brand`, `../../util/home-paths`.
- `src/index.ts`: a `@module` JSDoc, `type AnonymousUserId = Branded<'AnonymousUserId'>`, `getOrCreateAnonymousUserId(options)`, `ANONYMOUS_USER_ID_FILE_NAME = '.anonymous-user-id'`; persists a per-home UUID; uses `resolveDshHome`. Its two empty `catch` blocks name the error and justify the swallow (enforced by `scripts/verify-empty-catch.ts`).
- README frontmatter `kind: "package-library"`, ending with `## Model Experience` and `## Known Limitations and Deferred Work`.

### Representative service-providing package: `packages/settings/settings/`

Real files: `package.json`, `README.md`, `README.zh.md`, `README.i18n.yaml`, `locale/` (8 files: `de,en,es,fr,ja,pt,ru,zh.json`), `src/` (`index.ts`, `redact.ts`, `schema.ts`, `types.ts`), `tests/` (9 files: `configuration-fixture.ts`, `configuration-inheritance.spec.ts`, `configuration.spec.ts`, `editor-failures.spec.ts`, `live-config.ts`, `profile-composition.ts`, `redact.spec.ts`, `schema.spec.ts`), `tsconfig.json`.

- `package.json` adds `exports["./types"]` (→ `lib/types/types.d.ts`/`.js`), `exports["./locale/*.json"]`, and `files` entries for `locale/*.json` and `lib/types/**/*.js`. `peerDependencies`: cordis, brand, session, schemastery; `devDependencies` mirror those plus timer, app-boot, hmr, agent-default-model, yaml; `dependencies`: dsh-util-values, dsh-config-editor, cordis-plugin-loader, cosmokit, yaml.
- `tsconfig.json` references `../../../vendor/{cosmokit,cordis,schemastery}`, `../../util/brand`, `../../util/values`, `../../boot/config-editor`, `../../../vendor/loader`.
- `src/index.ts`: `export class SettingsForms extends Service` with `static inject = ['configEditor', 'profileContext']` and `constructor(private readonly ownerContext: Context) { super(ownerContext, 'settings') }`; `declare module '@deepseek-ai/cordis' { interface Context { settings: SettingsForms } }`; `export default SettingsForms`. Methods: `configure(presentation, owner?): () => void`, `get writable()`, `get documentPath()`, `prepareDocument(): Promise<string>`, `describe(options?): SettingsDescriptor[]`, `update(ns, patch, expectedRevision?)`, `replace(ns, section, expectedRevision?)`, `mutate(ns, ops, expectedRevision?)`. `SettingsConflictError extends Error` with `readonly code = 'SETTINGS_CONFLICT'`.
- `src/types.ts`: `SettingsNamespace = Branded<'SettingsNamespace'>`, `SettingsNamespaceView`, `SettingsPathOpView`, `SettingsDescribeValue`, `SettingsSecretView`, and a declaration-merged `Events` member `'settings/document-updated'(ns, revision): void` with `@mode emit` and `@param` JSDoc.

### Representative function plugin: `packages/guard/timeout-policy/`

Same file set as a small package plus `locale/`. `package.json` name is `@deepseek-ai/dsh-tool-call-timeout-policy` (the package name need not equal the directory). `src/index.ts` exports `name = 'timeout-policy'`, `inject = ['tools']`, `export function apply(ctx: Context): void`, and wires `ctx.on('tools/execute', async (exec, next) => ...)` — a waterfall listener that calls `next()`. It contains a `FIXME` marker.

### Representative bundle package: `packages/bundle/base/`

- `cordis.patch.yml`: a single `insert:` with rows `- id: <id>`, `name: '@deepseek-ai/dsh-...'`, optional `disabled: !!js "!ctx.get('profileContext')"`, and `config:` blocks. Rows include `plugin-manager`, `timer`, `hmr`, `llm`, `session`, `typert`, `typert-gateway`, `remote-access`, `session-title`, `user-questions`, `agent`. `remote-access` is documented as "Method-level access control for non-owner Peers; the Gateway requires it".
- `package.json`: `dsh: { bundle: { patch: "./cordis.patch.yml" } }`, `exports["./cordis.patch.yml"]`, `files` includes `cordis.patch.yml`, and a large `dependencies` list of every mounted DSH package (all `workspace:*`). `scripts/verify-cordis-config.ts` enforces that every bare plugin in a patch is present in that bundle's own `dependencies`.

### Profile / app wiring

- `packages/util/official-bundles/src/bundles.ts`: `PROFILES` = `acp: [base, acp-app]`, `web: [base, web-app]`, `headless: [base, headless]`, `sdk: [base, sdk-app]`, `sdk-minimal: [sdk-minimal]`; plus `OPTIONAL_BUNDLES` and officially installed connector bundles.
- Layer order at load: profile's ordered bundles → `cordis.patch.yml` → home patch → `--patch` overlays. `dsh --profile <name> --dump-config` prints the effective composition. `cordis.yml` allows `!!js` (never `!js`) under plugin `config` and entry `disabled`; other metadata stays literal.
- `apps/cli/package.json`: `bin: { dsh: "lib/bin.js" }`. `apps/cli/config/examples/` holds opt-in overlays such as `session-control.overlay.yml` (`- id: tool-session-control\n  disabled: false`), `ptc.yml`, `team-mode.yml`, `mcp-memory/*.cordis.yml`. Keep opt-ins out of shipped defaults (`docs/testing.md#test-the-real-entry-path`).
- `docs/architecture.md#application-launch`: only `dsh` profiles launch supported Node apps; package bins, demos, and SDK argv escapes are forbidden (`scripts/verify-application-entrypoints.ts`).

## Existing Files Inventory

### Repository top-level scripts/gates

- `scripts/run-gates.ts`: aggregates all verification into named modes (`check-all`, `hygiene`, `doc-sync`, `doc-quick`, `i18n`, `ci-*`), with `PROGRAM_MODE_CAP = 8` and `BUILD_BACKED_NODE_COMPAT_VERSION = '24.22.3'`. `hygieneLeafGates`, `docSyncLeafGates`, `sharedHygieneGates`, `i18nGates` are the groupings a new package most often trips (see "Code Quality Assessment").
- `scripts/product-package-policy.ts`: `PRODUCT_PACKAGE_POLICY` record keyed by repo-relative dir with `{ category, reason }`, `ProductPackageCategory = 'optional' | 'sdk' | 'build' | 'test' | 'web-distribution' | 'declarations'`.
- `scripts/verify-product-use.ts`: checks maintained packages have effective default product reachability or an explicit non-default classification.
- `scripts/verify-cordis-config.ts`, `scripts/check-workspace-constraints.ts`, `scripts/verify-export-jsdoc.ts`, `scripts/verify-package-meta.ts`, `scripts/verify-plugin-entry-exports.ts`, `scripts/verify-package-dependencies.ts`, `scripts/verify-package-readme-summaries.ts`, `scripts/verify-package-readme-model-experience.ts`, `scripts/verify-package-readme-limitations.ts`, `scripts/verify-dsh-package-licenses.ts`, `scripts/verify-no-unknown-casts.ts`, `scripts/verify-empty-catch.ts`, `scripts/verify-no-top-level-await.ts`, `scripts/verify-version-sync.ts`, `scripts/gen-tsconfig-paths.ts`, `scripts/gen-session-format-catalog.ts`, `scripts/coverage-partitions.ts`. There are **91** `scripts/verify-*.ts` files in total.
- Baselines: `scripts/no-unknown-casts.baseline.json`, `scripts/empty-catch.baseline.json`, `scripts/type-equiv.manifest.json`, `scripts/doc-budgets.manifest.json`.
- `docs/AGENTS.md` owns documentation tiers, one-physical-line-per-paragraph prose, word budgets (`scripts/doc-budgets.manifest.json`), and bilingual pairing rules.

### Conventional layout of a package (combined inventory)

```
packages/<group>/<pkg>/
  package.json                  name, version (root), publishConfig.access: public,
                                type: module, main/types, exports, files, license,
                                dsh.bundle or dsh.client, peerDependencies +
                                devDependencies (cordis in BOTH) + dependencies
  tsconfig.json                 extends ../../../tsconfig.base.json (or base.client),
                                rootDir: src, outDir: lib/types, include: [src],
                                references: [every imported workspace package]
  src/index.ts                  @module JSDoc; default-export Service class OR
                                named-exports name/inject/Config/apply; declare module
                                '@deepseek-ai/cordis' { interface Context/Events }
  src/types.ts                  branded ids, wire-safe types, merged Events members
  locale/en.json (+ zh, ja, es, fr, de, ru, pt)   meta.title/description/detail
  README.md                     frontmatter kind; Model Experience; Known Limitations
  README.zh.md                  bilingual pair
  README.i18n.yaml              per-heading en/zh hashes
  tests/*.spec.ts               unit tests incl. HMR-safety (dispose fiber, assert cleanup)
  cordis.patch.yml              ONLY in a bundle package
```

## Design Patterns

- **Capability seam = Service Definition / Service Provider / Consumer.** A seam is complete only with all three roles, split only when roles evolve independently (`docs/glossary.md#capability-seam`). The shell request/spec split is the template. A Service Definition is an `abstract class`/interface plus a declaration-merged `Context` member; a Provider default-exports a `Service` subclass registered with `super(ctx, 'name')`; Consumers inject the service name in `static inject`.
- **Registrations are effects.** Every contribution goes through `ctx.effect()` / `ctx.on()`; a registry's `register()` returns a disposer directly or via a documented handle (`AGENTS.md`). Service plugins default-export the `Service` class; function plugins export `name`, `inject`, `Config`, `apply` (`scripts/verify-plugin-entry-exports.ts`).
- **Typed events with declaration merging.** `declare module '@deepseek-ai/cordis' { interface Events { /** ... @mode <mode> @param ... */ 'ns/event'(args): R } }`. Modes observed across `packages/`: `emit` (101), `waterfall` (32), `parallel` (13), `tag` (8), `bail` (6), `serial` (3). Waterfall listeners **must** call `next()` to delegate; returning without it short-circuits (`docs/cordis-primer.md#cordis-waterfall-semantics`). Closed unions end in `assertNever`; merge-extensible unions fall through a documented default.
- **Branded opaque ids.** `Branded<B>`, `BrandedNumber<B>`, `brandString<T>()` from `@deepseek-ai/dsh-brand` (`packages/util/brand/src/index.ts`). Cross-boundary ids must be branded, never bare `string`.
- **Structured failures.** `HarnessError extends Error { readonly code: string; constructor(message, code, options?: ErrorOptions) }` (`packages/util/error/src/index.ts`). Coded errors and expected tool failures use `HarnessError` or a subclass (e.g. `AuthorizationError` codes `DUPLICATE_FLOW`, `NO_FLOW`, `NOT_COMMITTED`, `CANCELLED`). Follow `.agents/skills/dsh-error-handling/SKILL.md`.
- **Config as validated fields.** Plugin configuration is a schemastery `Config`; deployment-varying choices are validated `Config` fields set from `cordis.yml`, never `DEFAULT_*` constants in plugin code. `Volatile<T>` (`z.string().volatile()`) supports live settings cards (`docs/cookbook/adding-a-settings-card.md`).
- **Explicit > implicit at package boundaries**, switch on discriminant tags, trust TypeScript at typed same-process boundaries (validate only at parser/config, model/tool JSON, durable/file, worker, process, and wire boundaries), no new `as unknown` casts, no top-level await, one trailing newline.
- **Model-visible ⟺ logged**: anything reaching a model request must be reconstructable from the session log; a new model-visible input requires a `SessionEventMap` member.

## Critical Dependencies

- `@deepseek-ai/cordis` (vendored): microkernel providing `Context`, `Service`, `Fiber`, `effect`, `on`, waterfall/serial/parallel/bail/tag event modes. Declared in both `peerDependencies` and `devDependencies` of every harness package (`workspace:~`).
- `@deepseek-ai/schemastery` (vendored): `Config` schema and `z` builders.
- `@deepseek-ai/cosmokit` (vendored) and `yaml`: config parsing.
- `@deepseek-ai/cordis-plugin-loader`: reads `cordis.yml`/`cordis.patch.yml` and resolves bare plugin names.
- `@deepseek-ai/dsh-brand`, `@deepseek-ai/dsh-util-error`: branding and `HarnessError`.
- `@deepseek-ai/dsh-typert-protocol`, `-generator`, `-registry`: Remote API generation shared between `packages/api/*` and `packages/client/*`.
- `tsdown` + `typescript` + `tsx` + `vitest` + `oxlint` + `publint` + `jscpd` + `mermaid`: build, test, lint, docs tooling.
- Better-sqlite3-style backends in `packages/session/session-persistence-sqlite`, `packages/storage/storage-sqlite`, `packages/session-query/session-query-sqlite` (three independent monotonic `SCHEMA_VERSION`s).

## New package checklist

Ordered list of files/registrations/gates a new `packages/<group>/<pkg>` must satisfy. Derived from `docs/cookbook/adding-a-package.md`, cross-checked against the real manifests and the enforcing gate scripts. Note one cookbook drift: the cookbook says `private: true`, but real published packages (e.g. `packages/identity/anonymous-user-id/package.json`) use `publishConfig: { "access": "public" }` with no `private` flag; `scripts/check-workspace-constraints.ts` is the authoritative invariant.

1. **Create the directory under an existing group** `packages/<group>/<pkg>/` so `pnpm-workspace.yaml`'s `packages/*/*` glob and the existing `tsconfig.base.json` wildcard both cover it. A new group would require an added wildcard candidate and `pnpm run gen-tsconfig-paths`.
2. **`package.json`** — exact invariants: `name: '@deepseek-ai/dsh-<name>'`; `version` identical to root (`0.2.3-alpha.3`, enforced by `scripts/verify-version-sync.ts`); `publishConfig.access: public`; `repository.directory`; `license: MIT` (`scripts/verify-dsh-package-licenses.ts`); `type: module`; `main: lib/index.js`; `types: lib/types/index.d.ts`; `exports` (`.` with `types`/`default`, `./src/*`, `./package.json`, plus `./types` or `./client`/`./typert`/`./remote` when the package has those faces, `./locale/*.json` when it ships locale metadata); `files` lists the exact runtime artifacts (`lib/index.js`, `lib/types/**/*.d.ts`, `lib/types/**/*.d.ts.map`, `lib/**/*.js.map`, `src`, `locale/*.json`, `cordis.patch.yml`). CLI `bin` packages add `lib/bin.js` immediately after `lib/index.js`. Add `@deepseek-ai/cordis` (`workspace:~`) to **both** `peerDependencies` and `devDependencies`; mirror every DSH peer in `devDependencies`; put `@deepseek-ai/schemastery` in `dependencies`; DSH deps use `workspace:*`, vendor/native use `workspace:~` (`scripts/verify-package-dependencies.ts`, `scripts/check-workspace-constraints.ts`).
3. **`tsconfig.json` (leaf)** — `extends "../../../tsconfig.base.json"` (Host) or the client base; `rootDir: src`, `outDir: lib/types`, `include: ["src"]`; a `references` entry for **every** workspace package imported by `src` (otherwise project references fail `tsc -b`). Client packages declare `dsh: { client: ... }` and `exports["./client"]`.
4. **Register in exactly one root aggregate** — add `"references": [{ "path": "./packages/<group>/<pkg>" }]` to `tsconfig.host.json` (Host) **or** `tsconfig.client.json` (Client), never both. `tsdown.config.ts` glob, root `workspaces`, `publint-all`, `.oxlintrc.json`, and `check-workspace-constraints.ts` discover the package automatically; no manual edit needed there.
5. **`src/index.ts`** — add `@module` JSDoc. For a service: `export class X extends Service` with `static inject = [...]`, `super(ctx, 'serviceName')`, a `declare module '@deepseek-ai/cordis' { interface Context { <serviceName>: X } }` merge, and `export default X`. For a function plugin: export `name`, `inject`, `Config` (schemastery), `apply(ctx, config)`. `scripts/verify-plugin-entry-exports.ts` enforces both shapes; `scripts/verify-export-jsdoc.ts` requires JSDoc on every export and `@param`/non-void `@returns` on function-like exports; `scripts/verify-no-unknown-casts.ts`, `verify-empty-catch.ts`, `verify-no-top-level-await.ts` enforce the code conventions. Any `Events` merge member needs `@mode` and payload `@param` JSDoc.
6. **`src/types.ts` (if needed)** — branded ids via `dsh-brand`, wire-safe types, declaration-merged `Events` members. New `SessionEventMap` members require updating `packages/core/session/src/known-event-types.ts` and both SDK projections; a `SESSION_FORMAT_VERSION` bump only when existing discriminators cannot prevent unsafe interpretation (`.agents/notes/implemented/process/2026-10-08-session-reader-compatibility-review.md`).
7. **`locale/en.json` (+ `zh`, `ja`, `es`, `fr`, `de`, `ru`, `pt` for first-party)** — `meta.title`, `meta.description`, `meta.detail` in sentence case; `exports["./package.json"]` and `exports["./locale/*.json"]` + `files` entries. `scripts/verify-package-meta.ts` checks locale metadata and official artwork; `pnpm run check:i18n` checks coverage; `scripts/verify-client-ui-i18n.ts` rejects hardcoded Client UI copy.
8. **Bilingual docs** — `README.md` with frontmatter `kind` (e.g. `package-library`), an English `## Summary` within the word budget (`scripts/verify-package-readme-summaries.ts`), canonical ending order `## Model Experience` (with `#### What the model sees`, `#### Token effect`, `#### KV Cache effect`) then `## Known Limitations and Deferred Work` (`verify-package-readme-model-experience.ts`, `verify-package-readme-limitations.ts`). Add `README.zh.md` and `README.i18n.yaml`; per-heading hashes re-record with `pnpm run verify-translation-pairing --write <pair>` (`docs/AGENTS.md`, `scripts/verify-translation-pairing.ts` within `doc-sync`). Update any `docs/` page touched and the `docs/cookbook/` index if adding a new cookbook.
9. **Tests** — `tests/*.spec.ts` under the package, plus at least one HMR-safety test per registry (dispose the contributing fiber, assert cleanup). Every `src` file needs per-file 100% statements/branches/functions/lines for `pnpm run test:coverage`; add a non-unit REAL-composition test (boot a test-only `cordis.yml` through Loader) for product-visible plugins, and a recorded-session snapshot for model-/protocol-/human-visible changes. Keep only the external service/nondeterministic input mocked. Use `src` resolution through vite-tsconfig-paths; built `lib/` only for explicit built-artifact smokes and lib-mode subprocesses.
10. **Product reachability / classification** — a nonexperimental package must be reachable from a shipped default profile or be explicitly classified in `scripts/product-package-policy.ts` (`scripts/verify-product-use.ts`, `scripts/verify-default-product-isolation.ts`). Experimental packages live under `packages/experimental/` and stay out of defaults. `scripts/verify-runtime-closure.ts` checks the deploy manifest supplies every preset plugin.
11. **Wire into a profile / `cordis.yml` so it actually loads** — add an `insert:` row in a shipped bundle's `cordis.patch.yml` (e.g. `packages/bundle/base/cordis.patch.yml`) with `id`, `name: '@deepseek-ai/dsh-<name>'`, optional `config`, optional `disabled: !!js ...`; add that package name to the **bundle's own** `dependencies` (`workspace:*`) so the Loader resolves it (`scripts/verify-cordis-config.ts`). For opt-in behavior, add an overlay under `apps/cli/config/examples/` applied with `--patch`, and keep it out of shipped defaults. New profiles are composed in `packages/util/official-bundles/src/bundles.ts` (`scripts/verify-official-bundle-catalog.ts`). The bundle's `package.json` must declare `dsh.bundle.patch` and export the patch file. Verify with `dsh --profile <name> --dump-config`.
12. **Verify locally (focused, not the full suite)** — in order: `pnpm install` → `pnpm run doc-sync` (or `test:docs` for quick checks) → `pnpm run constraints && pnpm run typecheck && pnpm run lint` → `pnpm run build` (= `build:artifacts` then `build:check`) → `pnpm run hygiene`. For behavior changes run the focused unit test, the relevant `test:snapshot` filter, and a built smoke; `test:coverage`, not `test`, is the CI coverage gate. Follow `.agents/skills/dsh-pre-push-checks/SKILL.md` before pushing; report only commands actually run.

### Gate-to-obligation quick map

| Command / gate | What a new package must satisfy |
| --- | --- |
| `pnpm run typecheck` | Leaf `tsconfig.json` references + one aggregate reference; strict types; no `as unknown`. |
| `pnpm run lint` | oxlint rules; floating promises; ban-ts-comment; no `var`. |
| `pnpm run hygiene` | publint, workspace constraints, package dependencies, licenses, package meta, cordis config, client consumer types, plugin entry exports, no unknown casts / empty catch / top-level await. |
| `pnpm run doc-sync` | export JSDoc, tool/config/plugin/dependency/persistence catalogs, translation pairing, markdown wrap, doc budgets, README model experience + limitations + summaries. |
| `pnpm run test:coverage` | per-file 100% on `packages/*/*/src`. |
| `pnpm run build` | tsc emits `lib/types`, tsdown bundles, `build:check` against artifacts. |
| `scripts/verify-product-use.ts` | default product reachability or `PRODUCT_PACKAGE_POLICY` classification. |
| `scripts/verify-cordis-config.ts` | bare plugin names resolvable from the resolver manifest's `dependencies`. |
