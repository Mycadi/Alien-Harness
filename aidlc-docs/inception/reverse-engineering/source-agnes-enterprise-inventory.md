# Source: agnes-harness "enterprise-grade" inventory

Read-only reverse engineering of `D:/code/agnes-harness` (git pre-alpha, Apache-2.0) to support
a migration decision into `D:/code/deepseek-harness`. All LOC figures are `wc -l` over
`packages/<pkg>/src`, `.ts/.tsx/.mjs/.js` files only, excluding `*.test.*`, `*.spec.*` and any
`test/` directory. Test counts are `*.test.ts(x)` / `*.spec.ts` files under `src/` and `test/`.

## 1. Verdict: what "enterprise-grade" means here

There is **no package literally named "enterprise"** and **no self-contained enterprise product**.
`enterprise` in this repo is two distinct things, and the second is mostly a plan, not shipped code:

**(a) A deployment posture / product aspiration, not a catalog of features.** "Enterprise" is shorthand
for *Forward Deployed Engineering (FDE)*: delivering business agents into a customer's environment.
The docs are explicit that the harness provides the *foundation* and the integrator implements the
enterprise parts:

- `docs/guide/why-agh.md:30` — "AGH is built for Forward Deployed Engineering (FDE): working in users'
  environments... Each environment has its own data, workflows, and roles."
- `docs/develop/architecture.md:109` — "FDE is a delivery approach. ... Knowledge retrieval, database
  connectors, business systems, and specialized interfaces **require implementation and validation for
  each environment**."
- `docs/reference/limitations.md:31` — "**Domain / enterprise**: Business APIs, identity, data, and
  deployment policies need scenario-specific integration and acceptance; see FDE." (also line 17:
  "Web: a local loopback workbench, **without a verified public-service remote-login/reverse-proxy
  deployment**").
- `README.md:268` — "Not yet. AGH is a developer preview ... Validate deployment, audit and isolation
  requirements in your own environment."
- `docs/guide/why-agh.md:73` — "**Integrators implement the business APIs.**"

**(b) A second, shippable meaning: a governance/control-plane feature set.** The concrete code that is
genuinely "enterprise-flavored" is a coherent **multi-surface resource-governance and admin control
plane** — package/Skill/MCP trust, signed signing, per-admin permissions, MCP OAuth + secret
references, audit journals, credential stores, an authz/RBAC schema with org/dept/row-scope semantics,
Windows ACL process confinement, deployment policy, and cloud/remote-workbench authorization. This
is real, substantial code across `resource-control-*`, `web-admin`, `daemon-admin`, `protocol`,
`package-manager`, `host-infrastructure`, `daemon-surfaces`, `observability`, `error-sanitization`.

**The clearest single signal of intent is a designed-but-empty seam.** `packages/extension-api/src/seams.ts`
defines a `PrincipalsSeam` (`resolve(cred, surface): Actor`, `authorize(actor, action, target): Decision`)
and `docs/cookbook` / `packages/protocol/schema/authz.json` define a full RBAC/ABAC decision model
(`Actor {org, role, deptPath, attrs}`, `RowScope: all_org|self|own_dept|dept_subtree`, `fieldMask`,
`maxRows`, `exportRequiresGrant`). The only shipped implementation is
`packages/base/extensions/principals-local/src/seam.ts`, whose comment says: "The single-machine
identity... every authorize() allows. ... an installation that has more than one person in it fits a
**different principals implementation through the profile**". That different implementation is
selected as `principals: { provider: "enterprise" }` in
`packages/package-manager/templates/enterprise.yaml:16` — **but no such provider/package exists anywhere
in the repo** (see §5). So multi-user identity/authorization is an *architectural seam*, not a feature.

### Candidate classification

**IS enterprise-grade (portable governance/control plane — the substance of the migration):**
- `resource-control-{contracts,cli,daemon,runtime,store,web,worker}` — MCP/Skill resource governance,
  OAuth, trust, permissions, durable journals, admin BFF/UI. This is the core.
- `web-admin` + `daemon-admin` (+ `daemon-rpc`, `protocol`, `cli` slices) — administration control plane:
  package install/trust/enable, credentials, composition, signing, app-server RPC, audit, receipt
  journals, webhooks, cloud authorization.
- `packages/protocol/schema/authz.json` and the `PrincipalsSeam` — the enterprise RBAC *contract*.
- `package-manager` (`audit.ts`, `host-grants.ts`, `release-policy.ts`, Sigstore/`signing`) —
  supply-chain signing, capability grants, append-only audit.
- `host-infrastructure` (`windows-acl/`, credential-store, secrets, MCP OAuth store) — platform
  secret/credential storage and Windows process/write confinement.
- `daemon-surfaces` (`deployment-policy.ts`, `managed/`, `security-headers.ts`) — operator-owned grant
  ceiling, managed-service supervisor, remote-surface security headers.
- `observability` (OTLP export + consent levels) and `error-sanitization` (redaction) and
  `privacy` extension (trajectory egress consent) — compliance/telemetry plumbing.
- `daemon-admin/src/cloud-*.ts` — remote-workbench/cloud authorization (see caveat in §5).

**NOT enterprise — generic harness features (reclassify, do not label "enterprise"):**
- `judgment` / `judgment-ui` — an auxiliary-model "did the reply end early" quality plugin, off by
  default; `README` says "Real-session effectiveness has not been evaluated". Quality tooling, not
  governance.
- `superagent` / `superagent-ui` — a proactive GitHub/Feishu ticket agent. Its own README documents
  it is **ported from DeepSeek's `dsh-superagent` (MIT)** — i.e. already in the target ecosystem;
  not an agnes enterprise feature, and re-porting it back would be circular.
- `history-index` — full-text session/ledger search. Generic.
- `package-isolation`, `sandbox-remote`, `base/extensions/{sandbox,fs-checkpoint,artifacts-local,
  budget,hooks-runner,context-rules}` — generic execution/isolation/seam machinery.
- `examples/fde/*` — **explicitly "Developer teaching examples" with synthetic data, "not industry
  products"** (`examples/fde/README.md:1,5`), 134–598 LOC each. They demonstrate tools/panels/
  approvals/reports/scheduling, not enterprise capability. `examples/acme`, `docs/guide/security.md`
  (security is a *guide*, though it documents real enterprise-relevant controls used above).
- `packages/channels` / `packages/bridges/channels` — IM bridge *infrastructure*; `channels/README.md`
  says it bundles **no IM vendor adapter** (DingTalk is a separate, independently installed plugin),
  so multi-user IM auth is not shipped here.
- `docs/develop/state-ownership.md` — a design doc with a "Gaps" backlog; evidence for durability
  design, not a feature.

## 2. Capability catalog

LOC = src-only, non-test. "Slice" means enterprise-relevant files inside a larger generic package.
Internal deps = direct `@agnes/*` runtime dependencies from that package's `package.json` (or owning
package for slices). Coupling difficulty = to port into a Cordis *plugin* architecture.

| # | Capability | What it does | Owning package(s) + key files | LOC (src) | Runtime surface | External deps | Direct `@agnes/*` deps | Port coupling |
|---|---|---|---|---|---|---|---|---|
| C1 | MCP + Skill resource governance (contracts/permissions) | Typed method table and JSON-Schema DTOs for 25 admin methods guarded by 13 resource permissions; `canAccessResourceControl` audience/permission check. | `resource-control-contracts` (`src/resource-control.ts`, `src/gen/resource-control.ts`), `protocol/schema/resource-control.json` (972 ln) | 705 (+972 schema) | Protocol (`_agnes/v1/resources.*`, `skills.*`, `mcp.*`) | `@sinclair/typebox` | none | **Low** — pure data/schemas + a permission predicate; no runtime host dependency. |
| C2 | MCP + Skill durable control store | Per-profile serial transactions over Skill/MCP trust, enablement, desired/actual state, worker snapshots, operations; file-based journals + worker snapshots, no SQL. | `resource-control-store` (`src/control-store.ts`, `src/skill-journal.ts`, `src/mcp-journal.ts`, `src/permissions.ts`, `src/profile-scope.ts`) | 3,554 | daemon | none (node fs) | `protocol`, `system-node` | **High** — bound to daemon profile/scope, worker snapshot publication, private Windows file writes, effect-admission ordering. |
| C3 | MCP OAuth 2.0 + secret references | Full MCP authorization-code flow: discovery, dynamic client registration, PKCE/refresh, local HTTP callback, result page, token store, SecretRef binding; per-request re-read of sign-in. | `resource-control-runtime` (`src/mcp-oauth-*.ts`, `src/oauth-*.ts`, `src/mcp.ts`, `src/skills-cordis.ts`) | 4,218 (OAuth slice ~2,141) | worker + CLI + HTTP callback | `@modelcontextprotocol/sdk`, network (HTTPS), secret store | `cordis`, `protocol`, `system-node` | **High** — process-local HTTP handler, OAuth state machine, Cordis `ext:` row mounting, cross-process `oauth.status.set` callback. |
| C4 | Resource admin CLI + BFF | `agh mcp/skill/resources` command parser, TUI slash commands, and the sole local-Unix-SDK resource admin HTTP BFF (browser never gets the SDK client). | `resource-control-cli` (`src/resources.ts`, `src/admin-bff.ts`, `src/mcp-secret-binding.ts`, `src/mcp-sign-in.ts`, `src/tui.ts`) | 1,265 | CLI + Web BFF | none | `daemon`, `protocol`, `sdk`, `resource-control-contracts` | **Med** — BFF is a thin fixed-route switch over SDK client; CLI parser is self-contained but assumes `agh` argv + profile. |
| C5 | Resource admin daemon wiring + worker | Registers the store as a daemon service, bridges to the shared resource worker, runs Skill/MCP scan/remove/bootstrap in an isolated worker. | `resource-control-daemon` (`src/index.ts`, `src/worker-bridge.ts`, `src/service-adapters.ts`), `resource-control-worker` (`src/mcp-sandbox.ts`, `src/skill-*.ts`, `src/runtime-bootstrap.ts`) | 657 + 1,861 = 2,518 | daemon + worker | none | `system-node`, `package-manager`, `protocol`, `base`, `host-common`, `resource-control-runtime`, `resource-control-store` | **High** — tight daemon `AssemblyLifetime`/worker-pool/Host-row coupling. |
| C6 | Resource admin Web UI | React admin pages for MCP wizard, credentials, Skill trust/priority/scan, settings chrome; consumed by `web-admin`. | `resource-control-web` (`src/admin.tsx`, `src/api.ts`, `src/credential-*.tsx`, `src/mcp-*.ts(x)`, `src/skills-page.tsx`) | 4,723 | Web (route `/admin/resources/api/...`) | `react` | `protocol`, `web-ui`, `resource-control-contracts` | **Med** — UI is plain React + fetch facade; still assumes agnes `web-ui` primitives, locale catalogs, DOM helpers. |
| C7 | Web administration control plane | Settings/plugins/candidates/composition/credentials/diagnostics/observability/permissions/auto-review admin pages; ~50 admin + ~96 settings files. | `web-admin` (`src/admin/plugins/**`, `src/settings/**`, `src/agents/**`) | 34,221 | Web | `react` | `protocol`, `sdk`, `web-client`, `web-foundation`, `web-ui`, `web-units`, `resource-control-web` | **High** — largest surface; bound to agnes Web Context, client-module relays, `web-ui` design system, BFF routes. |
| C8 | Daemon admin / App Server v1 | `app-server.ts` + 30 `_agnes/v1/admin.*` RPC methods (credentials, bundles, composition, cloud auth, managed workspaces, channels pairing, doctor), package admin actions, receipt journal, webhooks, cloud authorization. | `daemon-admin` (`src/app-server.ts`, `src/cloud-*.ts`, `src/credentials.ts`, `src/packages/**`, `src/webhooks/**`, `src/receipt-journal.ts`) | 14,878 (cloud slice 252) | daemon RPC | `es-module-lexer`, `esbuild` | `base`, `error-sanitization`, `daemon-foundation`, `history-index`, `host`, `package-manager`, `plugin-runtime`, `protocol`, `resource-control-runtime`, `resource-control-store`, `system-node`, `package-isolation`, `extension-api` | **High** — deeply coupled to daemon composition root, Host, package manager, protocol. |
| C9 | RBAC / principals contract | Authz JSON schema + `PrincipalsSeam`; Actor/Target/Decision/RowScope with org/dept/row-filter/field-mask/limits. Only a single-user "allow-all" local provider ships. | `protocol/schema/authz.json` (105 ln), `protocol/schema/session-v1.json` (`Actor`), `extension-api/src/seams.ts`, `base/extensions/principals-local/src/seam.ts` | ~460 (schema+seam+stub) | protocol + Host seam | none | (`extension-api`) | **Low** — it is a contract; the migration is the opportunity to actually implement a real provider. |
| C10 | Package supply-chain governance | SHA256 tree integrity, signing, Sigstore/npm attestation verification, signed official catalog (Ed25519), `E_PACKAGE_INTEGRITY`/`E_PACKAGE_SIGNING`, append-only audit, Host capability grants, release profile templates. | `package-manager` (`src/audit.ts`, `src/signing.ts`, `src/inventory.ts`, `src/integrity.ts`, `src/host-grants.ts`, `src/release-policy.ts`, `templates/enterprise.yaml`) | 15,925 (whole pkg) | daemon + CLI + Host | `sigstore`, `esbuild`, `yaml`, `sharp` | `error-sanitization`, `extension-api`, `package-isolation`, `plugin-runtime`, `protocol`, `system-node` | **High** — intertwined with package install/trust/enable lifecycle and Host capability grants. |
| C11 | Credential store + Windows ACL confinement | `secret://` credential references in config, private credential file store (0600/0700), MCP OAuth token store, `node:sqlite` storage adapters; Windows restricted-token/Low-integrity/NTFS-ACL write restriction + native helpers. | `host-infrastructure` (`src/adapters/credential-*.ts`, `src/adapters/secrets*.ts`, `src/adapters/mcp-oauth-store.ts`, `src/windows-acl/**`, `src/sandbox-seam.ts`) | 18,739 (credential slice ~1,650, windows-acl 2,168) | Host | `ipaddr.js`, `undici`, `node:sqlite`, native helpers (macOS C helper, Windows ACL), OS ACLs/tokens | `ai`, `cordis`, `core`, `distribution`, `extension-api`, `git-worktree-contract`, `host-common`, `protocol`, `system-node`, `core-ledger`, `package-manager` | **High** — platform-specific, native-addon/ACL code, Host-owned secret authority; only the ACL/secret *ideas* are portable. |
| C12 | Deployment policy + managed surfaces | Operator-owned grant ceiling from `deployment-policy.json` in the profile dir (refuses self-authorization if it falls inside customer deploy dir), managed-service supervisor/leases/listeners, loopback Origin/Host + security headers, secret resolver. | `daemon-surfaces` (`src/surfaces/deployment-policy.ts`, `src/surfaces/security-headers.ts`, `src/surfaces/secret-resolver.ts`, `src/managed/**`) | 3,139 (policy+managed+security slice ~993) | daemon (HTTP/loopback surfaces) | network (loopback HTTP), node:http | `host`, `package-manager`, `protocol`, `system-node`, `sdk` | **Med** — policy builder is a small pure function; supervisor/listeners are process-lifecycle heavy. |
| C13 | Cloud / remote-workbench authorization | `admin.cloud.authorize` RPC: validates a deployment Key credential, brokers a managed sandbox (TencentAGS/e2b-style traffic token), obtains a short-lived session token for a remote frontend; only the trusted launcher holds the platform credential. | `daemon-admin/src/cloud-authorization.ts`, `cloud-authorization-request.ts`, `cloud-sandbox-token.ts`; `protocol/schema/app-server.json`; `docs/guide/remote-frontend.md` | 252 | daemon RPC + HTTPS | network (broker `api.llm.sg` / `tencentags.com`), `deploymentFetch` | `protocol`, `host`, `system-node` | **Med** — small, but bound to a specific external cloud broker contract and `secret://generic` refs; `limitations.md` calls the remote-login deployment unverified. |
| C14 | Observability / telemetry consent | OTLP traces/metrics/logs export with validated endpoints, batching, `redaction: metadata|content`, correlation, consent levels (`DISABLED/LOCAL/ANON/FULL`), journal, admin surface. | `observability` (`src/config.ts`, `src/provider.ts`, `src/transport.ts`, `src/journal.ts`, `src/admin.ts`) | 1,420 | daemon + Web (OTLP) | network (HTTP/HTTPS OTLP), secretRef headers | `extension-api`, `protocol`, `error-sanitization`, `system-node` | **Low** — a single seam provider (`observabilityKind`), cleanly pluggable. |
| C15 | Error sanitization / privacy egress | Secret-shaped-value redaction for authoring/error text; trajectory upload client gated by a consent `EgressAuthority` and privacy `ConsentLevel`. | `error-sanitization` (`src/redact.ts`, `src/secret-shapes.ts`), `base/extensions/privacy/src/{consent,egress,index}.ts`, `bridges/src/trajectory/upload-client.ts` | 424 + 281 + 314 = 1,019 | daemon + Web + network | network (trajectory upload), authToken | `error-sanitization`, `extension-api` | **Low** — small pure libraries + a consent gate; easy as standalone plugins. |

**Note on C7/C8/C10/C11 whole-package LOC:** these packages are mostly generic admin/host code, not
100% enterprise. The "enterprise" portion is the governance/credentials/audit/signing/ACL slices
named in the table. Budget accordingly when scoping a port.

## 3. Per-capability detail

### C1 — Resource-control contracts
- **Persists:** nothing. Pure TypeBox schemas generated into `src/gen/resource-control.ts`, plus the
  frozen `RESOURCE_CONTROL_METHODS` table and `RESOURCE_CONTROL_PERMISSIONS`.
- **Security/authorization:** `canAccessResourceControl(method, {audience, permissions})` requires
  `audience === 'admin'` and the method's declared permission; `secrets.use` must be added by the
  daemon for create/update/test when a `SecretRef` is bound (`src/resource-control.ts:288-303`). The
  `contract()` helper binds `execution: read|effect|unblock` and `identity: none|principal-client-command`.
- **Public contracts:** 25 RPC method names `_agnes/v1/resources.{list,get,desired.set,operation.get,
  operation.cancel}`, `skills.{refresh,remove,priority.set,trust.set}`, `mcp.servers.{list,get,status,
  tools.list,create,update,remove,trust.set,test,enable,disable,reconnect,oauth.signOut,oauth.status,
  oauth.status.set}`. JSON Schema `packages/protocol/schema/resource-control.json` (972 lines).
- **Tests:** 3 files (`resource-control-contracts/test`), incl. generated-schema validation parity.

### C2 — Durable control store
- **Persists:** `<dataDir>/resource-control/skills/<profile>.skills.json` and `mcp/<profile>.json`
  journals (JSON, atomic tmp+rename, `windowsWritePrivateFile`), `worker-snapshots/<profile>.json`,
  Skill scan reports, trust/desired/actual state. No SQLite. `resourceControlDirectory()` and
  `workerSnapshotPath()` in `src/control-store.ts`.
- **Security/authorization:** `assertResourceProfile(scope, profile)` per call; `ResourceAuthority`
  from `src/permissions.ts`; serial per-profile `tails`/`drives` promises; effects start only after
  the facade atomically publishes the worker snapshot (`setDeferredDrive(true)`). `oauth.status.set`
  uses a direct non-effect dispatch (documented in C1's method comment).
- **Public contracts:** implements the `ResourceStateStore` interface used by C1's methods; consumed
  by daemon (C5) and admin (C8).
- **Tests:** 8 files.

### C3 — MCP OAuth + secret binding
- **Persists:** per-server MCP OAuth client/token files under the Host credential store
  (`host-infrastructure/src/adapters/mcp-oauth-store.ts` re-declares the shapes so it need not depend
  on this package); `McpOAuthStatus` written back over the private Unix socket.
- **Security/authorization:** PKCE + authorization-server/protected-resource metadata discovery via
  `@modelcontextprotocol/sdk`; HTTPS-only discovery; `MAX_SCOPE_TOKENS`, token-length bounds; token
  lifetime/refresh leeway; `secret://` bindings so plaintext `--token`/`--env` are rejected
  (`resource-control-cli/src/mcp-secret-binding.ts`, `resources.ts`). Protected-path one-call
  approval rules from `docs/guide/security.md` apply to MCP management.
- **Public contracts:** `oauth.status`/`oauth.status.set`/`oauth.signOut` methods; `agh mcp login ID`,
  `agh mcp add/update` with `SecretRef`; local HTTP callback handler + result page
  (`src/oauth-http-handler.ts`, `src/oauth-result-page.ts`).
- **External:** real network (OAuth provider), `@modelcontextprotocol/sdk`.
- **Tests:** 15 files in `resource-control-runtime`.

### C4 — CLI + admin BFF
- **Persists:** nothing durable; the BFF creates a `memoryJournal` Unix-SDK client.
- **Security/authorization:** "the browser only receives the narrow HTTP BFF ... this local Unix SDK
  client is the sole resource-administration authority and must never be serialized to a renderer
  page" (`src/admin-bff.ts`). On Windows named pipes it verifies daemon discovery (pid + processStartId)
  against `readDaemonDiscovery`. Origin/same-site checks on writes (`docs/guide/security.md:223`).
- **Public contracts:** `RESOURCE_ADMIN_API_ROOT = '/admin/resources/api'` with fixed POST routes
  (`skills/*`, `mcp/*`, `operations/*`, `/context`) — see the `switch (action)` in `admin-bff.ts` and
  `resource-control-web/src/api.ts`. CLI: `agh mcp`, `agh skill`, `agh resources`, TUI
  `/mcp /skills /skill` slash commands.
- **Tests:** 2 files.

### C5 — Daemon + worker wiring
- **Persists:** package/Skill snapshots fed to workers; worker writes LKG Skill storage
  (`src/skill-lkg-storage.ts`), scan cache/observations.
- **Security/authorization:** MCP servers mounted one Host `ext:` row per eligible server from
  resource snapshots; MCP commands run in an MCP sandbox (`src/mcp-sandbox.ts`); Skill scan/removal
  in the shared worker; dispatcher reconciles desired vs actual in constrained transactions.
- **Public contracts:** daemon `AssemblyLifetime` lifecycle record; `worker-bridge.ts` /
  `service-adapters.ts`; the `@shared` session observation path (`docs/develop/state-ownership.md`
  E5).
- **Tests:** 5 (daemon) + 13 (worker) files.

### C6 — Resource admin Web UI
- **Persists:** nothing server-side; reads/writes through the BFF (C4).
- **Security/authorization:** `context` route returns `{profile, clientId, permissions[], readOnly}`;
  a read-only admin context is honored; 403 maps to "You do not have resource admin permission".
- **Public contracts:** `/admin/resources/api` facade (`ResourceAdminApi`), `/admin/plugins/api/context`
  and `/admin/api/credentials*` (credential CRUD), MCP presets (`playwright`), locale catalogs.
- **Tests:** 5 files.

### C7 — Web administration control plane
- **Persists:** client-side only — `operation-storage.ts` is described as a *hint*: "the operation
  journal (B5) is authoritative; Server operation state wins; Re-fetched"
  (`docs/develop/state-ownership.md:201`).
- **Security/authorization:** admin snapshots are "projections for display. None may be used to
  decide authorization or to write back" (`state-ownership.md:182`). Authority is the daemon.
- **Public contracts:** plugin/candidate/composition/config/credentials/diagnostics/observability/
  permissions/auto-review pages; Web Context service relays via `/api/client-modules/service|effect`;
  `admin.*` app-server methods (C8).
- **Tests:** 50 files.

### C8 — Daemon admin / App Server v1
- **Persists:** package operation journal (`src/packages/operations.ts`, settled records reclaimed
  after 7 days, 10,000-record cap), receipt journal + retention, `plugin_config_audit` (daemon-foundation),
  webhook payload/providers/service/store, `bundle-selection.json`, `configuration.json`, credentials.
- **Security/authorization:** `PackageAdminAuthority` (`src/packages/permissions.ts`) — `audience:
  'admin'`, `permissions[]`, optional method allowlist, `installer`/`authoringOrigin` only from the
  daemon's reviewed agent-authoring lane, `permissionContext`/`authoringAdmission` never from RPC
  params. `canAccessPackageAdmin` from protocol. Full-access auto-allow and permission-decision
  journal documented in `docs/guide/security.md:191-205`.
- **Public contracts:** `packages/protocol/schema/app-server.json` — 30 `_agnes/v1/admin.*`
  methods incl. `admin.cloud.authorize`, `admin.credentials.{list,create,set,rename,delete}`,
  `admin.bundles.*`, `admin.composition.get`, `admin.managedWorkspaces.*`, `admin.mcp.oauth.*`,
  `admin.observability`, `admin.telemetry`, `admin.triggers`, `channels.catalog/pairing`, `doctor.run`.
  `agh app-server --stdio` / ACP bridges (`docs/develop/architecture.md:99`).
- **Tests:** 32 files.

### C9 — RBAC / principals contract
- **Persists:** `Actor` is embedded in session-v1 events (`authz.decisionId` on `ToolResult`).
- **Security/authorization:** `PrincipalsSeam.resolve/authorize` is a **pinned seam**
  (`PINNED_SEAM_KINDS` includes `principals`); Host is the only caller of `resolve`
  (`host/src/runtime/lifecycle/host.ts:484,563`); seam selections are pinned per generation
  (`state-ownership.md:124-125`). `Decision.effect: allow|deny|require_approval`, `rowFilter`,
  `fieldMask {visible,masked}`, `limits {maxRows, exportRequiresGrant}`.
- **Public contracts:** `packages/protocol/schema/authz.json`, `session-v1.json#/$defs/Actor`,
  `extension-api/seams` `principalsKind`, `BASE_SEAM_PROVIDERS.principals = provider('local', ...)`.
- **Tests:** protocol AJV/TypeBox parity tests (61 files in `protocol`, incl. `ajv-parity.test.ts`
  `task21Group('authz')`).

### C10 — Package supply-chain governance
- **Persists:** `agnes-lock.json`, append-only package audit file (`src/audit.ts`,
  `PackageAuditEvent` with actor/profile/operation/capabilityDiff/integrity, idempotent on
  `eventId=transactionId`), runtime snapshots, signing records, `package-sources.json` source
  policy, official Ed25519 catalog + signatures.
- **Security/authorization:** tree SHA256 re-hash fails closed (`E_PACKAGE_INTEGRITY`); npm
  attestations verified with Sigstore against exact pinned package/version/digest; source policy
  `any-with-confirmation | official-only | official+npm-with-signing`; `HOST_CAPABILITY_GRANTS`
  are "Host-private inputs, never author manifest permissions"; `RELEASE_PACKAGES` in
  `src/release-policy.ts` lists `@agnes/enterprise`, `@agnes/connector-db`, `@agnes/connector-kb`.
- **Public contracts:** `agh plugins signing <id> --json`, `_agnes/v1/packages.signing`,
  `_agnes/v1/packages.sourcePolicy`, `agh plugins add/trust/enable`, profile templates
  `local-dev.yaml` / `enterprise.yaml`.
- **Tests:** 64 files.

### C11 — Credentials + Windows ACL
- **Persists:** `secret://` references in `configuration.json` (never plaintext); private credential
  files under `AGH_HOME/secrets` (dir 0700, files 0600); `node:sqlite` stores (ledger/child-control/
  metadata). Windows ACL leases/journal under the home.
- **Security/authorization:** config narrows home from 0755→0700 on writes; hard-denied private
  `secrets/`, `auth/`, `profiles/` even under Full access (`docs/guide/security.md:57,239-245`);
  Windows restricted token + Low integrity + NTFS ACL write-only restriction (reads/network remain
  unrestricted, `limitations.md:16`); macOS/Linux Seatbelt/bubblewrap L1 probes.
- **Public contracts:** `admin.credentials.*` (C8), `credential-store`/`secrets` Host adapters,
  `computer-use permissions grant` etc. `CredentialStore.read` used by `authorizeCloudConnection`.
- **External:** `node:sqlite` (Node >=24.10), macOS compiled helper
  (`native/macos-process-identity.c`), Windows ACL native headers (`system-node/native/windows-acl*.h`),
  OS-level ACLs/tokens.
- **Tests:** 110 files in `host-infrastructure`.

### C12 — Deployment policy + managed surfaces
- **Persists:** `deployment-policy.json` in the **profile** directory (outside customer `deployDir`);
  managed-service leases/listeners/incarnations; composite-target `desired/previous/last_good`.
- **Security/authorization:** "the operator-owned grant ceiling ... deliberately lives in the profile
  dir and NOT in the customer deploy directory ... self-authorization"; a sourceId the operator never
  named gets an empty ceiling; fails closed when the policy file would fall inside `deployDir`
  (`src/surfaces/deployment-policy.ts:6-45`). Loopback-only `Host` + port, Origin/Sec-Fetch-Site checks
  (`security-headers.ts`, `docs/guide/security.md:223`). **This is not internet user authentication.**
- **Public contracts:** `buildDeploymentPolicy`, `ManagedServiceSelector`, `managedRequest` private
  Unix/HTTP supervisor channel, `admin.managedWorkspaces.{list,grant,revoke}`.
- **Tests:** 11 files.

### C13 — Cloud / remote-workbench authorization
- **Persists:** none durable; short-lived session token (`token`, `expiresAt`, optional `trafficToken`,
  `origin`).
- **Security/authorization:** credential must be `kind: api-key`, `provider: generic`; origin must be
  HTTPS or loopback; `agh_sk_` keys go through a broker at `AGH_LLMSG_API_BASE_URL`
  (default `https://api.llm.sg`) resolving a `*.tencentags.com` sandbox and an
  `e2b-traffic-access-token`; token expiry bounds (`<= 8h + 5m skew`); "Platform credentials stay on
  A's trusted daemon/launcher leg"; `trafficToken` "never project to the browser". Safe reason codes
  only in errors.
- **Public contracts:** `_agnes/v1/admin.cloud.authorize` (`AdminCloudAuthorize`
  `{origin?, credentialRef: secret://generic/[uuid]}`, result `AdminCloudAuthorization`), env
  `AGH_CLOUD_KEY`/`AGH_CLOUD_API_BASE_URL`/`LLMSG_TRACK_URL`, `docs/guide/remote-frontend.md`
  (Extension API 5.23.0, requires an operator-supplied `agh-cloud-plugin.tgz` cloud plugin).
- **Tests:** daemon-admin tests cover cloud auth (part of 32 files).
- **Caveat:** the cloud plugin is **not in this repo**; `limitations.md:17` says the public-service
  remote-login/reverse-proxy deployment is unverified; `docs/guide/deployment.md:7` "adding a proxy
  does not create internet user authentication".

### C14 — Observability / telemetry consent
- **Persists:** local journal + correlation; exports OTLP batches on the network.
- **Security/authorization:** validated HTTP/HTTPS OTLP endpoints (no userinfo/hash/query),
  `headers: {secretRef}` only (never plaintext), `redaction: metadata|content`, consent levels
  `DISABLED/LOCAL/ANON/FULL` (`preset.json` `telemetry.consent`). A missing reviewer/consent never
  silently escalates.
- **Public contracts:** `observabilityKind` seam provider, `createObservability`,
  `ObservabilityConfig`, `admin.observability` / `admin.telemetry` app-server methods, Web
  Settings → Observability.
- **Tests:** 3 files.

### C15 — Error sanitization / privacy egress
- **Persists:** trajectory egress authority/receipts; consent state in the session.
- **Security/authorization:** `TrajectoryEgressAuthority.assert(egress)` — "Runtime authority owned
  by the privacy layer. A structural look-alike is not sufficient." `allowsUpload(consent)`,
  `redact()` of secret-shaped values; `docs/guide/security.md` § reduced logging still warns
  conversation text may contain sensitive data.
- **Public contracts:** `@agnes/error-sanitization` (`redact`, `secret-shapes`, `authoring`),
  `base/extensions/privacy` (`consent.ts`, `egress.ts`), `bridges/src/trajectory/upload-client.ts`,
  `preset.json` telemetry consent.
- **Tests:** 1 (error-sanitization) + covered under `base`/`bridges` test suites.

## 4. Dependency graph

```mermaid
flowchart TD
  RC1["C1 resource-control-contracts"]
  RC2["C2 resource-control-store"]
  RC3["C3 resource-control-runtime OAuth"]
  RC4["C4 resource-control-cli + BFF"]
  RC5["C5 resource-control-daemon + worker"]
  RC6["C6 resource-control-web UI"]
  RC7["C7 web-admin"]
  RC8["C8 daemon-admin App Server"]
  RC9["C9 RBAC PrincipalsSeam"]
  RC10["C10 package-manager signing"]
  RC11["C11 credentials + Windows ACL"]
  RC12["C12 deployment-policy + managed"]
  RC13["C13 cloud authorization"]
  RC14["C14 observability"]
  RC15["C15 error-sanitization + privacy"]

  PROTO["protocol schemas app-server resource-control authz"]
  SDK["sdk"]
  HOST["host + host-common"]
  HOSTINF["host-infrastructure"]
  DAEMON["daemon + daemon-foundation + daemon-rpc"]
  SYSNODE["system-node"]
  EXTAPI["extension-api seams"]
  BASE["base seam providers"]
  WEBUI["web-client web-ui web-units"]
  PKGMGR["package-manager"]
  PMR["plugin-runtime"]
  CORE["core + core-ledger"]

  RC1 --> PROTO
  RC2 --> PROTO
  RC2 --> SYSNODE
  RC3 --> PROTO
  RC3 --> SYSNODE
  RC3 --> RC11
  RC4 --> RC1
  RC4 --> SDK
  RC4 --> DAEMON
  RC5 --> RC2
  RC5 --> RC3
  RC5 --> PKGMGR
  RC5 --> HOST
  RC6 --> RC1
  RC6 --> WEBUI
  RC7 --> RC6
  RC7 --> WEBUI
  RC7 --> SDK
  RC8 --> RC2
  RC8 --> RC3
  RC8 --> PKGMGR
  RC8 --> HOST
  RC8 --> PROTO
  RC8 --> RC11
  RC8 --> RC13
  RC9 --> PROTO
  RC9 --> EXTAPI
  RC9 --> BASE
  RC10 --> SYSNODE
  RC10 --> PROTO
  RC10 --> RC15
  RC11 --> HOST
  RC11 --> SYSNODE
  RC11 --> CORE
  RC12 --> HOST
  RC12 --> PKGMGR
  RC12 --> SDK
  RC13 --> RC8
  RC13 --> RC11
  RC14 --> EXTAPI
  RC14 --> PROTO
  RC14 --> RC15
  RC15 --> EXTAPI
```

Text alternative (edges, "A -> B" = A depends on / is wired through B):

- **Among enterprise capabilities:** C1->C2/C3/C4/C6 (method table consumed by store, runtime, CLI,
  UI); C2->C5 (store registered as daemon service); C3->C11 (OAuth token store in Host credential
  store); C3->C5 (worker runtime); C4->C1; C5->C2,C3; C6->C1; C7->C6 (embeds resource admin UI);
  C8->C2,C3,C10,C11,C13; C11->C3 (credential store backs C13's `store.read`); C13->C8 (declared RPC
  + handler wiring); C14->C15 (redaction); C10->C15 (audit uses redaction).
- **Onto non-enterprise agnes core:** C1,C2,C3,C5,C8,C9,C10,C12,C14 -> `protocol`;
  C3,C9,C14,C15 -> `extension-api` (seams); C5,C8,C10,C11 -> `system-node`;
  C5,C8,C11,C12 -> `host`/`host-common`; C4,C8,C12 -> `sdk`; C4,C5,C8 -> `daemon`/`daemon-foundation`;
  C5,C8,C10 -> `package-manager`; C6,C7 -> `web-client`/`web-ui`/`web-units`; C3,C10 -> `cordis`/
  `plugin-runtime`; C11 -> `core`/`core-ledger` (`node:sqlite`); C9 -> `base` (the local provider
  registration); C8 -> `daemon-rpc` (App Server transport).

## 5. Gaps — enterprise-relevant but missing/stubbed in this repo

1. **`@agnes/enterprise`, `@agnes/connector-db`, `@agnes/connector-kb` do not exist.** Verified by
   full-repo grep: those three names appear in exactly 12 lines, all of them *references*, never an
   implementation — `packages/package-manager/templates/enterprise.yaml:6-8`,
   `packages/package-manager/src/release-policy.ts:14-16`, `packages/code/test/boundary.test.ts:18,20`
   ("a separate governance product that must stay optional"), and 4 lines of test fixtures in
   `packages/host-common/test/packages/lock-state.test.ts`. There is **no** `packages/enterprise`, no
   `packages/connector-db`, no `packages/connector-kb` directory, and no `package.json` declaring any
   of those names. `enterprise.yaml` selects 3 `source: "builtin"` packages that the build does not
   ship; the host test (`packages/host/test/testkit.test.ts:157`) explicitly notes the builtin
   exemption means these "no longer count as unmet" — i.e. the template ships as config without
   payloads. **The DB and knowledge-base connectors a real enterprise deployment needs are absent.**
2. **No multi-user `principals` provider.** `enterprise.yaml:16` sets `principals: { provider:
   "enterprise" }`, but `BASE_SEAM_PROVIDERS` (`packages/base/src/seam-providers.ts:31-39`) registers
   only `principals: provider('local', principalsLocal)`. No provider with id `enterprise` exists.
   `principals-local/src/seam.ts` allows every action (`authorize() => {effect:'allow'}`) and resolves
   every credential to `role:'owner', org:'local', deptPath: []`. The RBAC schema (org/dept/row
   scope/field mask) is therefore **contract-only**, with no policy engine.
3. **No cloud plugin.** `docs/guide/remote-frontend.md` requires an operator-supplied
   `agh-cloud-plugin.tgz` (Extension API 5.23.0) on the remote side; only the local
   `daemon-admin/src/cloud-*.ts` broker-client half ships here. `limitations.md:17` and
   `docs/guide/deployment.md:7` state the public-service remote-login/reverse-proxy deployment is
   **unverified** and that a proxy "does not create internet user authentication".
4. **No IM vendor adapter / multi-user channel auth.** `packages/channels/README.md`: "does not
   bundle an IM vendor adapter... DingTalk is supplied by an independently installed AGH plugin."
   `channels/src/runner/config.ts` has a `tenant` field but that is instance routing, not org tenancy.
5. **FDE examples are synthetic teaching demos, not products** (`examples/fde/README.md:5`: "They are
   not industry products... They do not establish real-model quality, production connectors or
   cross-platform acceptance" at line 39). `docs/guide/why-agh.md:73`: integrators implement business
   APIs.
6. **No verified production posture.** `limitations.md:13-31`, `README.md:268`: pre-alpha, no public
   npm release/installer/upgrade commitment; Windows E2E unverified; no L1 command sandbox on Windows;
   "Domain / enterprise" needs scenario-specific integration; managed policy "the general managed
   layer is not implemented" (`docs/develop/state-ownership.md:167`).
7. **Known state-ownership gaps** documented in `docs/develop/state-ownership.md:222-233` (G6, G10):
   no full lock-to-desired diff at boot; `profile.packages` is a boot-time copy. Relevant if porting
   the governance durability model.

## 6. License / attribution notes (factual, not legal advice)

- **Root license:** `package.json` `"license": "Apache-2.0"`; `LICENSE` is the full Apache-2.0 text.
  Apache-2.0 permits copying/modification/redistribution **subject to** retaining copyright, patent,
  and attribution notices, including a `NOTICE` file, and stating changes (§4). The appendix boilerplate
  is un-filled (`Copyright [yyyy] [name]`).
- **`NOTICE`** (5,506 bytes) enumerates material that "retains its original notices and license
  terms" and must stay attributed: vendored **Cordis/Cosmokit** (MIT, Shigma) in `packages/cordis`,
  `packages/cosmokit`; **DeepSeek MIT portions** in `base/extensions/tools-web`,
  `host-infrastructure/src/adapters/public-fetch`, Windows workspace write grant / restricted launch
  token in `system-node` (`DEEPSEEK-LICENSE.txt`); **Nous Research MIT** Computer Use; **JevLoop
  Apache-2.0**; bundled Skill Helper (MIT); **Superagent ported from dsh-superagent (MIT),
  Copyright (c) 2026 DeepSeek Harness Team**, `LICENSE-MIT` + per-file "Adapted from dsh-superagent
  (MIT)" headers; Document Reader upstream PDF/Word/ZIP/OCR licenses; legacy DOC fixture (MIT);
  XMarkdown (MIT); ACP schema (Apache-2.0); Iconify/Lucide ISC.
- **Package `license` fields (70 packages):** 57 `Apache-2.0`, **11 `Apache-2.0 AND MIT`**, 2 `MIT`.
  The 11 dual-noted packages are `base`, `host`, `host-artifacts`, `host-common`,
  `host-computer-use`, `host-extensions`, `host-infrastructure`, `host-providers`,
  `package-manager`, `superagent`, `superagent-ui`. Several of these are in the enterprise candidate
  set (host-infrastructure, package-manager, superagent), so copied slices carry mixed-license
  obligations; check the per-file headers identified in `NOTICE`.
- **Files that must travel with copied source:** `packages/superagent/LICENSE-MIT`,
  `packages/superagent/NOTICE`, `packages/loop-jev/NOTICE`, local `DEEPSEEK-LICENSE.txt` files,
  `packages/web-units/LUCIDE-LICENSE`, `packages/cordis/LICENSE`, `packages/cosmokit/LICENSE`, and the
  `THIRD-PARTY-NOTICES` files emitted into plugin payloads.
- **`third-party/`**: `README.md` states it "records the signing of every external dependency
  declared directly by a workspace importer" (`runtime-dependencies.json`,
  `build-dependencies.json`), with exact locked version, upstream repo, declared license, purpose and
  importers; `native-system-dependencies.md` covers OS-supplied libs. It explicitly says the inventory
  "is evidence of dependency origin, not a vulnerability audit, legal advice, a project-license
  decision or approval to redistribute a package." `tools/guards/src/signing.test.ts` enforces
  parity with `pnpm-lock.yaml`.
- **Examples:** `examples/fde/*/package.json` are all `Apache-2.0` and ship their own `LICENSE`.
  `NOTICE` notes some `examples/packages/` are MIT and their authorship/license must be checked before
  independent distribution.
- **Practical attribution implication for copying into `deepseek-harness`:** keep the Apache-2.0
  license and `NOTICE` text with any copied files, preserve per-file MIT/other headers, and record
  changes. Note the target repo is also Apache-2.0-licensed DeepSeek code with an existing
  `vendor/README.md` vendoring policy — `superagent` and the DeepSeek-authored Windows ACL/public-fetch
  portions already originate from DeepSeek projects, so re-deriving those from the target's own
  upstream may be cleaner than copying from agnes (verify against the target's vendor policy).
