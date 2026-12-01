# System Architecture

## System Overview

DeepSeek Harness is an all-plugin Cordis agent harness. Every part of the product is a plugin — including the model adapter, tool registry, session log, and the agent loop itself — so each is replaceable from configuration, and "there is no privileged core to patch" (`docs/architecture.md#cordis`). Plugins claim stable `ctx.<key>` services, declare dependencies via `inject`, communicate through typed events, and install contributions through reversible `ctx.effect()` / `ctx.on()` registrations that unwind on reload/teardown (`docs/cordis-primer.md`, `AGENTS.md`).

A running `dsh` is a plugin tree composed at boot from ordered layers: a **profile** lists **bundles**, each bundle inserts Cordis config rows, and later layers (profile patch, home patch, `--patch` overlays) replace a row's whole config or insert new rows. `dsh-base` is the shared first layer of `web`, `headless`, `sdk`, and `acp` profiles: model adapters, tools, persistence, sandbox and approval policy, settings, credentials, telemetry (`docs/architecture.md#profiles-and-bundles`, `packages/bundle/base/cordis.patch.yml`). Only named `dsh` profiles launch supported Node applications; package bins, direct in-process mounting, and demos are forbidden as application launchers (`AGENTS.md#application-launch`, `docs/architecture.md#application-launch`).

The spine services (`docs/architecture.md#core-packages`): `core/session` owns the append-only `SessionEvent` log (`ctx.sessions`), `core/system-prompt` prompt/tool-schema assembly (`ctx.systemPrompt`), `core/tools` the scoped tool registry and guarded execution pipeline (`ctx.tools`), `core/agent` the Agent interface/registry/`agent/*` events (`ctx.agents`), `core/agent-loop` the default driver (`ctx.agentLoop`), `core/scope` the per-agent scoped-registration primitive, `llm/llm` the message/stream vocabulary plus adapter seam (`ctx.llm`). Public APIs are pre-stable; released session data uses monotonic `SCHEMA_VERSION` and version-named adjacent migrations that never overwrite committed generations (`AGENTS.md`, `docs/architecture.md#session-log`).

## Architecture Diagram

```mermaid
flowchart TB
  subgraph Entry["Application entry (dsh profiles)"]
    CLI["apps/cli dsh"]
    DESKTOP["apps/desktop + desktop-host"]
    WEBAPP["apps/web frontend"]
    SDKAPP["sdk / acp clients"]
  end
  subgraph Boot["Composition and boot"]
    BOOT["boot app-boot, hmr, plugin-manager, config-editor"]
    BUNDLE["bundle base, web-app, headless, sdk-app, acp-app"]
  end
  subgraph Spine["Core spine (services)"]
    AGENT["core agent, agent-loop, scope"]
    SESSION["core session, system-prompt, tools"]
    TYPERT["typert + api gateway"]
  end
  subgraph Caps["Capability seams (providers and consumers)"]
    LLM["llm adapters"]
    EXEC["fs, shell, subprocess, terminal, sandbox, ssh, lsp, ptc-runtime"]
    TOOLS["tool-* model-facing tools, mcp, skill, web, workflow, subagent"]
  end
  subgraph Data["Data stores"]
    SESSLOG["SessionEvent log JSONL or SQLite"]
    STORAGE["storage JSON or SQLite KV"]
    ATTACH["attachment local content store"]
    OTEL["OTel telemetry channels"]
  end
  subgraph Surfaces["Client and remote surfaces"]
    HOST["host webserver, authentication, product-telemetry"]
    CLIENT["client connection, remote-connection, ui-* plugins"]
    REMOTE["api remotes, controllers, remote-access"]
  end

  CLI --> BOOT
  DESKTOP --> BOOT
  WEBAPP --> HOST
  SDKAPP --> BOOT
  BOOT --> BUNDLE
  BUNDLE --> AGENT
  BUNDLE --> SESSION
  AGENT --> SESSION
  SESSION --> TYPERT
  AGENT --> LLM
  AGENT --> TOOLS
  LLM --> AGENT
  EXEC --> TOOLS
  TOOLS --> EXEC
  SESSION --> SESSLOG
  SESSION --> STORAGE
  SESSION --> ATTACH
  SESSION --> OTEL
  HOST --> TYPERT
  TYPERT --> REMOTE
  REMOTE --> CLIENT
  HOST --> CLIENT
```

Text alternative (top to bottom): the `dsh` CLI, Electron desktop, Web frontend, and SDK/ACP clients enter through boot/composition (`boot/*`, `bundle/*`), which assembles the core spine (agent/loop/scope, session/system-prompt/tools, typert/gateway). The spine drives capability seams: LLM adapters, execution providers (filesystem, shell, subprocess, sandbox, SSH, LSP, PTC), and model-facing tools (MCP, skill, web, workflow, subagent). The spine persists to the session log (JSONL/SQLite), storage KV, attachments, and telemetry channels. The host webserver and Typert Remote controllers expose typed methods to the browser client.

## Component Descriptions

Grouped by architectural role. "Type" is the analysis classification used in `component-inventory.md`; dependencies are the strongest group-level edges computed from `package.json` `dependencies` + `peerDependencies` (full data in `dependencies.md`).

| Component (group) | Purpose | Responsibilities | Depends on (notable) | Type |
| --- | --- | --- | --- | --- |
| `core/` | Product API spine | Sessions, prompt assembly, scoped tool registry/pipeline, Agent/AgentLoop, scope | session, util, sandbox, llm | Infrastructure |
| `session/`, `session-query/`, `storage/` | Durable data plane | Event log, persistence backends/format migrations, projections, FTS search, KV storage | core, llm, storage, util | Infrastructure |
| `llm/`, `compaction/`, `context/` | Model-facing request pipeline | Adapter seam, retries, token meter, compaction, model-visible context | core, util, credentials, account | Application |
| `fs/`, `shell/`, `subprocess/`, `terminal/`, `sandbox/`, `ssh/`, `lsp/`, `ptc-runtime/` | Execution capability seams | Service Definitions + providers + consumers for workspace and process execution | core, sandbox, subprocess, util | Infrastructure / Application |
| `skill/`, `mcp/`, `web/`, `connector/`, `workflow/`, `subagent/`, `team/`, `jobs/` | Tool and delegation capabilities | Model-facing tools and external integrations | core, util, credentials, subprocess | Application |
| `interaction/`, `guard/`, `goal/`, `schedule/`, `plan/`, `preset/`, `todo/` | Control plane of a run | Approvals, permission presets, loop guards, goals, presets | core, interaction, sandbox | Application |
| `api/`, `typert/`, `sdk/`, `acp/` | Remote and out-of-process surfaces | Typed Remote gateway/controllers, JSON-RPC SDK/ACP servers | util, session, typert, core, client | Infrastructure |
| `host/`, `client/`, `shared-texture/` | GUI product | HTTP server, SPA, authentication providers, browser UI plugins | client, util, typert, credentials | Infrastructure |
| `boot/`, `bundle/` | Composition and launch | Profile/bundle resolution, HMR, plugin market/manager, config edits | util, client, core, api, host | Infrastructure |
| `account/`, `credentials/`, `settings/`, `identity/`, `telemetry/` | Product identity/config/observability | DeepSeek sign-in, secret storage, live settings, anonymous id, OTel channels | util, credentials, host, core | Infrastructure |
| `attachment/`, `spill/`, `deliverables/`, `document/`, `workspace/`, `feedback/` | Product data features | Binary attachments, output spill, deliverables, Office docs, workspaces, feedback | core, util, storage, fs | Infrastructure / Application |
| `extensions/`, `experimental/`, `browser-use/`, `computer-use/` | Extensibility and evaluated capabilities | Runtime self-modification, optional features | util, core, client, session | Application |
| `util/` | Zero-dependency primitives | Branded ids, home paths, timeouts, error, launch environment | (almost none) | Shared |
| `test-support/` | Test infrastructure | Testkits, LLM replay/mock, snapshots, Loader smokes | client, core, session, api | Test |

## Data Flow (a turn)

The turn flow is documented verbatim in `docs/architecture.md#turn-flow`; the sequence below is the model-facing spine of one turn (request -> agent-loop -> tools -> session log).

```mermaid
sequenceDiagram
  autonumber
  participant U as "Human or SDK client"
  participant A as "ctx.agents / Agent"
  participant L as "ctx.agentLoop"
  participant S as "ctx.systemPrompt + ctx.tools"
  participant LLM as "ctx.llm adapter"
  participant T as "tools waterfall and providers"
  participant J as "ctx.sessions SessionEvent log"

  U->>A: admit input, turn/start, claim next-step input
  A->>L: agent/created, inbox claim, start turn
  L->>S: agent/pre-step waterfall, assemble sections and ToolStep schemas
  S-->>L: system head and tool schemas
  L->>J: append system/message and user/message events, durable
  L->>LLM: agent/request waterfall, prepareCall, stream via llm/stream
  LLM-->>L: assistant-stream start, chunks, end
  L->>J: append assistant/message or assistant/attempt, durable
  L->>T: tool/call through tools/pre-execute, tools/execute, tools/post-execute
  T-->>L: tool/result
  L->>J: append tool events, durable
  L->>L: step/end; another request owed or next-step input starts next step
  L->>U: agent/turn-stopping, turn/end, transcript via session/event
```

Text alternative: input is admitted to an Agent; the loop claims a next-step input, assembles prompt sections and tool schemas, commits durable system/user messages, binds and streams the LLM call, commits the assistant message/attempt, runs each tool call through the `tools/*` waterfall and providers, commits tool results, and repeats steps until nothing is owed. Durable `turn/*`, `step/*`, `system/message`, `user/message`, `assistant/message`, `assistant/attempt`, and `tool/*` events go to the session log; live extension points are `agent/*` and capability events. `agent/pre-step`, `agent/request`, `llm/stream`, and the three `tools/*` events are waterfalls whose listeners must call `next()`; `agent/turn-stopping` is serial with no `next()` (`docs/architecture.md#turn-flow`). `deriveMessages()` projects model history from the log; anything reaching a model request must be reconstructable from it ("model-visible means logged", `AGENTS.md`).

## Integration Points

- **LLM providers**: register an adapter on `ctx.llm` (DeepSeek account/API key, pi-ai twin); `agent/request` and `llm/stream` are waterfalls. Sources: `docs/architecture.md#where-new-behavior-goes`, `packages/llm/README.md`.
- **Model Context Protocol**: `mcp/mcp-client` connects MCP servers and registers their tools on `ctx.tools`; `mcp-manager` runs a settings-driven fleet; connector packages (Linear, Notion, Tencent Docs) authorize hosted MCP servers through the MCP manager's OAuth accounts (`packages/mcp/README.md`, `packages/connector/README.md`).
- **Remote API (BFF)**: `api/remotes` chooses exposed Host capabilities; `api/gateway` carries typed unary calls, multiplexed streams, uplinks, and forwarded events over the shared Connection; controllers own session/settings/workspace/terminal/job/file behavior (`packages/api/README.md`, `docs/api-gateway.md`). Typert (`typert/*`) generates Remote metadata and Zod schemas from TypeScript.
- **Client authentication**: `host/authentication-token` (launch-token URL -> signed Cookie, `/connect` API credentials) and `host/authentication-desktop` (private Desktop channel) register on `ctx.connection.authentication`; `client/remote-connection` adds QR/private-link browser pairing with owner approval (`packages/host/README.md`, `packages/client/remote-connection/README.md`).
- **Out-of-process**: `sdk/server` serves newline-delimited JSON-RPC stdio; `sdk/client` drives it; `acp/acp` drives agents over ACP JSON-RPC stdio. Python SDK launches `dsh --profile sdk` (`docs/architecture.md#application-launch`, `python/README.md`).
- **External webhooks/im/connector services**: experimental `webhook`/`webhook-github`, `im`, and `connector/*` packages; `web/*` search/fetch providers; `experimental/environment-ssh` for remote execution environments.
- **Subagent products**: `subagent-acp`, `subagent-dsh-sdk`, `subagent-claude-code`, `subagent-codex` delegate to other agent runtimes (`packages/subagent/README.md`).
- **Telemetry/OTel**: `telemetry/otel` creates ordinary-event and byte-bounded Session-log OTLP channels; `host/product-telemetry-otel`, `session/session-telemetry-otel`, `client/product-analytics` are consumers (`packages/telemetry/README.md`, `docs/subsystems/otel.md`).

## Deployment Model

Only `dsh` profiles launch supported Node applications (`AGENTS.md`, `docs/architecture.md#application-launch`). Shipped choices:

| Deployment | Entry | Composition | Notes |
| --- | --- | --- | --- |
| CLI / one-shot | `apps/cli` (`dsh` bin), `dsh --profile headless "task"` | `bundle/base` + `bundle/headless` | No Host, HTTP, or browser layer; direct Agent/Session runner. Source launch runs through `node --import tsx/esm` (`package.json` `dsh` script). |
| Web | `dsh --profile web` / `apps/cli` + `apps/web` frontend | `base` + `bundle/web-app` | Host HTTP(S) server (`host/webserver`, `host/frontend-static`) serves built Web assets; browser `client/*` talks over authenticated Connection + Typert Remote. Listens on an OS-assigned port by default. |
| Desktop | `apps/desktop` (Electron) + `apps/desktop-host` | reserved `$DSH_HOME/profiles/desktop` | Electron starts the private Desktop Host in Electron Node mode; the Host invokes the shared CLI profile runner and complete Web application; Node IPC carries boot injections/readiness/fatal errors/shutdown (`docs/architecture.md#desktop-application`). Ships its own exact dsh runtime in signed resources. |
| SDK | `dsh --profile sdk` (or `sdk-minimal`) | `base` + `bundle/sdk-app`, or standalone `bundle/sdk-minimal` | Stdio JSON-RPC server; TypeScript SDK resolves a same-version `dsh` dependency and selects `sdk`. Python runtime wheel packages the normal CLI. |
| ACP | `dsh --profile acp` | `base` + `bundle/acp-app` | Automation-only Agent Client Protocol server over JSON-RPC stdio; automation handles its own approvals. |

Config is layered (`cordis.patch.yml` + home patch + `--patch` overlays); `cordis.yml` allows `!!js` expressions under plugin `config` and entry `disabled` only, and other metadata stays literal (`AGENTS.md`, `docs/cordis-primer.md#loader-configuration`). HMR is enabled config-only in base, disabled in headless/SDK/ACP. `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` / root `.env` feed real-API runs; `SAFETY.md` states the product is experimental and not a security control for untrusted workloads. The sandbox is same-world (shares host kernel/filesystem); containers, microVMs, and remote executors replace whole capabilities (`packages/sandbox/README.md`). SSH/environment providers supply remote POSIX execution.

## Enterprise Plug-in Seams

### Documented extension points (the mechanisms a port should use)

Per `AGENTS.md`, `docs/architecture.md#where-new-behavior-goes`, `docs/glossary.md#capability-seam`, and `docs/cordis-primer.md`:

1. **Capability seams (Service Definition / Service Provider / Consumer)**: a swappable capability with all three roles; a single role is not a seam. The Service Definition is a Cordis `Service` owning `ctx.<key>` and vocabulary (an abstract class or concrete registry, never a TS `interface`); providers implement it; consumers inject it. New capabilities must design all three roles, and extension plugins depend on Service Definitions, never concrete providers. Canonical example: `shell/shell` (Definition) / `shell/bash-local`, `shell/bash-sandbox` (Providers) / `shell/tool-bash` (Consumer). Adding a provider swaps the whole product.
2. **Waterfall events (around-middleware)**: listeners receive `(...args, next)` and MUST call `next()` to delegate; returning without it short-circuits and owns the decision. Request/tool interception points: `agent/pre-step`, `agent/request`, `agent/request-error`, `llm/stream`, `tools/pre-execute`, `tools/execute`, `tools/post-execute`, `approval/request`, `connection/request`, `fs/write-intent`, `fs/edit-intent`, `fs/delete-intent` (`docs/event-producer-consumer.md`). Policy listeners that only annotate must delegate.
3. **Registries returning disposers**: registrations are effects — every contribution goes through `ctx.effect()` / `ctx.on()`, and a registry's `register()` returns the disposer (directly or through a documented registration handle). Examples: `ctx.tools` (scoped tool registry), `ctx.commands`, `ctx.jobs`, `ctx.llm` adapter registry, `ctx.sessionProjections`, `ctx.skills`, `ctx.subagents`, `ctx.directoryPicker`. `ctx.remoteAccess.registerPolicy(kind, policy)` is explicitly "a Cordis effect of the caller's fiber" (`packages/api/remote-access/README.md`).
4. **Typed events with declaration merging**: three domains — durable Session events (`session/event`, extend `SessionEventMap`), live Agent events (`agent/*`), and capability events (`fs/*`, `tools/*`, `telemetry/*`). Event JSDoc needs `@mode` and payload `@param`; dispatch modes are emit/waterfall/parallel/serial/bail. New model-visible inputs require a Session event, and model-visible content must be reconstructable from the log.
5. **Other seams from the extension table**: `ctx.webhookRuntime` trusted rules, `ctx.goals`, `ctx.sessionTitle` (sole provider), `SessionPersistence` (`create/open/stat/list/export`), `ctx.agents` per-agent `agent.ctx` scope (global vs scoped registrations), agent presets with `isolate` realms, and `ctx.sessionProjections` fold helpers.
6. **Composition seams**: profiles + bundles + patches. A new enterprise control plane would most naturally be a bundle/patch layer plus plugins, following "plugins, not loop changes": changing `agent-loop` itself requires updating `docs/architecture.md`. Config tunables must be validated `Config` fields changeable from `cordis.yml`, never hardcoded `DEFAULT_*` constants (`AGENTS.md`).

### What already exists here, precisely (for an enterprise-feature port)

Porting "enterprise-grade features" must account for the following **existing, but single-user/local, primitives**. None of them is a multi-tenant admin control plane, and `SAFETY.md` explicitly disclaims a security boundary.

| Concern | Already covered — precisely | What is NOT present |
| --- | --- | --- |
| **Authentication (authn)** | `host/authentication-token` (launch-token URL -> signed Cookie, `/connect` API credentials), `host/authentication-desktop` (Desktop private channel), `client/connection` (`/api` trust fence, request envelopes), `client/remote-connection` (QR/private-link pairing, owner-approved). `account/deepseek-auth` authenticates one DeepSeek *API request* (API key vs account sign-in), not a product user. | No user accounts/directory, SSO/OIDC/SAML, service identities, or per-user login to the harness itself. Browsers are authenticated as Peers of one Host via tokens/cookies. |
| **Authorization (authz)** | `api/remote-access` is the strongest existing piece: method-level access control for non-owner Peers, with roles = action sets over resource kinds, policies per non-owner principal kind, `decide()` on every Gateway call, `allows()` list filtering, and per-Peer access snapshots. The owner (`{ kind: 'owner' }`) is never checked. `docs/architecture.md` notes `remote-access` is mounted beside `typert-gateway` in base. | No admin policy console, no RBAC/ABAC store for human users, no organization/tenant hierarchy. Policies are registered programmatically by business packages; even `session/attachment` access is store-wide (the README recommends separate Host instances/`DSH_HOME` for separate image stores). |
| **Approval / policy** | `interaction/user-approval` (one-shot `ctx.approval` decision over `approval/request` waterfall, fail-closed), `interaction/permission-presets` (bundles sandbox mode + approval policy into a Permissions selector, written through to session events), `sandbox/sandbox-policy` (per-call/deployment mode resolver), `fs/fs-observation-policy` (read-before-edit/version guards over `fs/*`), `experimental/auto-review` (per-tool LLM authorization review for the Auto preset), `guard/timeout-policy` (per-tool deadline), `guard/repeat-tool-reminder` (advisory loop reminder). | No budgets, quotas, rate limits, spend caps, or centrally administered approval policies. `guard` is loop hygiene, not a security guard. Timeout is a deadline enforcer. |
| **Secrets / credentials** | `credentials/credentials` (abstract `ctx.credentials` seam; config names secrets, providers own values), `credentials/credentials-local` (private `$DSH_HOME/.credentials.yaml` / `$DSH_HOME/.env`, same-OS-user readable, env fallback), `credentials/authorization` (human-mediated flows, `ctx.authorization`), `client/ui-secret-mask` (Web display masking), `account/deepseek-account` (stored grant). | No vault/KMS integration, no per-principal secret scoping, no rotation policy, no secret audit trail beyond `credentials/record-updated` events. |
| **Multi-user / identity** | `identity/anonymous-user-id` is one *anonymous installation* id per Harness home, for telemetry/feedback/DeepSeek request correlation. `client/remote-connection` + `api/remote-access` model non-owner **Peers** (viewers) with role grants; `experimental/liveshare` shares a Session at view or bounded-write tier through a Relay. `jobs`, `terminal`, `sessions` have owner isolation by id. | No named users, tenants, organizations, teams-as-identity, or per-user data partitioning. One Host owns one `$DSH_HOME`; separation requires separate Host instances with separate `DSH_HOME`. |
| **Audit / observability** | `telemetry/otel` (ordinary-event and byte-bounded Session-log OTLP channels), `session/session-telemetry` + `session-telemetry-otel` (redaction, feedback-authorized Session-log export), `host/product-telemetry-otel`, `client/product-analytics`, `llm/token-meter` (replay-aware token measurement), `session/session-stats`, `feedback/*`, `session-query/*` (FTS search/export). The SessionEvent log is itself a complete durable audit of model-visible facts. | No immutable tamper-evident audit sink, no compliance retention/WORM, no admin audit viewer, no SIEM export of authorization decisions. Telemetry is feedback/consent-authorized product analytics, not a compliance trail. |
| **Resource / MCP / skill governance** | `mcp/mcp-manager` (settings-driven fleet: add/edit/enable/disable/delete, status, restart, probe), `mcp/mcp-client` (per-connection tools on `ctx.tools`, environment scrubbing), `mcp/mcp-account` (connector OAuth accounts), `skill/*` (provider registry + model-facing loader), `boot/plugin-manager` + `boot/plugin-market` + `util/official-bundles` (install/enable/disable installed plugins, market indexes, protected packages), `extensions/*` (runtime self-modification with a sandboxed host-half runner). `preset/*` gives per-session capability composition (`isolate` realms). | No allowlist/denylist registry, no centrally enforced "approved MCP servers/skills", no per-tenant resource quotas, no signed-package verification policy beyond the plugin market's pinned install arguments. |
| **Package / process isolation** | `sandbox/*` confines *same-world* processes: read-only / workspace-write / danger-full-access modes, bwrap/Landlock/Seatbelt/Windows-ACL backends, fail-closed, one-time user-approved escalation; `fs/fs-sandbox` fences writes; `shell/bash-sandbox`/`pwsh-sandbox` wrap argv; `extensions/cordis-host-runner` sandboxes model-written host-half plugins; `ptc-runtime-node` runs PTC in a VM; `experimental/webworker-runtime` is a browser-only in-memory VFS runtime. | No containers, microVMs, gVisor, or strong kernel isolation; `packages/sandbox/README.md` says these "replace whole capabilities instead of registering here". `SAFETY.md`: sandbox "does not guarantee isolation"; not a sole security control. |
| **Remote hosting / remote sandbox** | `api/*` + `typert/*` provide the remote BFF, `host/webserver` the HTTP surface, `client/remote-connection` browser pairing. `ssh/*` provides POSIX remote filesystem/subprocess/sandbox providers; `experimental/environment*` (local/SSH execution environments with host callbacks, strict host-key checking) and `subagent-dsh-sdk`/`acp` are out-of-process execution paths. | No multi-host fleet, no remote worker pool control plane, no server-side tenancy, no load balancer/auth gateway. Remote is a browser-to-one-Host connection or an execution provider swap. |

Port guidance: an enterprise control plane would most likely be a new profile/bundle layer plus plugins that (a) register a `RemoteAccessPolicy` per new principal kind on `ctx.remoteAccess` for admin authz, (b) contribute waterfall listeners on `agent/pre-step` and `tools/pre-execute` for budgets/privacy policy short-circuits, (c) own a new Service Definition seam for tenant/principal identity that `account`, `credentials`, and `session` providers consume, and (d) emit durable Session events for every model-visible policy decision. Do not add hardcoded tunables, do not patch `agent-loop` without updating `docs/architecture.md`, and register all contributions as `ctx.effect()`/`ctx.on()` disposers (`AGENTS.md`).
