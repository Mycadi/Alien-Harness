# Dependencies

Read-only analysis derived from every `packages/*/*/package.json` (419 real workspaces; the 428 `package.json` files found under `packages/` include 9 typert generator test fixtures which are excluded here) plus `apps/*/package.json`, root `package.json`, `vendor/*/package.json`, and `pnpm-workspace.yaml`. Edges are computed from the union of each package's `dependencies` and `peerDependencies` (not `devDependencies`); DSH workspace packages are `@deepseek-ai/dsh-*` with `workspace:*`, vendored Cordis packages are `@deepseek-ai/*` with `workspace:~` (`AGENTS.md#conventions`, `packages/README.md#dependencies`). Authoritative generated graph: `docs/module-graph.md` (`pnpm run gen-module-graph`).

## Internal Dependency Layering (between package groups)

Two metrics are reported and kept distinct:

- **edge weight** = number of distinct *dependency package names* in group A that packages in group B reference (used for the "strongest edges" table).
- **inbound/outdegree** = number of distinct *groups* that depend on a group, or that a group depends on (group-level, excluding self-dependencies).

The broadly depended-upon foundation is (inbound group count): `util` 47, `core` 43, `llm` 35, `session` 31, `typert` 24, `subprocess` 18, `interaction` 15, `attachment` 14, `fs` 14, `sandbox` 12, `subagent` 12, `credentials` 9, `workspace` 9, `skill` 8. `bundle` has 0 inbound and 48 outbound groups: it is the composition layer that depends on almost everything, as expected. `experimental`, `test-support`, `lsp`, `ssh`, and `browser-use`/`computer-use` have 0 inbound (nothing depends on them).

```mermaid
flowchart TB
  subgraph L0["Layer 0 Shared foundation"]
    util["util (47 inbound)"]
    typert["typert (24 inbound)"]
  end
  subgraph L1["Layer 1 Core spine and data"]
    core["core (43 inbound)"]
    llm["llm (35 inbound)"]
    session["session (31 inbound)"]
    storage["storage"]
    credentials["credentials (9 inbound)"]
    interaction["interaction (15 inbound)"]
  end
  subgraph L2["Layer 2 Execution and capability seams"]
    subprocess["subprocess (18 inbound)"]
    sandbox["sandbox (12 inbound)"]
    fs["fs (14 inbound)"]
    subagent["subagent (12 inbound)"]
    attachment["attachment (14 inbound)"]
  end
  subgraph L3["Layer 3 Product surfaces and applications"]
    api["api"]
    client["client"]
    host["host"]
    boot["boot"]
    experimental["experimental"]
    testsupport["test_support"]
    context["context"]
  end
  subgraph L4["Layer 4 Composition"]
    bundle["bundle (48 outbound)"]
  end

  core -->|"depends on"| util
  llm -->|"depends on"| util
  session -->|"depends on"| core
  session -->|"depends on"| util
  session -->|"depends on"| llm
  interaction -->|"depends on"| core
  fs -->|"depends on"| sandbox
  fs -->|"depends on"| core
  sandbox -->|"depends on"| subprocess
  subagent -->|"depends on"| core
  subagent -->|"depends on"| llm
  experimental -->|"depends on"| util
  experimental -->|"depends on"| core
  experimental -->|"depends on"| llm
  experimental -->|"depends on"| session
  experimental -->|"depends on"| subprocess
  context -->|"depends on"| core
  context -->|"depends on"| session
  api -->|"depends on"| typert
  api -->|"depends on"| util
  client -->|"depends on"| typert
  client -->|"depends on"| util
  host -->|"depends on"| client
  boot -->|"depends on"| util
  testsupport -->|"depends on"| core
  bundle -->|"depends on"| client
  bundle -->|"depends on"| core
  bundle -->|"depends on"| api
  bundle -->|"depends on"| host
  bundle -->|"depends on"| session
```

Text alternative (arrow = "depends on"): The shared foundation is `util` and `typert`. The core spine (`core`, `llm`, `session`, `storage`, `credentials`, `interaction`) depends on the foundation, with `session` additionally depending on `core` and `llm`. Execution/capability seams (`subprocess`, `sandbox`, `fs`, `subagent`, `attachment`) depend on the spine, and `fs` depends on `sandbox`, `sandbox` on `subprocess`. Product surfaces (`api`, `client`, `host`, `boot`, `experimental`, `test-support`, `context`) depend on spine + seams + foundation, with `host` depending on `client`, `api`/`client` on `typert`. Finally, the `bundle` composition layer depends on `client`, `core`, `api`, `host`, and `session` (and 43 other groups). This is a directed layering, not a strict DAG: 407 distinct group-to-group edges exist, and capability seams form a mesh in the middle.

### Strongest group-to-group edges (by distinct dependency package names)

Derived from `package.json`; counts below are the number of distinct `@deepseek-ai/dsh-*` packages in the target group referenced by the source group.

| # | Source group -> target group | Count |
| --- | --- | --- |
| 1 | `bundle -> client` | 76 |
| 2 | `bundle -> session` | 13 |
| 3 | `test-support -> client` | 13 |
| 4 | `boot -> util` | 12 |
| 5 | `experimental -> util` | 12 |
| 6 | `experimental -> session` | 10 |
| 7 | `api -> util`, `bundle -> core`, `bundle -> api`, `bundle -> host`, `experimental -> core` | 9 each |
| 8 | `bundle -> llm`, `llm -> util` | 8 each |
| 9 | `bundle -> shell`, `fs -> util`, `context -> util`, `session-query -> session`, `ssh -> util`, `web -> util` | 7 each |

`bundle -> client` (76) and `test-support -> client` (13) are large because Web/Client plugins are mounted by the `web-app` bundle and exercised by whole-client test tiers. `boot -> util` (12) reflects boot glue consuming home-paths, launch-environment, atomic-write, and similar zero-dependency helpers. `experimental` fan-out is broad because it is the evaluated-capability playground: it references util (12), session (10), core (9), and 30+ other groups.

### Group-level degree table (inbound / outbound)

`in` = distinct groups that depend on this group; `out` = distinct groups this group depends on. Self-edges excluded.

| Group | in | out | Group | in | out | Group | in | out |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| account | 5 | 4 | acp | 1 | 7 | api | 5 | 20 |
| attachment | 14 | 1 | boot | 7 | 9 | browser-use | 1 | 0 |
| bundle | 0 | 48 | client | 6 | 5 | compaction | 5 | 5 |
| computer-use | 1 | 0 | connector | 1 | 4 | context | 3 | 11 |
| core | 43 | 9 | credentials | 9 | 1 | deliverables | 1 | 5 |
| document | 1 | 10 | experimental | 0 | 33 | extensions | 1 | 8 |
| feedback | 2 | 7 | fs | 14 | 9 | goal | 2 | 7 |
| guard | 1 | 3 | host | 7 | 7 | identity | 3 | 1 |
| interaction | 15 | 8 | jobs | 4 | 4 | llm | 35 | 11 |
| lsp | 0 | 6 | mcp | 4 | 8 | plan | 1 | 5 |
| preset | 6 | 5 | ptc-runtime | 5 | 6 | sandbox | 12 | 6 |
| schedule | 2 | 9 | sdk | 2 | 11 | session | 31 | 12 |
| session-query | 5 | 6 | settings | 5 | 3 | shared-texture | 1 | 0 |
| shell | 5 | 10 | skill | 8 | 5 | spill | 3 | 5 |
| ssh | 0 | 10 | storage | 6 | 0 | subagent | 12 | 14 |
| subprocess | 18 | 1 | team | 2 | 6 | telemetry | 3 | 1 |
| terminal | 3 | 6 | test-support | 0 | 11 | todo | 2 | 3 |
| typert | 24 | 1 | util | 47 | 1 | web | 2 | 6 |
| workflow | 2 | 8 | workspace | 9 | 5 | | | |

### Layering rules documented by the repo

- **Extension plugins depend on Service Definitions, never concrete providers** (`packages/README.md#dependencies`). A capability separates Service Definition / Service Provider / Consumer roles when they evolve independently; composition bundles may depend on spine plugins. `dsh-agent-loop` is swappable; UI/hook/tool plugins use `dsh-agent`.
- **Workspace dependency conventions**: DSH `workspace:*`, vendor/native `workspace:~`; harness packages declare `@deepseek-ai/cordis` in `peerDependencies`/`devDependencies` (`AGENTS.md#conventions`).
- **Composition roots**: `bundle/*` patches are the top layer; `apps/cli` (the `dsh` bin) is the application entry. Only `dsh` profiles launch supported Node apps (`docs/architecture.md#application-launch`); `scripts/verify-application-entrypoints.ts` enforces it.
- **Layering gates**: `scripts/verify-package-dependencies.ts`, `scripts/verify-runtime-closure.ts`, `scripts/verify-default-product-isolation.ts`, `scripts/verify-client-domain-graph.ts`, `scripts/gen-module-graph.ts` (freshness of `docs/module-graph.md`), `scripts/product-package-policy.ts` (nonexperimental packages need product use or explicit classification).

## Key External Dependencies (with versions and purpose)

Versions are the literals declared in `package.json` files. Counts in parentheses are the number of `packages/*/*` workspaces declaring the dependency (union of `dependencies` + `peerDependencies`).

### Vendored Cordis framework (`vendor/`, `workspace:~`)

| Package | Version | Purpose |
| --- | --- | --- |
| `@deepseek-ai/cordis` | `4.2.0-alpha.2` | Plugin framework: services, `ctx.<key>`, typed events, reversible effects (56 packages). |
| `@deepseek-ai/schemastery` | `3.20.0-alpha.2` | Config schema validation/descriptors behind plugin `Config` (46 packages). |
| `@deepseek-ai/cosmokit` | `1.10.0-alpha.2` | Shared utility kit (llm/settings/ssh). |
| `@deepseek-ai/cordis-plugin-loader` | `1.2.0-alpha.2` | Cordis YAML config loader (11 packages); `!!js` expressions handled by `cordis-plugin-include`. |
| `@deepseek-ai/cordis-plugin-include`, `http`, `timer`, `group`, `hmr`, `logger-console`, `fetch-file`, `element` | `1.x-alpha.2` | Loader plugins: expression nodes, HTTP routes, timers, grouping, HMR, console logging, file fetch, Element UI vocabulary. |
| `@deepseek-ai/cordis-plugin-im-*` (`im/core`, `element`, `markdown`, `adapter-lark`, `adapter-qq`) | `5.x/4.x-alpha.2` | Vendored IM framework behind experimental `im`/`im-bundle` and Feishu/QQ adapters. |

### Runtime / infra (non-vendored)

| Package | Version (count) | Purpose |
| --- | --- | --- |
| `zod` | `4.6.6` (33) | Runtime schema validation at wire/parser/config boundaries and generated Typert Remote schemas. |
| `typescript` | `^6.0.3` | Compiler and Typert generator's analyzer. |
| `@deepseek-ai/node-addon-system` | `workspace:~` (3) | Native SQLite/process addon (`native/system`). |
| `koffi` | `3.1.1` (5) | Win32 FFI for process/sandbox/session/subprocess/fs native bindings. |
| `undici` | `8.12.4` (3) | Outbound HTTP proxy global dispatcher and fetch. |
| `ws` | `^8.18.3` / `^8.21.3` (3) | WebSocket Remote mux / experimental transports. |
| `node-pty` | `1.2.0-beta.15` | Persistent PTY terminals. |
| `@xterm/headless` | `^6.0.0`, `@xterm/addon-serialize ^0.14.0` | Terminal screen recovery. |
| `sharp` | `0.35.5` | Image processing for attachments. |
| `fflate` | `^0.8.2/^0.8.3` | zstd/zip compression (session JSONL, exports). |
| `@opentelemetry/*` (`api`, `api-logs`, `sdk-logs`, `otlp-exporter-base`, `otlp-transformer`, `resources`, `core`, `api@^1.9.1`) | `0.222.0` / `2.11.0` | OTLP/HTTP log export for telemetry, session logs, product analytics. |
| `chokidar` | `5.0.0` (4) | File watching (boot, credentials, fs, skill). |
| `yaml`, `js-yaml` | `^2.4.2–^2.9.0`, `^4.3.2` | Cordis YAML config, credentials, patches. |
| `@vscode/ripgrep` | `^1.18.0` | Packaged ripgrep binary for `fs/tool-fs-search` and `util/ripgrep`. |
| `semver`, `diff`, `execa`, `p-limit`, `acorn`/`acorn-walk`, `commander`, `open`, `tar`, `picomatch`, `minisearch` | various | Version comparisons, patch/diff, subprocess, concurrency, JS parsing for PTC, CLI parsing, browser open, archives, glob, plugin search. |

### GUI / desktop / web

| Package | Version | Purpose |
| --- | --- | --- |
| `react`, `react-dom` | `^19.3.1` | Web client UI (`client/*`, `apps/web`, `apps/desktop`). |
| `vite` | `8.2.2` (root) / `^6.4.3` (apps) | Bundler; `@vitejs/plugin-react ^4.7.0`, `lightningcss ^1.33.0`. |
| `electron` | `^44.11.5` | Desktop shell; `electron-builder ^26.17.0`, `electron-updater ^6.8.9`, `@electron/notarize 2.5.0`. |
| `@tanstack/react-virtual` | `3.14.10` | Virtualized lists in Web client. |

### Model / agent / protocol integrations

| Package | Version | Purpose |
| --- | --- | --- |
| `@modelcontextprotocol/client`, `core` | `2.2.0`; `sdk ^1.31.0`; `server 2.2.0` | MCP client bridge, resource tools, and experimental MCP server. |
| `@agentclientprotocol/sdk` | `1.4.0` / `^1.4.0` | ACP server (`acp`) and out-of-process ACP subagent. |
| `@earendil-works/pi-ai` | `^1.3.0` | LLM adapter behind `llm-pi-ai`. |
| `@anthropic-ai/claude-agent-sdk` | `0.3.263`, `@openai/codex` | Claude Code / Codex subagent providers. |
| `@anthropic-ai/sdk` | `0.93.0` | Anthropic-compatible web search route. |
| `eventsource-parser` | `^3.1.0` | Streaming SSE parsing for LLM responses. |
| `@playwright/mcp` | `0.0.80`, `chrome-devtools-mcp 1.9.0`, `@browserbasehq/stagehand 4.4.0`, `@trycua/cua-driver 0.28.0` | Experimental browser-use and computer-use providers. |
| `@larksuite/cli 1.0.97`, `@wecom/cli 1.3.4`, `@tencentcloud/tmeet 1.0.18` | — | Connector CLI apps (Feishu, WeCom, Tencent Meeting). |
| `@deepseek-ai/libreoffice-kit` | `0.2.4` | Office document rendering/conversion. |
| `@octokit/webhooks` | `^14.2.0` | Signed GitHub webhook adapter (experimental). |
| `sherpa-onnx-node` | `1.13.8`, `ssh-config 5.3.0`, `@noble/hashes ^2.4.0` | Local speech transcription, SSH config parsing, webhook signature hashing. |

### Build / test / quality tooling (root `devDependencies`)

| Package | Version | Purpose |
| --- | --- | --- |
| `vitest` | `^4.1.11`, `@vitest/coverage-v8 ^4.1.11` | Test runner and V8 coverage gate (per-file 100%). |
| `tsdown` | `^0.22.2` | Runtime artifact bundler. |
| `tsx` | `^4.23.13` | TypeScript ESM script/source launcher. |
| `oxlint` | `1.81.0`, `oxlint-tsgolint 7.0.2001` | Type-aware linting (`.oxlintrc.json`). |
| `jscpd` | `^5.1.2` | Cross-file TypeScript clone detection (`pnpm run duplication`). |
| `publint` | `^0.3.24` | Published-package layout checks (`pnpm run hygiene`). |
| `pnpm` | `11.28.5` | Workspace manager. |
| `jsdom` | `29.1.1`, `@testing-library/react ^16.3.3`, `@testing-library/dom ^10.4.1`, `fast-check ^4.9.0` | DOM/component/property-based test environments. |
| `mermaid` | `11.17.2` | Mermaid diagram validation in docs gates. |
| `lefthook` | `^2.1.12` | Git hooks (`git diff --check` trailing-newline/whitespace). |
| `@yao-pkg/pkg` | `6.21.0`, `@yarnpkg/cli-dist 4.18.0` | CLI packaging and installer-resolution checks. |
| `protobufjs` | `^8.0.0` | Protocol/serialization support. |
