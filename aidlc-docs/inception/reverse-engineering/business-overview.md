# Business Overview

## Business Context Diagram

DeepSeek Harness is an "all-plugin" agent harness: a local-first developer product that runs AI agents which use tools (shell, filesystem, web, MCP, etc.) against a user's workspace, recording every model-visible fact in a durable session log. It is shipped as a CLI, an Electron desktop app, a browser Web app, an out-of-process SDK, and an automation-only ACP server, all composed from the same plugin tree. Sources: `docs/architecture.md`, `packages/README.md`, `SAFETY.md`.

```mermaid
flowchart LR
  User["Human user or operator"]
  Client["Browser Web client or Desktop window"]
  CLI["dsh CLI and profiles"]
  SDK["SDK or ACP automation client"]
  Harness["DeepSeek Harness agent runtime"]
  Model["DeepSeek LLM and web APIs"]
  Workspace["Workspace files and processes"]
  Session["Durable session log and storage"]
  Plugins["Plugin market and MCP or skill resources"]
  Telemetry["OTel collector and product analytics"]

  User -->|"prompts, approvals, commands"| Client
  User -->|"one-shot task"| CLI
  SDK -->|"JSON-RPC turns"| Harness
  Client -->|"typed Remote calls"| Harness
  CLI -->|"boots profile"| Harness
  Harness -->|"requests and streams"| Model
  Harness -->|"tool calls"| Workspace
  Harness -->|"appends durable events"| Session
  Harness -->|"loads external tools"| Plugins
  Harness -->|"authorized logs and events"| Telemetry
  Session -->|"history and transcript"| Client
```

Text alternative: A human drives the product through the Web/Desktop client or the `dsh` CLI; automation clients drive the same runtime over SDK JSON-RPC or ACP. The runtime composes a profile of plugins, sends requests to the DeepSeek model and web APIs, executes tools against the workspace and external MCP/skill resources, writes every model-visible fact to the durable session log, and exports authorized telemetry. The session log feeds history and transcripts back to the client.

## Business Description

DeepSeek Harness is a plugin framework for running coding/general agents. Cordis (`vendor/`, rescoped `@deepseek-ai/cordis` 4.2.0-alpha.2) is the underlying plugin framework: plugins contribute services (claimed as `ctx.<key>`), typed events, and reversible effects to a shared context; there is no privileged core to patch, even the agent loop and session log are replaceable plugins (`docs/architecture.md`, `docs/cordis-primer.md`). A running `dsh` is a plugin tree composed at boot from ordered layers: a profile lists bundles, each bundle inserts Cordis config rows, and later layers (profile patch, home patch, `--patch` overlays) replace or add rows (`docs/architecture.md#profiles-and-bundles`). `dsh-base` is the shared first layer of web/headless/sdk/acp profiles and mounts model adapters, tools, persistence, sandbox and approval policy, settings, credentials, and telemetry (`docs/architecture.md`, `packages/bundle/base/cordis.patch.yml`).

Work is organized as sessions, turns, and steps. A step is one model request plus the tools it causes; a turn is zero or more steps drained from admitted input. The append-only `SessionEvent` log is the source of the context the model sees: "model-visible means logged", and durable events must reconstruct any request (`docs/architecture.md#turn-flow`, `#session-log`). Capabilities are exposed as "seams": a swappable capability with a Service Definition, Service Provider(s), and Consumer(s); filesystem and subprocess providers share one execution world so pointing them at a remote sandbox moves Bash, PTY, and LSP together (`docs/architecture.md#capability-seams`, `docs/glossary.md#capability-seam`).

The product is explicitly an experimental developer preview: `SAFETY.md` states it has not undergone a security audit, can execute model-generated code, and that sandboxing, approval prompts, and permission controls "can reduce risk, but they do not guarantee isolation" and should not be the sole security control for untrusted workloads. This is important framing for any "enterprise-grade" port: there is no admin control plane, tenancy, or compliance claim in the shipped product.

### Business Transactions

Transactions below are the externally meaningful operations a user or client performs, with the owning packages cited.

| # | Business transaction | Actors | Main packages / docs |
| --- | --- | --- | --- |
| T1 | Submit a task/prompt and receive an answer | Human or SDK client | `core/agent`, `core/agent-loop`, `core/tools`, `core/system-prompt`, `llm/*`; `docs/architecture.md#turn-flow` |
| T2 | Approve or deny a sensitive operation / answer a question | Human | `interaction/user-approval`, `interaction/permission-presets`, `interaction/tool-ask-user`; `docs/subsystems/approval.md` |
| T3 | Execute a tool against the workspace (read/write/edit, shell, terminal, LSP) | Agent | `fs/*`, `shell/*`, `subprocess/*`, `terminal/*`, `lsp/*`, `sandbox/*`; `docs/architecture.md#capability-seams` |
| T4 | Persist, browse, resume, fork, search, and export sessions | Human or agent | `core/session`, `session/*`, `session-query/*`, `storage/*`; `docs/architecture.md#session-log` |
| T5 | Configure the running product (settings, credentials, account sign-in) | Human | `settings/*`, `credentials/*`, `account/*`, `boot/config-editor`, `boot/plugin-manager`; `packages/credentials/README.md`, `packages/account/README.md` |
| T6 | Install/enable/manage plugins, bundles, and MCP servers | Human or agent | `boot/plugin-manager`, `boot/plugin-market`, `mcp/*`, `extensions/*`, `bundle/*`; `packages/extensions/README.md` |
| T7 | Delegate work to subagents, teams, goals, schedules, or workflows | Agent | `subagent/*`, `team/*`, `goal/*`, `schedule/*`, `workflow/*`, `jobs/*`; `docs/glossary.md` |
| T8 | Sign a browser into the Web Host and access it remotely | Human | `client/connection`, `client/remote-connection`, `host/authentication-*`, `api/remote-access`; `packages/api/remote-access/README.md` |
| T9 | Export authorized telemetry / session logs and product events | System | `telemetry/otel`, `session/session-telemetry*`, `host/product-telemetry-otel`, `identity/*`; `packages/telemetry/README.md` |
| T10 | Deliver files / record workspace changes for a turn | Agent | `deliverables/*`, `attachment/*`, `spill/*`; `AGENTS.md` layout |

### Business Dictionary

Terms below are the canonical vocabulary from `docs/glossary.md` and `docs/architecture.md`.

| Term | Definition |
| --- | --- |
| Plugin | A Cordis `Service` object/function contributing services, events, and effects to `ctx` (`docs/cordis-primer.md`). |
| Context / service key | `ctx.<key>` such as `ctx.tools`, `ctx.llm`, `ctx.sessions`; plugins find services by key, not by importing implementations. |
| Capability seam | A swappable capability = Service Definition + Service Provider + Consumer; one role alone is not a seam (`docs/glossary.md#capability-seam`). |
| Effect / registration | An install through `ctx.effect()` or `ctx.on()` that returns a disposer; reload/teardown unwinds it (`AGENTS.md`). |
| Waterfall event | Around-middleware event; listeners receive `(...args, next)`, must call `next()` to delegate, or short-circuit by returning (`docs/cordis-primer.md`). |
| Profile | A named composition in the Harness home: an ordered list of bundles plus patches; shipped templates are `web`, `headless`, `sdk`, `sdk-minimal`, `acp` (`docs/architecture.md`). |
| Bundle | A distribution of Cordis config rows and the code they mount, patchable by layers above it; declared in `package.json` under `dsh.bundle` (`docs/architecture.md`). |
| Session / SessionEvent | The append-only durable event log and in-memory store owned by `core/session` (`ctx.sessions`); source of model history. |
| Turn | One drain of admitted input in a session, ending after the model and tools stop or a terminal policy intervenes (`docs/glossary.md#loop-hierarchy`). |
| Step | One model request plus the tool executions caused by its response; a turn has zero or more steps. |
| Agent / AgentLoop | `core/agent` owns the `Agent` interface, live registry, and `agent/*` events; `core/agent-loop` is the default driver (`ctx.agentLoop`). |
| Scope | Per-agent scoped-registration primitive (`core/scope`); a contribution is global or owned by one scope key (`docs/glossary.md#agent-scope`). |
| Tool | A model-facing capability registered on `ctx.tools`; its schema joins prompt assembly (`docs/architecture.md#core-packages`). |
| Human command | A slash-prefixed instruction run through `ctx.commands` without a model round trip (`docs/glossary.md#human-command`). |
| Approval / permission preset | One-shot allow/reject decision (`ctx.approval`) and a selector bundling sandbox mode with approval policy (`ctx.permissionPresets`). |
| Workspace | A named, ordered project grouping sessions by directory (`ctx.workspaceRegistry`); not a model-facing tool (`packages/workspace/README.md`). |
| Remote / Peer | Typed method calls from a Client environment to Host capabilities over a shared Connection; non-owner Peers are principals with roles (`packages/api/README.md`, `packages/api/remote-access/README.md`). |
| Model-visible means logged | Anything that reaches a model request must be reconstructable from the session log (`AGENTS.md`). |

## Component Level Business Descriptions (per package group)

These are business-level descriptions of each of the 56 `packages/*` groups; the exhaustive per-package inventory is in `component-inventory.md`. Group roles follow `packages/README.md`.

### Platform spine and runtime

- **core/** — Product API spine: sessions, prompt assembly, the tool registry/execution pipeline, Agent and AgentLoop services, scope primitive, and the native/PTC tool registries. Owns the durable `SessionEvent` log and `ctx.tools`/`ctx.agents`/`ctx.agentLoop`.
- **boot/** — Application boot glue: `.env` loading, fail-loud Loader guards, config resolution, HMR, plugin/bundle management (`plugin-manager`), and plugin market indexes. This is where profile composition is applied at runtime.
- **bundle/** — Installable `dsh --profile` patch layers: `base` (shared first layer), `web-app`, `headless`, `sdk-app`, `sdk-minimal`, `acp-app`. These define the shipped deployment compositions.
- **util/** — Zero-dependency shared utilities (branded ids, home paths, timeout, error, launch environment, official bundle lists); the most depended-upon group (47 groups depend on it).
- **typert/** — Type-graph generation, artifact loading, and runtime registry; the generated Remote metadata and Zod schemas behind the API Gateway.
- **test-support/** — Test infrastructure: testkits, keyless LLM replay, Loader smokes, session snapshots, remote mocks.

### Data, persistence, and state

- **session/** — Durable session data plane: persistence seam plus JSONL/SQLite backends, adjacent format migrations (v0..v4), projection seam and cache, titles, statistics, telemetry, checkpoint policy, and working directories.
- **session-query/** — Session retrieval: logical corpus, bounded reads, lineage, semantic filtering, SQLite FTS5 full-text search, log export.
- **storage/** — Non-session storage hub (`ctx.storage`) with JSON and SQLite KV backends plus the schema-validated domain data form.
- **workspace/** — The Workspace entity: durable named projects grouping sessions by directory; no model-facing tools or events.
- **attachment/** — Durable immutable attachment identity/validation and content-addressed local storage.
- **spill/** — Storage seam and policy for oversized tool text/results (save and return a locator).
- **settings/** — User-settings seam (`ctx.settings`): live plugin config projection and revisioned form edits persisted to profile patches.
- **identity/** — One anonymous installation id per Harness home, attached to telemetry, feedback, and DeepSeek requests for correlation without identifying the user.

### Execution capabilities (capability seams)

- **llm/** — LLM service interface (`ctx.llm`), DeepSeek adapter/providers (API key and account), pi-ai twin, retry policy, token meter, API request-field extensions.
- **fs/** — Filesystem seam (`ctx.fs`), local and sandbox-enforcing providers, observation/write policy over `fs/*` events, and model-facing read/write/edit/search tools.
- **shell/** — Bash executor seam (`ctx.shell`), local/sandboxed Bash and PowerShell providers, managed shell env, and model-facing Bash/pwsh tools.
- **subprocess/** — Managed process groups, bounded spill-backed output, escalated kills; local and Win32 primitives.
- **terminal/** — Persistent PTY seam with owner-scoped ids and a local shell backend.
- **ptc-runtime/** — Programmatic tool-call (PTC) execution seam and the sandboxed Node provider.
- **sandbox/** — Process-confinement seam (`ctx.sandbox`): bwrap/Landlock/Seatbelt/Windows ACL backends, per-call policy resolver, and one-time escalation. Same-world confinement only (shares host kernel); containers/microVMs/remote executors replace whole capabilities instead of registering here.
- **ssh/** — POSIX remote execution providers (filesystem, subprocess, sandbox) over a shared OpenSSH helper; the "remote sandbox" seam that moves execution to another host.
- **lsp/** — Language-server seam, generic stdio provider, and read-only `lsp` tool.
- **web/** — Web search/fetch seam (`ctx.web`) with DeepSeek and anonymous HTTP providers and model-facing tools.
- **skill/** — Skill provider registry, filesystem/Office providers, and the model-facing skill loader.
- **workflow/** — Workflow engine seam orchestrated in the shared sandboxed Node PTC runtime, plus the model-facing workflow tool.
- **browser-use/**, **computer-use/** — Exclusive named provider registrations for browser and desktop interaction.
- **document/** — Shared Office rendering/conversion/recalculation and model-facing Office tools.
- **deliverables/** — Explicit file delivery and per-turn workspace-change records (git snapshots) with comparisons.
- **context/** — Model-visible request context: workspace instructions, time/tmux context, file and session references.

### Agent collaboration and control

- **subagent/** — Subagent seam and providers (in-process fork/spawn, ACP, DSH SDK, Claude Code, Codex) plus delegation/control tools.
- **team/** — Shared task DAG/board and model-facing team tools for subagent trees.
- **jobs/** — Background-job registry (`ctx.jobs`) with owner isolation, polling, cancellation, and job control tools.
- **goal/** — Same-session durable goals, round driver, command, and tools.
- **schedule/** — Host-wide durable reminders/scheduled follow-ups and their tools.
- **plan/** — Logged per-agent plan mode with a reviewed exit.
- **preset/** — Per-session agent composition from preset `cordis.yml` files (persona, tool variants, isolate realms).
- **todo/** — The model-facing `todo_write` tool.
- **guard/** — Loop-hygiene guards: advisory repeat-call reminders and the `tools/execute` per-tool deadline enforcer. Not a security guard (see `packages/guard/README.md`).
- **compaction/** — Context compaction seam, token-meter-driven summarization, image offload, tool-result pruning, and the compact command.
- **feedback/** — Human feedback capture (message ratings, log-only command).
- **interaction/** — Human-collaboration plane: approval seam, permission presets, commands, user questions, ask-user tool, action cards.

### Product surfaces, integration, and governance-adjacent

- **api/** — Remote BFF (backend-for-frontend) assembly: Typert Gateway, controllers for session/settings/workspace/jobs/terminal/files, and method-level access control for non-owner Peers.
- **client/** — Web-GUI browser half: connection/authenticated RPC, remote-connection pairing, store/slots, and ~80 `ui-*` plugins. Product analytics here is desktop product event collection.
- **host/** — Web GUI host: HTTP(S) server, SPA dist serving, directory picking, authentication providers (token/desktop), plugin inventory, and product telemetry OTel export.
- **shared-texture/** — Abstract Host shared-texture service and Client bridge.
- **sdk/** — Out-of-process SDK: newline-delimited JSON-RPC stdio protocol, server plugin, and TypeScript client.
- **acp/** — Automation-only Agent Client Protocol (JSON-RPC stdio) server.
- **credentials/** — Credential-reference/record seam (`ctx.credentials`), file-backed local provider, and human authorization flows; configuration names secrets, providers own the values.
- **account/** — DeepSeek account sign-in and Host-only request credentials (`ctx.deepseekAuth`, `ctx.deepseekAccount`).
- **telemetry/** — Cordis OTel service for independent ordinary-event and byte-bounded Session-log channels.
- **mcp/** — External Model Context Protocol servers as native tools: client bridge, settings-driven manager fleet, connector accounts, resource tools.
- **connector/** — Plugins connecting third-party services (DingTalk, Feishu, WeCom, Linear, Notion, Tencent Docs/Meeting) through CLI apps or hosted MCP.
- **extensions/** — Agent runtime self-modification: read-only runtime API inspection, sandboxed Host/Client runners for model-written dual-half plugins, plugin recommendations.
- **experimental/** — 79 evaluated capabilities with no product-support commitment (voice/speech, CUA, forge, liveshare, webhooks, webworker runtime, worktree, auto-review, hooks bridges, etc.). Experimental status is independent of optional delivery (`packages/experimental/README.md`).
