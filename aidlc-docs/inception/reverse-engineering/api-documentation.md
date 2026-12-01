# API Documentation

Public surfaces an enterprise plugin (admin control plane, MCP/skill resource governance with OAuth, multi-principal identity, approval/budget/privacy policy, audit/observability, package isolation) would use or extend in `D:\code\deepseek-harness` at version `0.2.3-alpha.3`. All signatures below are at JSDoc level and were verified against the named source files. This is a READ-ONLY survey; nothing here was modified.

Text alternative for the diagram below: a Client calls `/api` over HTTP; the Gateway asks `remoteAccess.decide()` and resolves Typert resources before invoking a `@Remote` method on a controller `TypertRemoteService`; the controller reads Host services (`settings`, `credentials`, `authorization`, `tools`, `session`). The SDK is a separate newline-delimited JSON-RPC transport over stdio.

```mermaid
flowchart LR
    CLIENT["Web or Desktop Client"]
    API["Gateway /api POST"]
    ACCESS["remoteAccess decide and allows"]
    REMOTE["TypertRemoteService @Remote method"]
    SVC["Host services settings credentials authorization tools session"]
    SDK["SDK JSON-RPC over stdio"]
    CLIENT --> API
    API --> ACCESS
    ACCESS --> REMOTE
    REMOTE --> SVC
    SDK --> SVC
```

## HTTP / BFF API (`packages/api`, `packages/typert`, `packages/host`, `packages/client`)

### Programming model

Typert is the Remote API generator (`docs/api-gateway.md`, `docs/cookbook/adding-a-remote-api.md`). A Host controller extends `TypertRemoteService` (from `@deepseek-ai/dsh-typert-registry`) and marks methods with `@Remote('list')` or `@Remote({ mode: 'stream' })`. `@RemoteScope(key)` binds a resource scope; `TypertLookupMap` / `ctx.typert.lookups` and `resources` readers supply access-control lookups. Generation emits `typert.host.js`, `typert.host.d.ts`, `typert.remote-client.js`, `typert.remote-client.d.ts[.map]` before compile (`pnpm run build:lib`). A controller package exports `./typert` (Host) and `./remote` (Client) faces pointing at the generated `lib/typert.*`. There are **68** `@Remote(` occurrences across `packages/api`.

A Client half injects `['remote', 'remote.<namespace>']` and calls `ctx.remote.<namespace>.<method>()` returning `RemoteResult<T>`; `isRemoteFailure` narrows the failure. `TestRemote` comes from `packages/test-support/client-test-runtime`. Failures are `RemoteError` with codes declared by declaration merging into `RemoteErrorDetailsMap` (e.g. `packages/api/gateway/src/remote-error-codes.ts`, `packages/api/settings-controller/src/types.ts:11`, `packages/api/session-controller/src/types.ts:174`, `packages/api/job-controller/src/types.ts:42`, `packages/api/remote-access/src/types.ts:119`), keyed as `'<domain>/<reason>'`.

### Transport

`packages/api/gateway/src/index.ts:257` registers the `'/api'` route. Runtime invocation: `connection.rpc.call('/api', '<namespace>/<method>', { args }, signal)` → `POST /api/<namespace>/<method>` (`docs/api-gateway.md`). `packages/client/connection/src/rpc-host.ts:143` exposes `createSharedFetchHandler(channel: '/api')`; `API_PATH = '/api'` is in `packages/client/connection/src/api-path.ts`, `CONNECT_PATH = '/connect'`. Browser-trust fencing lives in `packages/client/connection/src/api-request-trust.ts` (`isTrustedApiRequest`, `trustedHosts`, `assertTrustedAuthority`); a `POST /api` with an untrusted `Origin` is rejected. Streams use `@Remote({ mode: 'stream' })` and `/api/remote.mux`. Gateway denies are reported as `gateway/peer-disposed`, `gateway/lookup-unavailable`, `gateway/internal`, `gateway/bad-request`, `gateway/cancelled`. Layering is `remotes → gateway → connection → webserver`.

### WebServer routing and authentication seat

`packages/host/webserver/src/index.ts`: `export class WebServer extends Service` with `register(route: WebRoute | WebResourceRoute): () => void` (line 520) and `registerFallback(...)` (line 552). Types: `WebRoute { kind: 'exact' | 'prefix', path, auth?, handler }`, `WebResourceRoute`, `WebAuthRequest`, `WebAdmission = { kind: 'allow'; peer?: PeerScope } | { kind: 'deny'; status: 401 | 403 | 503 }`, `WebAuthenticationRule = WebAuthPolicy | ((request) => WebAuthPolicy)` with policies `'required' | 'anonymous' | 'deny'`, and the `webserver/authorize` waterfall event (line 60). Helpers: `isWildcardHost`, `isLoopbackHost`, `normalizeBindAddress`, `bindUrlHost`. Events `webserver/request`, `webserver/upgrade` are waterfall chains (a listener must call `next()`).

## JSON-RPC SDK (`packages/sdk`)

Newline-delimited JSON-RPC over stdio. Protocol types in `packages/sdk/protocol/src/types.ts`; server dispatch in `packages/sdk/server/src/server.ts`; client API in `packages/sdk/client/src/api.ts`.

| Map | Members |
| --- | --- |
| `HarnessSdkRequestMap` (line 216) | `initialize`, `session/prompt`, `session/query`, `session/resume`, `session/wait`, `session/working-directory/get`, `session/working-directory/set`, `shutdown` |
| `HarnessSdkClientRequestMap` (line 246) | `approval/request` → `ApprovalRequestResult { outcome: 'allowed-once' | 'rejected' | 'cancelled' }` |
| `HarnessSdkHostRequestMap` (line 60) | `user-question/ask` |
| `HarnessSdkNotificationMap` (line 200) | `user-question.cancelled`, `session.event`, `session.status`, `session.query.completed`, `subagent.started`, `subagent.finished` |

`InitializeParams { cwd, approvalRequests?, provider, model, reasoningEffort?, maxTokens?, capabilities?: { userQuestions?: boolean } }`; `InitializeResult { serverInfo: { name: 'deepseek-harness-sdk-runtime', version } }`. `DeepSeekHarness implements AsyncDisposable` with `start()`, `session(sessionId?)`, `resumeSession(...)`, `run(input, options?)`, `close()`, `get client()`; `HarnessSession { getWorkingDirectory(), setWorkingDirectory(path), run(...) }`; `validatedSessionEvent` and `finalResponse` helpers. A Python SDK projection also exists (`python/`, `scripts/snapshots/python-sdk-single-exe/`); changes to the loop, session lifecycle, or `SessionEventMap` must update both SDK expected outputs in the same PR (`docs/testing.md#when-a-snapshot-test-is-required`).

## Host / Client (GUI) surfaces

- Client packages declare `dsh: { client: { inject: [...], platform: 'web' } }` and `exports["./client"]`; they extend `tsconfig.base.client.json` and build through `packages/client/tsdown.client.ts`. Example: `packages/client/ui-settings/package.json`.
- The Web Client Chat node exposes a `tool.call.toolview` slot for custom tool cards; Host presenters must stay pure and Web cards derive from raw events plus persisted result metadata (`docs/cookbook/adding-a-tool.md`).
- Client UI copy is locale-owned: route product text through typed dictionaries and `t`; `scripts/verify-client-ui-i18n.ts` rejects hardcoded copy. Plugin titles/descriptions are sentence case in `locale/en.json` (plus zh/ja/es/fr/de/ru/pt).
- Official plugin artwork uses `.agents/skills/dsh-official-plugin-artwork/SKILL.md`; `scripts/verify-package-meta.ts` checks Node resource exports and publication selections.

## Session event map and `SESSION_FORMAT_VERSION`

- `packages/core/session/src/types.ts:90`: `export const SESSION_FORMAT_VERSION = 4`. `SessionHeader { readonly version: typeof SESSION_FORMAT_VERSION; readonly id: SessionId; readonly createdAt: number; readonly cwd?: string; readonly parentSession?: SessionId; readonly isSeeded: boolean; readonly origin?: SessionOrigin; ... }`.
- `export interface SessionEventMap` (line 302) is **merge-extensible**: it is the extension point for new session-visible records (`'turn/start'`, `'turn/end'`, `'step/start'`, `'step/end'`, `'user/message'`, `'developer/message'`, `'system/message'`, `'assistant/message'`, `'session/end-seed'`, …). `SessionEventType = keyof SessionEventMap`; `SurfaceEventType = 'system/message' | 'developer/message' | 'user/message' | 'assistant/message' | 'tool/result'`; `SurfaceOp = 'append' | { op: 'replace'; startSeq; endSeq }`.
- `SessionEvent<T>` is a discriminated union with `seq`, `time`, `data`, optional `ignorable?: true`, and conditional `surfaceOp` / `sourceEventSeqs` (lines ~511-539). `SessionEventMap` members are **required-on-read** unless the envelope carries `ignorable: true` (`AGENTS.md`).
- `PluginRecordType = \`plugin:${string}\`` and `export interface PluginRecordMap {}` (line 557) are the merge-extensible plugin record seam; a plugin record has `readonly type`, `readonly seq`, `readonly time`, `readonly data`. `packages/core/session/src/known-event-types.ts` enumerates every `SessionEventMap` member and must be updated with new ones. `packages/core/session/src/validation.ts` rejects a record whose `version !== SESSION_FORMAT_VERSION`.
- Rules (`AGENTS.md`, `docs/session-format-status.md`, `.agents/notes/implemented/process/2026-10-08-session-reader-compatibility-review.md`): bump `SESSION_FORMAT_VERSION` **only** when existing discriminators cannot prevent unsafe interpretation; same-version changes require safe reader behavior; an adjacent migration may add a version-named successor but never move/overwrite/delete committed generations; predecessors imply neither fallback nor downgrade support. Sources of truth: the constant, `scripts/gen-session-format-catalog.ts`, and `docs/persistence-changes/finalized/v4.json` (`latestFinalizedVersion: 4`, `latestReleasedVersion: 4`, `evidenceTag: dsh-v0.2.0-rc.2`). An alpha/RC already establishes released obligations. Acknowledge declared persistence-type changes (`docs/cookbook/reviewing-persistence-type-changes.md`) and record every externally perceptible breaking change in an upgrade guide.
- **Model-visible ⟺ logged**: any new model-visible input requires a session event. Follow `.agents/skills/dsh-session-projection/SKILL.md` when creating or reviewing a projection.

## Settings service API

`packages/settings/settings/src/index.ts` — `export class SettingsForms extends Service`, `static inject = ['configEditor', 'profileContext']`, `super(ownerContext, 'settings')`, `export default SettingsForms`.

| Member | Signature (JSDoc level) |
| --- | --- |
| `configure` | `configure(presentation: { auto?: boolean }, owner?: Fiber): () => void` |
| `writable` | `get writable(): boolean` |
| `documentPath` | `get documentPath(): string` |
| `prepareDocument` | `prepareDocument(): Promise<string>` |
| `describe` | `describe(options?: SettingsDescribeOptions): SettingsDescriptor[]` |
| `update` | `update(ns: string, patch: object, expectedRevision?: number): Promise<void>` |
| `replace` | `replace(ns: string, section: object, expectedRevision?: number): Promise<void>` |
| `mutate` | `mutate(ns: string, ops: readonly SettingsPathOp[], expectedRevision?: number): Promise<void>` |

`SettingsConflictError extends Error` with `readonly code = 'SETTINGS_CONFLICT'`. `packages/settings/settings/src/types.ts` defines `SettingsNamespace = Branded<'SettingsNamespace'>`, `SettingsNamespaceView`, `SettingsPathOpView`, `SettingsDescribeValue`, `SettingsSecretView`, and the merged `Events` member `'settings/document-updated'(ns: SettingsNamespace, revision: number): void` with `@mode emit`. Remote half: `packages/api/settings-controller/src/index.ts` (`SettingsController extends TypertRemoteService`) exposes `@Remote describe()`, `update(...)`, `replace(...)`, `async mutate(...)`, `async openSettingsDocument(signal): Promise<SettingsDocumentOpenValue>` and maps `SETTINGS_CONFLICT` to `RemoteError('settings/rejected', ...)`. Live settings cards use `Volatile<T>` (`z.string().volatile()`) and `loader/volatile-update` (`docs/cookbook/adding-a-settings-card.md`).

## Credentials and authorization API

### Credentials (`packages/credentials/credentials/src/index.ts`)

Exports: `credentialRef(value: string): CredentialRef`, `isCredentialRefName(value): boolean`, `isCredentialKeySegment(value): boolean`, `credentialKey(scope, id): CredentialKey`, `parseCredentialKey(value): CredentialKey`, `credentialKeyScope(key): string`, `credentialKeyId(key): string`, `resolveCredentialRef(ctx, ref): Promise<string | undefined>`, `credentialRefConfigured(ctx, ref): Promise<boolean>`. Types: `ResolvedCredential`, `CredentialRecordInfo`, `CredentialRecordEntry`.

`export abstract class CredentialProvider extends Service` defines the seam a credential/OAuth provider implements:

| Member | Signature |
| --- | --- |
| `resolve` | `abstract resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined>` |
| `describe` | `abstract describe(ref: CredentialRef): Promise<CredentialInfo>` |
| `set` | `abstract set(ref: CredentialRef, value: string): Promise<void>` |
| `unset` | `abstract unset(ref: CredentialRef): Promise<void>` |
| `readRecord` | `abstract readRecord(key: CredentialKey): Promise<CredentialRecord | undefined>` |
| `describeRecord` | `abstract describeRecord(key: CredentialKey): Promise<CredentialRecordInfo>` |
| `listRecords` | `abstract listRecords(): Promise<readonly CredentialRecordEntry[]>` |
| `modifyRecord` | `abstract modifyRecord(...): Promise<CredentialRecord | undefined>` (the only correct write path) |
| `deleteRecord` | `abstract deleteRecord(key: CredentialKey): Promise<void>` |
| `notifyUpdated` | `protected notifyUpdated(ref: CredentialRef): void` (contained dispatch; sync throw / async rejection is logged, not propagated) |

### Authorization (`packages/credentials/authorization/src/index.ts`)

`export class AuthorizationService extends Service`, `static inject = ['credentials']`, `super(ctx, 'authorization')`; declaration merging adds `Context.authorization` and `Events['authorization/settled'](key, settlement)` with `@mode emit`. `AuthorizationError extends HarnessError` (codes `DUPLICATE_FLOW`, `NO_FLOW`, `UNKNOWN_METHOD`, `ALREADY_IN_FLIGHT`, `NOT_COMMITTED`, `CANCELLED`); `AuthorizationDeclinedError` subclass.

| Member | Signature |
| --- | --- |
| `registerFlow` | `registerFlow(flow: AuthorizationFlow): () => void` (throws `DUPLICATE_FLOW` when the key is claimed) |
| `list` | `list(): readonly AuthorizationEntry[]` |
| `describe` | `describe(key: CredentialKey): AuthorizationEntry | undefined` |
| `cancel` | `cancel(key: CredentialKey): void` |
| `begin` | `begin(request: AuthorizationRequest): Promise<AuthorizationOutcome>` (throws `NO_FLOW` when nothing claims the key) |

Interfaces: `AuthorizationSession { readonly method; readonly signal; commit(record): Promise<void>; notify(notice): void; prompt(prompt): Promise<string> }`; `AuthorizationFlow { key, label, methods: readonly [AuthorizationMethod, ...], run(session): Promise<void> }`; `AuthorizationInteraction { notify, prompt }`; `AuthorizationRequest { key, method?, interaction, signal? }`. Wire-safe types in `types.ts`: `AuthorizationMethod`, `AuthorizationNotice`, `AuthorizationPrompt` (text/secret/select), `AuthorizationStatus = 'authorized' | 'cancelled'`, `AuthorizationSettlement`, `AuthorizationOutcome`. This is the seam for OAuth-style interactive authorization flows.

## Identity, multi-principal, and access control

- `packages/identity/anonymous-user-id/src/index.ts`: `getOrCreateAnonymousUserId(options)` returns a `Branded<'AnonymousUserId'>` UUID persisted in a per-home `.anonymous-user-id` file via `resolveDshHome`. This is anonymous local identity, **not** an enterprise principal directory.
- `packages/typert/protocol/src/types.ts:455`: `export interface PrincipalMap { /** local user who owns this Host */ owner: { readonly kind: 'owner' } }` is **merge-extensible** — "each driver declares its own entry. Every entry is a JSON value with a unique literal `kind`, carries no credential, and is safe to persist in a Session log." `export type Principal = PrincipalMap[keyof PrincipalMap]` (line 461); `principalOf(invocation)` in `packages/typert/protocol/src/principal.ts:14`. A multi-principal port extends `PrincipalMap` with new `kind` entries and provides a `PeerScope` per connection.
- `packages/api/remote-access/src/index.ts`: `export class RemoteAccessService extends TypertRemoteService`, adds `Context.remoteAccess`. Methods:

  | Member | Signature |
  | --- | --- |
  | `registerPolicy` | `registerPolicy<K extends Exclude<keyof PrincipalMap, 'owner'>>(kind: K, policy: RemoteAccessPolicy<PrincipalMap[K]>): () => void` (line 153) |
  | `decide` | `decide(request: RemoteAccessRequest<Principal>): RemoteAccessDecision` (line 199) — owner and `remoteAccess/follow` short-circuit to allow |
  | `allows` | `allows(resource: RemoteAccessResource): boolean` (line 235) — called from a Remote method to filter list results |
  | `follow` | `@Remote({ mode: 'stream' }) async *follow(signal: AbortSignal): AsyncIterable<RemoteAccessFrame>` (lines 269-270) — streams each Peer's access snapshot |

  `RemoteAccessDecision = { kind: 'allow' } | { kind: 'deny', reason }`; `FOLLOW_ACTION = 'remoteAccess/follow'`. Types in `packages/api/remote-access/src/types.ts`: `RemoteAccessEndpoint = \`${string}/${string}\``, `RemoteAccessAction = RemoteAccessEndpoint | \`event:${string}\``, `RemoteAccessRequest<P>`, `RemoteAccessPolicy<P>`, `RemoteAccessGrant`, `RemoteAccessFrame`, `RemoteErrorDetailsMap`. `packages/typert/protocol/src/remote-access.ts` defines `RemoteAccessResourceKind = 'global' | TypertResourceKind`, `RemoteAccessResource`, `RemoteAccessResourceOf<K>`. `packages/api/gateway/src/access.ts` collects resources from invocations. `docs/api-gateway.md` describes `api-remote-access` as: "Decides which Remote methods a non-owner Peer may call through business-registered role-based policies, filters list results, and streams each Peer's access snapshot; the Gateway requires it." **This is the primary seat for porting role-based admin authorization.**
- `packages/host/authentication-token/src/index.ts`: `name = 'host-authentication-token'`, `inject = ['connection', 'connection.authentication', 'credentials']`, `Config` with `cookieMaxAgeDays: z.natural().min(1).default(30)`, `apply(ctx, config)` calls `ctx.connection.createPeer({ principal: { kind: 'owner' } })`, `ctx.connection.authentication.register({ authenticate(request) {...} })`, registers the exact `CONNECT_PATH` route with `auth: 'anonymous'`, and listens on `webserver/request` / `webserver/upgrade`. `packages/host/authentication-desktop` is the Desktop Host parent-process credential variant. These are the existing authentication hooks; there is no generic IdP/SSO provider in the tree.

## Tool guard, approval, and policy hooks

- `packages/core/tools/src/index.ts`: `export class ToolsService extends Service implements ToolRegistry` with `register(tool: ToolDefinition): () => void` (166), `include(registry)` (222), `restrict(filter: ToolRestriction): () => void` (271), `get(name, scope?)`, `getAll(scope?)` (385), `setRoot(registry)` (433), `async execute(input: ToolBatchInput): Promise<ToolBatchResult>` (506), `guard(guard: ToolGuard): () => void` (533), `checkGuards(exec)` (542). `restrict` throws on a context-global call, empty filter, reserved PTC program name, and unknown inherited tools.
- `packages/core/tools/src/events.ts` — the policy hook chain (all with `@mode` + `@param` JSDoc):

  | Event | Mode | Payload |
  | --- | --- | --- |
  | `tools/pre-execute` | waterfall | `(exec, next) => Promise<PreToolDecision>` — return `{ kind: 'deny', reason }` or call `next()` |
  | `tools/execute` | waterfall | `(exec, next) => Promise<ToolExecutionResult>` |
  | `tools/post-execute` | waterfall | `(exec, result, next) => Promise<PostToolDecision>` |
  | `tools/result` | emit | `(exec, result): undefined` |
  | `tools/change` | emit | `(): void` |

  Waterfall listeners **must** call `next()`. `docs/cookbook/extension-cookbook.md` shows the canonical permission gate on `tools/pre-execute`. `docs/architecture.md` "Where new behavior goes" lists `ctx.tools.guard()`, `agent/*` events, `agent.inject()`, `SessionEventMap` extension, `SessionPersistence`, and `isolate realms`.
- `packages/interaction/user-approval/src/index.ts`: `setApprovalPolicy(session, policy)` appends an `'approval/policy'` session event; `export class ApprovalService extends Service` with `static Config` (schemastery), `setPolicy(agent, policy)`, `async request(req: ApprovalRequest): Promise<ApprovalOutcome>`, `overrideOf(session)`. `'allowed-once'` is the only grant; outcomes are `'allowed-once' | 'rejected' | 'cancelled' | 'unavailable'`. Approval requests cross to the SDK as `approval/request` and to ACP/host as `user-question/ask`. This is the existing human approval / budget-gate seat; there is no spend/budget metering service in the tree.
- `packages/guard/timeout-policy/src/index.ts` is a reference `tools/execute` waterfall plugin injecting `TOOL_TIMEOUT` from `dsh-timeout`; `packages/guard/repeat-tool-reminder` is the other guard plugin.

## Storage, workspace, MCP, extensions APIs

- **Storage** (`packages/storage/storage/src/`): `export class Storage extends Service` with `super(ctx, 'storage')` (`index.ts:47`), `storageBackendServiceKey(name)` (line 26), declaration-merged `Context` and an empty merge-extensible `export interface StorageForms {}`. `backend.ts` defines `StorageBackend { close(): Promise<void>; ... }`, `KvFacet { open(descriptor): Promise<KvUnit> }`, `KvUnitDescriptor`, `KvUnit` with `loadAll()`, `putRecord(table, key, value)`, `deleteRecord(table, key)`, `deleteRecords(table, keys)`, optional `backupRecord(table, key)`, `setGlobal(value)`, `close()`. `registry.ts`: `export class BackendRegistry { register(name, backend): () => void }` (line 25). `packages/storage/storage-sqlite` is the shipped backend. Use this seam for durable non-session admin state.
- **Workspace** (`packages/workspace/workspace/src/index.ts`): `export class WorkspaceRegistry extends Service`, `static inject = ['storageDomain', 'sessionPersistence']`, `super(ctx, 'workspaceRegistry')`, `protected async [Service.init]()`, `async create(path, title?): Promise<Workspace>`, `initializeDefault(resolveDirectory): Promise<Workspace | undefined>`. Branded `WorkspaceId` (line 32) with `WorkspaceId(id)` constructor (line 39); errors `WorkspaceUnknownSessionError`, `WorkspaceActiveSessionError`, `WorkspaceArchivedSessionPinError`, `WorkspaceOrderInvalidError`. Merged `Events`: `workspace/session-activity` (waterfall), `workspace/session-stop`, `workspace/session-archived`, `workspace/session-unarchiving` (parallel). Types `WorkspaceDomainState`, `WorkspaceRecord` in `spec.ts`.
- **MCP** (`packages/mcp/`): `mcp-manager/src/index.ts` — `export default class McpServerManager extends TypertRemoteService`, `static inject = ['tools']`, `super(ctx, 'mcpManager')`, `register(name: string, entry: McpServerRegistration): () => void` (line 185); exports `McpServerRegistration`, `McpManagedServerEntry`, `McpManagedServerStatus`, `McpManagedServerView`, `Config`. `mcp-account/src/index.ts` — "A connector plugin registers its OAuth server with `ctx.mcpAccounts`": `export default class McpAccounts extends Service`, `static inject = ['mcpManager', 'connectorAccounts']`, `super(ctx, 'mcpAccounts')`, `register(registration: McpAccountRegistration): () => void` (line 43); account key `mcp:<server>`, operations `connect` / `sign-out` / `retry`. `mcp-resources/src/` exposes MCP resources and tools (`index.ts`, `render.ts`, `tools.ts`). **These are the seats for MCP/skill resource governance with OAuth.** `docs/cookbook/extension-cookbook.md` describes MCP as "one plugin per server: discover tools → `ctx.tools.register()`".
- **Extensions / package isolation** (`packages/extensions/`): `cordis-client-runner`, `cordis-host-runner`, `creation-recommendations`, `plugin-recommendations`, `tool-cordis`, `ui-cordis`. `cordis-host-runner/src/guard.ts` is the VM sandbox boundary: "SANDBOX CONTEXT FAÇADE … a whitelist of lifecycle-safe verbs and declared services; framework internals and context-valued service returns are denied". It re-exports `assertSupportedJsonSchema`, `defineTool`, `projectToolSchema` from `dsh-tools`, defines the `DYNAMIC_TOOL` symbol marker, and normalizes `harness.defineTool` / `harness.registerTool` / `harness.handle`; `sandbox.ts`, `lifecycle.ts`, `api-catalog.ts`, `registry.ts` manage the isolated realm. **This is the existing package-isolation seam.** `docs/architecture.md` also mentions `isolate realms` as an extension point.
- **Observability**: `packages/host/product-telemetry-otel` is the shipped OTel telemetry plugin. There is no dedicated audit-log service; an audit port would most naturally add a `SessionEventMap` member (session-visible audit records) plus a `Storage`/`KvUnit` backend (durable non-session audit state), and a `@Remote` admin controller for reading it.

## Authn / authz / policy hooks that exist today (by file)

| Hook | File | What it decides |
| --- | --- | --- |
| `connection.authentication.register({ authenticate })` | `packages/host/authentication-token/src/index.ts:35` | Admits a Host connection and creates an owner `PeerScope`. |
| `webserver/authorize` waterfall + `WebAuthPolicy` | `packages/host/webserver/src/index.ts:60` | `required` / `anonymous` / `deny` admission for HTTP and upgrade requests. |
| `RemoteAccessService.decide` / `allows` / `registerPolicy` | `packages/api/remote-access/src/index.ts:199,235,153` | Method-level, role-based access for non-owner Peers; filters list results; streams access snapshots. Gateway requires it. |
| `PrincipalMap` merge extension | `packages/typert/protocol/src/types.ts:455` | Declares new caller identity kinds (multi-principal). |
| `CredentialProvider` / `AuthorizationService.begin` | `packages/credentials/credentials/src/index.ts:205`, `packages/credentials/authorization/src/index.ts:283` | Stores secrets and runs interactive authorization (OAuth-like) flows. |
| `tools.guard()` + `tools/pre-execute` waterfall | `packages/core/tools/src/index.ts:533`, `packages/core/tools/src/events.ts:16` | Deny/allow a tool call before execution (permission, budget, privacy gates). |
| `ApprovalService.request` / `setApprovalPolicy` | `packages/interaction/user-approval/src/index.ts:243,118` | Human approval outcome; `'allowed-once'` is the only grant. |
| `McpAccounts.register` / `McpServerManager.register` | `packages/mcp/mcp-account/src/index.ts:43`, `packages/mcp/mcp-manager/src/index.ts:185` | Registers OAuth connector accounts and MCP servers. |
| `cordis-host-runner` sandbox guard | `packages/extensions/cordis-host-runner/src/guard.ts` | Whitelists lifecycle-safe verbs and declared services for dynamic plugins. |

## Data Models (persisted formats)

### Session log (append-only JSONL)

- Logical version `SESSION_FORMAT_VERSION = 4` (`packages/core/session/src/types.ts:90`). One row per event; `session[.vN].jsonl[.zstd]` for parents, `session.<ordinal>[.vN].jsonl` for child roles in snapshot fixtures (`docs/testing.md`). Fixtures retain headers and payloads but omit body sequence/time envelopes; replay synthesizes them.
- `SessionHeader` fields listed above. `SessionEvent<T>` envelope: `seq`, `time`, `data`, optional `ignorable?: true`, `surfaceOp` (`'append'` or a replace range), `sourceEventSeqs`. `ignorable: true` marks records older readers may safely skip. `PluginRecordType = \`plugin:${string}\`` and `PluginRecordMap {}` let plugins persist their own typed records without bumping the format version.
- `packages/core/session/src/validation.ts` rejects `record.version !== SESSION_FORMAT_VERSION`. Adjacent migration packages are named `session-format-vN-to-vN+1`; predecessors are never rewritten. `docs/session-format-status.md` catalogs released obligations; `scripts/gen-session-format-catalog.ts` generates the catalog. New discriminators that older readers can safely ignore do **not** require a version bump.
- "Model-visible ⟺ logged" is the invariant: every model request input must be reconstructable from this log.

### SQLite schemas (three independent monotonic versions)

| Package | Constant | Value | Storage |
| --- | --- | --- | --- |
| `packages/session/session-persistence-sqlite/src/schema.ts:8` | `SCHEMA_VERSION` | `3` | `PRAGMA application_id = 0x44535043` (`APPLICATION_ID`), `PRAGMA user_version`; tables `events`, `segment_paths`, `segments`, `sessions`, `cold_segments`. Migrations in `src/migrations/index.ts` step `schema/vN`, refuse a newer on-disk version, and loop `while (version < SCHEMA_VERSION)`. |
| `packages/storage/storage-sqlite/src/schema.ts:20` | `STORAGE_SQLITE_SCHEMA_VERSION` | `1` | `PRAGMA user_version`; "The on-disk physical layout version", orthogonal to per-unit `version`; a zero `user_version` is stamped, a mismatched nonzero one is rejected. `JournalMode = 'wal' | 'delete' | 'truncate' | 'persist'`. |
| `packages/session-query/session-query-sqlite/src/schema.ts:8` | `SESSION_QUERY_SQLITE_SCHEMA_VERSION` | `8` | `PRAGMA user_version` + `SESSION_QUERY_SQLITE_APPLICATION_ID = 0x44534851`; derived schema resets on version mismatch. |

`AGENTS.md`: "SQLite uses monotonic `SCHEMA_VERSION`." A new durable store adds its own monotonic version and a migration step; it must never rewrite committed generations.

### Settings document

- `packages/settings/settings/src/schema.ts` and `types.ts` own the settings document: namespaced sections keyed by `SettingsNamespace = Branded<'SettingsNamespace'>`, with `revision` (optimistic concurrency via `expectedRevision` on `update`/`replace`/`mutate`), `SettingsDescriptor`, `SettingsDescribeValue`, `SettingsNamespaceView`, `SettingsSecretView` (secrets redacted with `{ redactSecrets: true }`), and `SettingsPathOp` / `SettingsPathOpView`. `SettingsConflictError` (`code = 'SETTINGS_CONFLICT'`) is raised on a stale revision. The document path comes from `configEditor.documentPath`; live edits use `Volatile<T>` and `loader/volatile-update`.
- `README.i18n.yaml` pairing records and `README.md` / `README.zh.md` hashes are checked by `scripts/verify-translation-pairing.ts`; re-record with `pnpm run verify-translation-pairing --write <pair>`.

### Other persisted data

- `packages/identity/anonymous-user-id`: a per-home `.anonymous-user-id` file holding a UUID.
- Credentials: `CredentialRecord` / `CredentialKey` (`scope`/`id`) via `CredentialProvider`; keys are scoped strings, values are opaque secrets.
- `snapshots/` trees own recorded-session fixtures (`snapshots/session`, `snapshots/sdk`, `snapshots/acp`, `snapshots/web`) and `workspace.expected/` mutating-scenario trees; `snapshot.yml` declares profile, composition/header class, recording policy, and replay metadata (`docs/testing.md`).
