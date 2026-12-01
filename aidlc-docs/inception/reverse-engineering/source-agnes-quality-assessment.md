# Source: agnes-harness engineering-quality assessment (for migration into deepseek-harness)

Read-only assessment of `D:/code/agnes-harness` at commit `f6b4fda5f` (Apache-2.0, pre-alpha).
Companion to `source-agnes-enterprise-inventory.md` (capability catalog); this file judges *which
features are well engineered* and *which are worth porting* into `deepseek-harness` (all-plugin
Cordis, `@deepseek-ai/dsh-*`). No source was modified. Assessment date 2026-11-30.

## 1. Method and evidence table

**How numbers were computed (all via commands, not estimates).** A Python script walked each
candidate's paths under `D:/code/agnes-harness`, excluding `node_modules/dist/lib/build/gen`.
`src LOC` = `wc -l` over `.ts/.tsx/.mjs/.js/.c/.h` outside `test/`, `tests/`, `testkit/`,
`fixtures/`, excluding `*.test.*`/`*.spec.*`. `test LOC`/`test files` = `*.test.*`/`*.spec.*`
outside `testkit/`. `heavy` = `*.e2e.test.*` + `*.slow.test.*` (agnes' documented heavy tier).
`ratio` = fast-test LOC / src LOC. `churn` = `git log --oneline -- <paths> | wc -l` (full history,
5165 commits; Chinese commit messages decoded UTF-8). `last` = `git log -1 --format=%cs`.
`TODO` = `grep -rIn -E '\b(TODO|FIXME|XXX)\b'` over candidate src (only 6 hits repo-wide, none in
any candidate; column omitted as it is uniformly 0). `coupling` = count of `@agnes/{daemon,host,
core,core-common,extension-api,protocol,system-node,host-infrastructure,...}` + `native/` string
occurrences in src; `Hi` = deep (tied to daemon/Host/native addons), `Med` = protocol+extension-api
only, `Lo` = few/none. Schema/doc presence was checked separately: most packages have **no local
README**; docs are centralized in `docs/` (EN + zh-CN, ~150 pages). `schema` counts JSON-Schema /
generated `gen/` files. `guard` = number of files in `tools/guards/src` naming the candidate.

**Verdict** = engineering quality (Strong / Adequate / Weak). **Val** = value for an enterprise
harness. **Port** = portability to a Cordis plugin architecture (High/Med/Low; Low = heavy agnes
internals must be rebuilt).

| Candidate | src LOC | test LOC | ratio | test files | heavy files/LOC | schema | guard | churn | last | coupling | Verdict | Val | Port |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| resource-control (7 pkgs) | 16,774 | 14,955 | 0.89 | 49 | 2 / 711 | gen 1 + protocol/resource-control.json | 6 | 135 | 2026-11-26 | Med (protocol, few daemon/host) | **Strong** | High | Med |
| web-admin | 34,221 | 15,695 | 0.46 | 50 | 0 | 0 | 4 | 446 | 2026-11-26 | Lo (protocol) | Adequate | High | Low |
| daemon-admin | 14,878 | 12,987 | 0.87 | 30 | 2 / 294 | 0 | 5 | 229 | 2026-11-26 | Hi (host, protocol, extension-api) | Adequate | High | Low |
| judgment (+judgment-ui) | 3,974 | 5,439 | 1.37 | 25 | 4 / 622 | 0 | 3 | 36 | 2026-11-26 | Med (extension-api) | Strong | Low | Med |
| observability | 1,420 | 580 | 0.41 | 3 | 0 | 0 | 4 | 20 | 2026-10-22 | Lo (protocol, extension-api, error-sanitization) | Strong | High | High |
| error-sanitization | 424 | 152 | 0.36 | 1 | 0 | 0 | 3 | 8 | 2026-10-30 | none | Strong | High | High |
| package-isolation | 269 | 473 | 1.76 | 4 | 0 | 0 | 2 | 6 | 2026-11-26 | Lo (system-node) | Strong | Med | High |
| sandbox-remote | 370 | 237 | 0.64 | 2 | 0 | 0 | 5 | 8 | 2026-10-13 | Med (core, extension-api) | Adequate | Med | Med |
| history-index | 1,588 | 921 | 0.58 | 2 | 0 | 0 | 2 | 7 | 2026-10-29 | none (node:sqlite) | Adequate | Med | Med |
| superagent (+ui) | 29,514 | 23,117 | 0.78 | 86 | 14 / 3,331 | 0 | 6 | 152 | 2026-11-26 | Med (extension-api, protocol) | Strong | Low | Low |
| package-manager | 25,509 | 17,221 | 0.68 | 58 | 6 / 2,466 | 0 (protocol/lockfile.json) | 12 | 431 | 2026-11-26 | Med (protocol, extension-api) | Strong | High | Low |
| host-infrastructure | 18,990 | 17,911 | 0.94 | 86 | 24 / 3,464 | 0 | 7 | 197 | 2026-11-26 | Hi (core, host, system-node, native) | Strong | Med | Low |
| daemon-surfaces | 3,169 | 2,604 | 0.82 | 10 | 1 / 94 | 0 | 0 | 18 | 2026-11-26 | Med (host, protocol) | Strong | High | Med |
| core-ledger | 11,042 | 9,281 | 0.84 | 31 | 3 / 97 | 0 | 4 | 114 | 2026-11-16 | Hi (core, core-common, protocol) | Strong | High | Low |
| core-effects | 3,619 | 611 | 0.17 | 3 | 0 | 0 | 5 | 70 | 2026-11-13 | Med (core, extension-api) | Adequate | Med | Low |
| core-child-control | 495 | 36 | 0.07 | 1 | 0 | 0 | 0 | 4 | 2026-10-22 | Med (core, extension-api) | Weak | Low | Low |
| core-common | 2,757 | 962 | 0.35 | 8 | 0 | 0 | 0 | 40 | 2026-11-13 | Med (core, protocol) | Adequate | Med | Med |
| ext/approval-policy | 366 | 431 | 1.18 | 3 | 0 | 0 | 0 | 37 | 2026-11-26 | Med (core, protocol) | Strong | Med | High |
| ext/budget | 98 | 72 | 0.73 | 1 | 0 | 0 | 8 | 14 | 2026-11-26 | Med (core) | Adequate | Med | High |
| ext/principals-local | 52 | 102 | 1.96 | 1 | 0 | 0 (protocol/authz.json) | 0 | 12 | 2026-11-26 | Lo (extension-api) | Adequate (stub) | High (seam) | High |
| ext/privacy | 281 | 405 | 1.44 | 1 | 0 | 0 | 1 | 11 | 2026-10-22 | Lo (extension-api) | Strong | Med | High |
| ext/artifacts-local | 762 | 1,421 | 1.86 | 8 | 0 | 0 | 0 | 14 | 2026-10-22 | Med (core, protocol) | Strong | Med | Med |
| ext/fs-checkpoint | 619 | 761 | 1.23 | 1 | 0 | 0 | 0 | 17 | 2026-11-26 | Lo (extension-api) | Strong | Med | High |
| ext/sandbox | 1,124 | 1,207 | 1.07 | 6 | 1 / 61 | 0 | 5 | 34 | 2026-11-26 | Med (core, extension-api) | Strong | Med | Med |
| ext/hooks-runner | 1,143 | 1,261 | 1.10 | 4 | 0 | 0 | 1 | 17 | 2026-11-26 | Med (core, extension-api) | Strong | Med | High |
| ext/context-rules | 351 | 116 | 0.33 | 1 | 0 | 0 | 1 | 17 | 2026-10-30 | Lo (protocol, extension-api) | Adequate | Low | High |
| ext/jobs | 1,697 | 824 | 0.49 | 3 | 1 / 254 | 0 | 1 | 38 | 2026-11-26 | Med (extension-api) | Strong | Med | Med |
| ext/schedule | 1,847 | 1,139 | 0.62 | 2 | 1 / 144 | schema.ts | 0 | 38 | 2026-11-05 | Lo (protocol, extension-api) | Strong | Med | High |
| ext/mcp-server | 722 | 1,264 | 1.75 | 4 | 0 | 0 | 0 | 21 | 2026-10-22 | Lo (protocol, extension-api) | Strong | Med | High |
| ext/mcp-resources | 61 | 0 | 0.00 | 0 | 0 | 0 | 0 | 10 | 2026-10-22 | none | Weak | Low | High |
| ext/mcp-search | 212 | 728 | 3.43 | 2 | 0 | 0 | 0 | 22 | 2026-10-27 | Lo (core, extension-api) | Strong | Low | High |
| bridges/channels (IM) | 7,496 | 8,473 | 1.13 | 37 | 0 | 0 | 3 | 49 | 2026-11-26 | Med (protocol, extension-api) | Strong | Low | Med |
| loop-jev | 8,053 | 7,510 | 0.93 | 29 | 9 / 2,146 | 0 | 2 | 102 | 2026-11-26 | Med (host, extension-api) | Strong | Low | Low |
| loop-default | 104 | 0 | 0.00 | 0 | 0 | 0 | 0 | 14 | 2026-10-22 | Lo (extension-api) | Weak | Low | High |
| memory-file | 1,464 | 1,621 | 1.11 | 4 | 0 | 0 | 2 | 18 | 2026-11-26 | Lo (extension-api) | Strong | Med | High |
| protocol | 10,373 | 23,185 | 2.24 | 59 | 2 / 82 | 26 JSON + gen | 9 | 485 | 2026-11-26 | Lo (self) | Strong | High | Med |
| protocol-validation | 1,535 | 0 | 0.00 | 0 | 1 / 498 | 0 | 0 | 17 | 2026-10-24 | Lo (protocol) | Strong | High | High |
| tools/guards | 1,633 | 5,778 | 3.54 | 46 | 0 | 0 | — | 574 | 2026-11-26 | Hi (reads whole repo) | Strong | Med | Low (concept portable) |

**Cross-cutting findings.** (1) The whole repo has only **6** `TODO/FIXME/XXX` markers (all in
`packages/cordis` or UI test fixtures, none in any candidate): unusually clean, mature-looking code.
(2) Churn is high on the large surfaces (protocol 485, tools/guards 574, web-admin 446,
package-manager 431) and most candidates were last touched 2026-11-26 — these are actively
maintained, not abandoned. (3) Docs are centralized and bilingual, not per-package: 11 package-local
READMEs total; the strongest per-package docs are `superagent` (README + 18 docs files),
`package-manager` (15 bundled-plugin READMEs), `protocol` (8 docs + 26 JSON schemas), and
`tools/guards` (2 READMEs). (4) DSH already ships mature equivalents for several agnes areas —
`packages/mcp/mcp-client` (OAuth, PKCE, HTTPS-only, token redaction, 29 test files),
`mcp-manager`, `mcp-resources`, `mcp-account`, `packages/credentials/*`, and
`packages/boot/plugin-manager` (install/lockfile/integrity diagnostics). This reduces the *net new*
value of agnes `mcp-server`, `mcp-resources`, `mcp-search`, and parts of `resource-control-runtime`.
(5) `packages/superagent` is **ported from `deepseek-ai/dsh-superagent` (MIT)** — re-porting it into
DSH is circular (see §4, §5).

## 2. Per-candidate justification (strongest / weakest signals with file:line)

### resource-control (7 pkgs) — Strong / High / Med
The single best-engineered capability here. Strongest signals: (a) schema-level hostile-input
refusal in `packages/resource-control-contracts/src/gen/resource-control.ts:25-27` — `McpStdioTransport`
regex rejects `sh/bash/zsh/fish/cmd/powershell` executables, `McpHttp/SseTransport` reject
userinfo (`@`) and `token|key|secret|credential|password` in URLs, `McpEnvName` excludes
`PATH|HOME|SHELL|NODE_OPTIONS|LD_PRELOAD|DYLD_INSERT_LIBRARIES`; `jsonData` at
`src/resource-control.ts:9-38` refuses depth >32, symbols, non-plain prototypes, non-finite numbers,
and >1 MiB. (b) `src/oauth-state.ts:1-49` is a generic, well-documented HMAC-SHA256 `state` sealer
with versioned signed framing and `timingSafeEqual`; `test/oauth-state.test.ts:24-87` attacks
tamper, expiry, replay, wrong secret, malformed and truncated-signature paths — all fail closed with
one opaque message (`src/oauth-state.ts:31-38`). (c) `src/mcp-oauth-authorizer.ts:20-63`: every
refusal is `McpOAuthNeedsReconnectError`, nothing is sent after one, per-request store re-read so
sign-out stops the next request, epoch pins a connection. (d) `resource-control-store/src/permissions.ts:17-26`
keeps `audience:'admin'` and admission as private backend state, never from RPC params;
`src/control-store.ts:257-270` writes worker snapshots atomically (`wx 0600` → `sync` → `rename`,
`finally rm tmp`); `test/terminal-cancel.test.ts:90-191` covers cancellation admission. Weakest:
`resource-control-web` has only 0.46 overall web ratio and `admin.tsx`-style UI tightly bound to
agnes `web-ui`; the daemon/worker wiring (`resource-control-daemon/worker-bridge.ts`) binds to
`AssemblyLifetime` and the shared worker pool. Treat contracts + runtime + store as portable; treat
daemon/CLI/Web as reference implementations.

### web-admin — Adequate / High / Low
Largest surface (34k src) but lowest test-to-source ratio of the big packages (0.46), 0 heavy tests,
and no local schema. Strongest signal: `docs/develop/state-ownership.md:182` explicitly states admin
snapshots are "projections for display. None may be used to decide authorization or to write back"
(a sound authority boundary). Weakest: `source-map.md` shows ~50 admin + ~96 settings files split
across page/views/control-panels; coupled to agnes Web Context relays, `web-ui` design system, and
`/admin/*/api` BFF routes. 446 commits = actively churned UI. Value High conceptually (an admin
control plane), but porting the React surface is Low-value: rebuild on DSH's own client.

### daemon-admin — Adequate / High / Low
0.87 ratio, 30 tests, 2 heavy. Good authority design: `PackageAdminAuthority` requires
`audience:'admin'`, `permissions[]`, method allowlist; `installer`/`authoringOrigin` come only from
the reviewed daemon lane, never RPC params (inventory C8, `docs/guide/security.md:191-205`).
Weakest: deep coupling (`@agnes/host` 38, `@agnes/protocol` 131, `@agnes/daemon` 17,
`@agnes/extension-api` 12) and 30 `_agnes/v1/admin.*` RPC methods — this is agnes' daemon
composition root, not a separable plugin. The `cloud-*.ts` slice (252 LOC) brokers a TencentAGS/
e2b-style token and `docs/reference/limitations.md:17` calls the remote-login deployment unverified.

### judgment (+judgment-ui) — Strong / Low / Med
Genuinely well built (1.37 ratio, 4 heavy tests, cache/deadline/redaction/budget/cancellation are
all in code: `src/deadline.ts`, `src/cache.ts`, `src/accounting.ts`, `src/uses/redacted-window.ts`).
But `docs/guide/judgment.md:9-11` says detection is **off by default** and "Real-session
effectiveness evaluation has not been completed". It is an auxiliary-model quality plugin, not
enterprise governance. Low value; porting is circular with DSH's own decision-model features.

### observability — Strong / High / High
Best portability/value ratio. `src/contract.ts:23-40` defines a clean single seam provider
(`observabilityKind`, `bindSession`/`observe`/`child`/`lifecycle`/`health`/`flush`/`dispose`) with
"Failure must never change execution or authorization" as an explicit invariant.
`src/transport.ts:14-40`: one bounded queue including in-flight records, AbortController, backoff,
drop counters, "Collector failures never escape to execution". `src/content.ts` + `src/config.ts`
implement `redaction: metadata|content` with secret-field/private-root suppression; `admin.ts:10-40`
writes private config with `0o700` dir, `lstat` symlink refusal, atomic tmp+rename. Off by default;
only `env:NAME` secretRef headers (`docs/guide/observability.md`). 4 guard files reference it.
Weakest: only 3 test files / 0.41 ratio, no heavy tests — the strongest safety claims are not
directly unit-attested inside this package. Ports almost 1:1 onto a DSH Cordis provider service.

### error-sanitization — Strong / High / High
Small (424 LOC) but exceptional defensive quality. `src/redact.ts:87-139` is a fixed privacy
waterfall (secrets → paths → PII → custom) with hit counts; `src/secret-shapes.ts:8-42` documents
and defends against regex false-positives (SRI digests, word-like identifiers) and a quadratic
lookahead blowup; `src/authoring.ts:31-53` rebuilds allowlisted diagnostic fields and "never
forward[s] arbitrary validator messages, hints or stacks"; `src/secret-shapes.ts:96-124`
`domainFailureFromUnknown` drops secret-shaped messages from worker error frames. Weakest: only 1
test file (152 LOC), 0.36 ratio — but `test/redact.test.ts` plus the guard suite
(`secrets.test.ts`) carry the load. Zero coupling; drop-in as a DSH utility. High enterprise value.

### package-isolation — Strong / Med / High
`src/process.ts:7-28` documents a real, subtle bug class (a failed spawn racing an abort could
`process.kill(-0)` the caller's own process group) and fixes it with a pid guard;
`src/process.ts:30-105` runs bounded commands in a dedicated process group with SIGTERM→SIGKILL
escalation, output-byte limit, timeout, and AbortSignal cleanup (`finally` removes the listener).
`src/process-win32.ts:10-63` mirrors it with Windows job objects. `src/select.ts:25-61` selects only
trusted, version/integrity-matching, non-blocking inventory rows, comparing `nativeRealpathSync`.
1.76 ratio including Windows-specific tests. Weakest: depends on `@agnes/system-node` native
realpath + Windows job spawn — those must be stubbed/replaced. Small, clean, portable idea.

### sandbox-remote — Adequate / Med / Med
370 LOC, 0.64 ratio, 2 tests. Single `owner-pool.ts`/`provider.ts` seam. Strongest: doc'd remote
sandbox provider abstraction. Weakest: no heavy tests, ties to `@agnes/core` and `extension-api`;
DSH already has `packages/sandbox`. Low marginal value.

### history-index — Adequate / Med / Med
`src/store.ts:20-24` uses SQLite `node:sqlite` with monotonic `SCHEMA_VERSION = 4`, rebuild-on-
version-change, and a dedicated application id; `src/directory.ts:17` refuses a data dir with more
than one recorded principal ("A data directory with more than one recorded principal is refused").
`src/text.ts:11-20` escapes FTS/LIKE operators. Weakest: only 2 tests (0.58 ratio), no heavy;
`src/ledger.ts` reads agnes' append-only ledger format directly. DSH has `session-query`; port the
FTS/owner-refusal ideas, not the reader.

### superagent (+ui) — Strong / Low / Low
Highest engineering quality of the "not-for-port" group: 0.78 ratio, 86 test files, 14 heavy
e2e/fault-injection tests (`test/e2e/faults-gh.e2e.test.ts`, `faults-model`, `faults-session`),
SQLite migrations, an effect queue/outbox, and a credential-safe child runner
(`src/app/subprocess.ts:47-63` strips `KEY|PASSWORD|SECRET|TOKEN|GIT_*|GH_*|SSH_ASKPASS` ambient
vars). But its own `README.md:1-12` states the domain core, policy, deployment checks and SQLite
store are **ported from `deepseek-ai/dsh-superagent` (MIT), commit 8c32a9dc** — i.e. it is a
round-trip of DSH's own prototype. Re-migrating it into DSH is circular and adds no new capability;
also it is Feishu/GitHub-specific application logic, not harness infrastructure.

### package-manager — Strong / High / Low
The most enterprise-differentiated *code*: SHA256 tree integrity, Sigstore/npm attestation
verification, Ed25519-signed official catalog, append-only audit journal (`src/audit.ts`),
Host capability grants (`src/host-grants.ts`), release profile templates (`src/release-policy.ts`),
lockfile/trust, generation archives verified before publish. `docs/develop/source-map.md` documents
"Every independent cloned/copied tree is freshly verified and flushed before its record is
published ... An unfinished archive remains protected by its live creator; failures remove it" and
a bounded async directory verifier (≤4 dirs × ≤4 entries, 4 handles, 1 MiB scratch), plus
"failure and cancellation wait for all started reads to settle before returning". 431 commits,
12 guard files, 6 heavy tests (`sources-cancellation.e2e.test.ts`, `process-recovery.e2e.test.ts`).
Weakest: 21 `package.json` files (15 bundled-plugin payloads), intertwined with agnes install/
trust/enable lifecycle and Host grants; whole-package port is Low. Port *ideas* (signing,
grants, audit) onto DSH's existing `boot/plugin-manager`.

### host-infrastructure — Strong / Med / Low
Very high quality (0.94 ratio, 86 tests, 24 heavy e2e/slow incl.
`credential-store-race.e2e.test.ts`, `mcp-oauth-store-race.e2e.test.ts`,
`windows-acl-recovery.e2e.test.ts`, `fs-enforcement.e2e.test.ts`). Strongest:
`src/adapters/fs.ts` filesystem fence, private credential files (`credential-store.ts:102` caps
secret chars, 0600/0700 via `atomicWriteCredentialFile`), Windows restricted-token/Low-integrity/
NTFS-ACL confinement, POSIX Seatbelt/bubblewrap. Weakest / portability killer: heavy coupling
(`@agnes/core` 89, `@agnes/protocol` 54, `@agnes/host` 46, `@agnes/host-common` 45,
`@agnes/extension-api` 40, `native/` 5, `@agnes/system-node` native addons) and macOS C helpers
(`native/macos-process-identity.c`). DSH already has `sandbox`/`credentials`/`fs`. Port *only* the
secret-store/ACL design, reimplemented on DSH primitives.

### daemon-surfaces — Strong / High / Med
`src/surfaces/deployment-policy.ts:1-59` is a model 59-line pure function: a fail-closed operator
grant ceiling that refuses to read `deployment-policy.json` when its resolved path falls inside the
customer-authored deploy dir (self-authorization), with `Object.freeze`, `[]`-default empty grants,
containment via `relative()`, and a `try/catch` that falls back to empty. 0.82 ratio, 10 tests.
Also loopback Origin/Host + security headers and a managed-service supervisor. `Port Med`: the
policy builder is pure and portable; the supervisor/listeners are process-lifecycle-heavy.
High value (deployment governance) and small enough to adapt.

### core-ledger — Strong / High / Low
`src/log/integrity.ts:6-86` implements a JCS+SHA256 hash-chained append-only ledger with
constant-time `sameDigest` (`:25-30`), sliced hashing to avoid whole-buffer UTF-8 conversion on
multi-MB strings (`:32-45`), `LedgerIntegrityFailure`, and `verifyIntegrityRows` checking sequence
contiguity/anchor placement/legacy-before-protected order. `src/invariants/core-checks.ts`
encodes fold invariants (incl. `aborted-after-cancel`). 0.84 ratio, 3 heavy fold/digest tests.
Weakest: `Hi` coupling (`@agnes/core` 130, `@agnes/core-common` 103, `@agnes/protocol` 62), and
it is agnes' event-fold kernel — DSH has its own `SessionEventMap`/`SESSION_FORMAT_VERSION`
contract. Port the *integrity-chain verification idea*, not the reducer.

### core-effects — Adequate / Med / Low
`src/effects/fs-guard.ts:8-20` cleanly centralizes the filesystem path decision as plain data with
`FS_DENIED` distinguished from `ENOENT` (guards `fs-policy.test.ts` fences that decision to one
site). Weakest: 0.17 ratio — the lowest of any non-trivial candidate, only 3 test files; mostly
seam declarations and effect scope, deeply tied to `@agnes/core`. DSH has `guard`/`extensions`.

### core-child-control — Weak / Low / Low
495 src LOC, **1 test file / 36 test LOC (0.07 ratio)**, no heavy, last touched 2026-10-22, only 4
commits. Thin brand/type declarations. Weakest engineering signal in the core group; nothing worth
porting that isn't already in DSH `subagent`.

### core-common — Adequate / Med / Med
0.35 ratio, 8 tests, shared hashing/JCS/types (`src/request/hash`). Solid util layer but generic;
mostly replaces DSH's own `util`/`brand`. Low marginal value.

### Small base/extensions (well engineered, mixed value)
These are the "plugins not loop changes" DSH values embodied: small, high test ratios, low coupling,
clean seams. Select highlights:
- **ext/approval-policy** (1.18, 37 commits): `src/auto-review.ts`, `tool-policy.ts` encode
  explicit approval decisions; High portability. Strong / Med / High.
- **ext/privacy** (1.44): `src/consent.ts` + `egress.ts` gate trajectory upload on a `ConsentLevel`;
  small, zero-native, High portability. Strong / Med / High.
- **ext/artifacts-local** (1.86, 8 tests): `src/reachability.ts`, `gc-executor.ts` prove an
  indexed-prefix anchor before garbage collection (guard `ledger-events-writes.test.ts` protects
  this invariant). Strong / Med / Med.
- **ext/fs-checkpoint** (1.23): `src/shadow-git.ts` (347 LOC) shadow-git checkpoint/rollback.
  Only 1 test file but high LOC coverage; High portability (extension-api only). Strong / Med / High.
- **ext/sandbox** (1.07, 6 tests incl. `backend-linux.e2e.test.ts`): `src/policy.ts` (408 LOC)
  declares a data-only fs/network sandbox policy with `loopbackServe` "absence denies"; DSH has
  `sandbox`. Strong / Med / Med.
- **ext/hooks-runner** (1.10, 4 tests): `src/subprocess.ts`, bounded hook execution. Strong / Med / High.
- **ext/jobs** (0.49, `registry.ts` 714 LOC, 1 e2e + `services-owner-kill.test.ts`): persistent
  shell/PTY jobs with owner-kill cleanup. DSH has `jobs`. Strong / Med / Med.
- **ext/schedule** (0.62, `catalog.ts` 822 LOC, 1 slow test, `schema.ts`): durable scheduled runs
  with receipts/run-progress. DSH has `schedule`. Strong / Med / High.
- **ext/mcp-server** (1.75, 4 tests): `src/supervisor.ts` process supervision. DSH `mcp-manager`
  already covers this; Strong but Low marginal value / High portability.
- **ext/mcp-search** (3.43 — highest test ratio in repo, 728 test LOC over 212 src): `src/search-tools.ts`.
  Strong / Low / High.
- **ext/mcp-resources** — **Weak**: 61 src LOC in 1 file, **0 tests**, 10 commits, last 2026-10-22.
  A stub. Do not migrate.
- **ext/budget** (0.73), **ext/context-rules** (0.33), **ext/principals-local** (1.96): tiny seam
  implementations. `principals-local/src/seam.ts:39-41` literally `authorize() => {effect:'allow'}`;
  it is a documented single-machine stub, **not** a policy engine (`authz.json` in `protocol`
  defines the real RBAC/RowScope model — contract-only, no provider). The seam *idea* is High value,
  the implementation is Adequate.
- **loop-default** — **Weak**: 104 LOC, 0 tests. A one-line loop selector. Do not migrate.

### bridges/channels (IM) — Strong / Low / Med
1.13 ratio, 37 tests, 0 heavy, lowest coupling of the large packages (`@agnes/protocol`,
`@agnes/extension-api` only). But `packages/channels/README.md:1-3` explicitly says it "does not
bundle an IM vendor adapter"; DingTalk is a separate plugin, so multi-user IM auth is not shipped.
Generic trajectory/format conversion + a generic SDK runner. Low enterprise value as-is.

### loop-jev — Strong / Low / Low
0.93 ratio, 29 tests, 9 heavy (host-crash/host-approval/kernel slow tests), well-documented Jev
(TypeSafe) loop with recovery/telemetry. But `NOTICE` says it is adapted from JevLoop (Apache-2.0,
3rd party) and it is an alternative agent loop, not infrastructure; DSH has its own agent-loop and
`docs/architecture.md` governs loop changes. Coupled to `@agnes/host` + `extension-api`. Low value.

### memory-file — Strong / Med / High
1.11 ratio, 4 tests, learned-preferences file provider (`src/user-layer.ts`, `paragraphs.ts`).
Clean extension-api-only seam; DSH has `context`/`workspace` analogies. Portable, modest value.

### protocol — Strong / High / Med
The repo's most-tested package: 2.24 ratio, 59 test files, 23k test LOC, 26 JSON-Schema files
(`schema/resource-control.json`, `authz.json`, `session-v1.json`, `lockfile.json`, `app-server.json`...),
generated TypeBox types in `gen/`, and AJV/TypeBox parity tests (`test/ajv-parity.test.ts`,
`schema-files.test.ts`). `authz.json` defines the enterprise RBAC contract (`Actor`, `Target`,
`Action`, `RowScope: all_org|self|own_dept|dept_subtree`, `Decision`, `fieldMask`, `maxRows`,
`exportRequiresGrant`) at `schema/authz.json:4-50`. 485 commits = the stable center. Weakest: it is
agnes' whole wire schema (`_agnes/v1/*` methods, session format); DSH has its own `SessionEventMap`
and SDK projections. Port the *schema-discipline and specific schemas* (authz, resource-control,
lockfile), not the protocol package.

### protocol-validation — Strong / High / High
`src/json-data.ts` validates data-only snapshots without invoking getters/toJSON, refuses depth >32,
non-finite numbers, non-plain objects, and byte limits; `src/safe-image.ts` (693 LOC) enforces
inline-image trust limits (100 MiB, 1456×1456, 8M aggregate pixels); `src/validate.ts:14-19`
`describeValidationErrors` deliberately avoids serializing the rejected value. Fast tests are 0 but
there is 1 heavy test (`safe-image.slow.test.ts`, 498 LOC) and the guard schema tests cover parity;
Zero coupling. High-value, drop-in boundary-validation library.

### tools/guards — Strong / Med / Low (concept High)
Repository-wide executable invariant checks: 46 test files, 3.54 ratio, 574 commits. Examples:
`src/secrets.test.ts` (secret scanning with allowlists), `src/fs-policy.test.ts:11-27` (fences the
fs-path decision to exactly one site so "the weaker statement" cannot drift into the kernel),
`src/ledger-events-writes.test.ts:12-30` (forbids in-place `UPDATE`/`REPLACE`/partial `DELETE` on the
append-only `events` table), `src/host-business.test.ts` (Host must contain no official business
identities), file/function-size ratchets compared to protected-branch merge-base with "missing
history fails closed" (`README.md`). Weakest: reads agnes' entire tree and encodes agnes-specific
paths/allowlists — not portable as code. Strongly portable as an *idea*: DSH already runs similar
`scripts/` + `doc-sync`/`hygiene` gates; borrow the "fail-closed ratchet" and "single decision site"
patterns.

### Notably well engineered elsewhere in packages/ (not in the candidate list)
A full-repo survey (src LOC / test LOC / ratio) found standouts worth a look: `core` (46k/79k,
1.69), `host` (29k/52k, 1.76, 23 heavy), `cli` (24k/43k, 1.80), `daemon-rpc` (12k/22k, 1.80),
`ai` (7.9k/13k, 1.66), `code` (2.2k/3.2k, 1.43), `channels` (5.5k/7.3k, 1.33), `sdk`
(9k/11.7k, 1.30), `worker-runtime` (9.3k/11.2k, 1.21). These are large, mature, well-tested
substrates but are agnes' daemon/Host/Core kernel — porting them wholesale would mean replacing
DSH's own kernel, so they are **reference material**, not migration targets. Also note
`packages/system-node` (native Windows/macOS helpers) is the coupling root for
`host-infrastructure`/`package-isolation`; DSH has its own `native/` addon.

## 3. Ranked "recommended to migrate" shortlist

Ranked by (engineering quality × net-new enterprise value × portability), avoiding capabilities DSH
already ships. "Value" here means a durable enterprise control/governance primitive.

| # | Item | Why (net-new + well built) | Re-implement / stub in DSH |
|---|---|---|---|
| 1 | **error-sanitization** (`redact.ts`, `secret-shapes.ts`, `authoring.ts`) | 424 LOC, zero coupling, best-in-class secret/PII/path redaction waterfall + worker error-frame sanitizer; DSH has no equivalent dedicated library | none; drop-in utility (add a few false-positive tests) |
| 2 | **protocol-validation + protocol schemas** (`json-data.ts`, `safe-image.ts`, `validate.ts`, `authz.json`, `resource-control.json`, `lockfile.json`) | Hostile-input validation at the JSON/model/image boundary; the `authz.json` RBAC contract is the missing enterprise primitive DSH lacks | map TypeBox→DSH `schemastery`/validator; keep generated schemas as the source of truth |
| 3 | **observability** (OTLP provider seam) | 1,420 LOC, single clean `observabilityKind` provider, bounded queue, `redaction: metadata|content`, private config writes, "collector failure never changes execution" | register as a DSH Cordis service provider; stub `system-node` private-file helpers with DSH `fs`/`credentials` |
| 4 | **deployment-policy ceiling** (`daemon-surfaces/src/surfaces/deployment-policy.ts`, 59 LOC) | Small pure fail-closed function: operator-owned grant ceiling that refuses self-authorization from the customer deploy dir; high enterprise value | read grants from DSH profile config; stub `readSurfaceInstances` |
| 5 | **resource-control contracts + OAuth state/authorizer** (`resource-control-contracts`, `oauth-state.ts`, `mcp-oauth-*`) | Strict schema-level MCP/Skill refusal (no shell executables, no creds in URL, no LD_PRELOAD), HMAC replay-protected OAuth state, per-request re-read/epoch fail-closed. DSH `mcp-client` has OAuth but *not* this schema discipline or the durable trust/governance contracts | reuse DSH `mcp-client`/`mcp-manager`/`credentials`; port only the schema + state-sealer + authorizer logic, not the daemon/worker/CLI/Web wiring |
| 6 | **package-manager governance ideas**: signing (Sigstore/Ed25519 catalog), `host-grants.ts`, `audit.ts`, lockfile/integrity/trust, generation-archive verification | The clearest supply-chain feature set; verified-before-publish + "failures remove unfinished archive" is genuinely strong | build on DSH `boot/plugin-manager` (already has install/lockfile/integrity diagnostics); port verification/grant/audit logic, not the 21-package payload |
| 7 | **resource-control-store durable journals** (`control-store.ts`, `skill-journal.ts`, `mcp-journal.ts`, `permissions.ts`) | Serial per-profile transactions, atomic tmp+rename snapshots, private authority never from RPC, terminal-cancel admission, Skill/MCP trust state machine | replace daemon profile scope + `windowsWritePrivateFile` with DSH `storage`/`fs`; stub worker-snapshot publication |
| 8 | **core-ledger integrity-chain verification** (`src/log/integrity.ts`, `verifyIntegrityRows`) | JCS+SHA256 hash chain with constant-time digest compare and sliced hashing; a portable tamper-evidence primitive for a session log | reimplement against DSH `SessionEventMap` events; do NOT port the reducer/projections |
| 9 | **package-isolation** (`process.ts`, `process-win32.ts`, `select.ts`) | Correct process-group cancellation/reaping, output limits, ENOENT/abort race fix, trust+integrity selection | replace `@agnes/system-node` realpath/Windows job spawn with DSH `subprocess`/`sandbox` primitives |
| 10 | **guard-ratchet pattern** (`tools/guards`: single-decision-site fence, append-only-ledger fence, protected-branch budget comparison, secret scan) | 574 commits of enforced invariants; "missing history fails closed" and "one decision site" are directly reusable | reimplement as DSH `scripts/` + `doc-sync` gates over DSH paths; do not copy the agnes allowlists |
| 11 | **Small portable extensions**: `approval-policy`, `privacy` (consent/egress), `hooks-runner`, `fs-checkpoint`, `artifacts-local` (GC anchor proof), `schedule` receipts, `memory-file` | Small, high test ratios, extension-api-only seams; map cleanly onto `ctx.effect()`/service providers | implement as DSH plugins; several (schedule/jobs/memory) already have DSH analogues — port only the missing bits |
| 12 | **history-index FTS + owner-refusal** | SQLite `SCHEMA_VERSION` monotonic rebuild, "more than one recorded principal is refused", FTS/LIKE escaping | port the search/owner guard onto DSH `session-query`/`storage`; drop the agnes ledger reader |

**Dependency order (migration waves).**
1. **Foundations (no agnes runtime deps):** `error-sanitization` → `protocol-validation` +
   specific `protocol` schemas (authz, resource-control, lockfile) → the guard-ratchet pattern.
   These are zero/low-coupling and unblock everything else.
2. **Seam contracts & primitives:** register the `principals`/authz seam (implement a *real*
   provider, not agnes' allow-all stub), `observability` provider, and `deployment-policy`
   ceiling. Define the DSH capability-seam roles (Definition/Provider/Consumer) up front.
3. **Durable governance:** `resource-control` contracts → store journals → OAuth state/authorizer
   → wire to DSH `mcp-client`/`mcp-manager` and `credentials`. Then `package-manager` signing/
   grants/audit on top of `boot/plugin-manager`.
4. **Integrity & isolation:** `core-ledger` verification adapted to DSH events; `package-isolation`
   on DSH subprocess/sandbox primitives.
5. **Leaf plugins:** the small extensions and `history-index` last, since they consume the seams
   above.

**Agnes internals that must be re-implemented or stubbed (the recurring coupling):**
`@agnes/system-node` native addons (Windows restricted token / job object / ACL, macOS
process-identity C helper, `nativeRealpathSync`, `windowsWritePrivateFile`,
`deploymentFetch`) → DSH `native/` + `sandbox` + `fs`; the daemon `AssemblyLifetime` /
worker-pool / `readDaemonDiscovery` Unix-socket + named-pipe identity → DSH `boot` +
`api/gateway`; Host `ext:` row mounting and `ctx.providers.register` → DSH `ctx.effect()`/
ServiceProvider; `@agnes/protocol` `_agnes/v1/*` methods + generated TypeBox types → DSH
`sdk`/JSON-RPC + `schemastery`; `@agnes/extension-api` seams → DSH capability seams;
`@agnes/core`/`core-common` event fold → DSH `SessionEventMap`/`SESSION_FORMAT_VERSION`; the
agnes Web Context/`web-ui`/`/admin/*/api` BFF → DSH `client`/`host`.

## 4. "Do not migrate" list

- **superagent (+ui)** — ported *from* `deepseek-ai/dsh-superagent` (MIT) (`superagent/README.md:5-9`,
  `NOTICE`); circular, plus GitHub/Feishu application logic, not harness infrastructure.
- **loop-jev / loop-default** — an alternative agent loop adapted from 3rd-party JevLoop
  (`loop-jev/NOTICE`); DSH owns its agent-loop (`docs/architecture.md`); `loop-default` is 104 LOC
  with 0 tests.
- **judgment (+judgment-ui)** — off by default, "real-session effectiveness has not been
  evaluated" (`docs/guide/judgment.md:9-11`); quality tooling, not enterprise governance.
- **core-child-control, ext/mcp-resources** — stubs: 0.07 ratio / 36 test LOC and 0 tests / 61 LOC
  respectively. No engineering substance to carry over.
- **web-admin (as code)** — 34k LOC of agnes-specific React/Web Context/BFF with 0.46 ratio; rebuild
  any needed admin UI natively on DSH `client`.
- **daemon-admin (as code), daemon (kernel), host, core, cli, ai, sdk, worker-runtime,
  daemon-rpc** — agnes' daemon/Host/Core composition roots; porting them means replacing DSH's own
  kernel. Use as design reference only.
- **host-infrastructure (as code)** — native-addon/ACL/Host-coupled; port only the secret-store and
  grant-ceiling *designs*, reimplemented on DSH `fs`/`credentials`/`sandbox`.
- **bridges/channels (IM)** — ships no vendor adapter or multi-user auth (`channels/README.md`);
  DSH already has `im/*` adapters. Low net value.
- **ext/mcp-server / ext/mcp-resources / ext/mcp-search (as code)** — DSH already ships
  `mcp-client`/`mcp-manager`/`mcp-resources`/`mcp-account` with OAuth and redaction; only the
  schema-level validation and search-tools tests are worth lifting.
- **core-common / sandbox-remote / ext/budget / ext/context-rules / ext/principals-local** (as
  implementations) — generic or stub seams DSH already covers (`util`, `brand`, `guard`, `sandbox`,
  `preset`); keep `principals` as a *contract to implement*, not its allow-all provider.
- **`daemon-admin/src/cloud-*.ts`** — bound to a specific TencentAGS/e2b-style broker and
  `docs/reference/limitations.md:17` calls the public remote-login deployment unverified.

## 5. Open risks

**Licensing (factual; not legal advice).** Root `LICENSE` is the full **Apache-2.0** text;
`package.json` declares `"license": "Apache-2.0"`, and `NOTICE` states the project is Apache-2.0
"except where individual files, packages, or directories carry a different license". Apache-2.0 §4
permits copying/modification/redistribution **subject to**: (a) giving recipients a copy of the
License; (b) retaining all copyright, patent, trademark and attribution notices in the Source;
(c) **carrying a `NOTICE` file's attribution notices** forward into any derivative work (in at least
one of the accepted forms); and (d) **stating changes** made to the files. The appendix boilerplate
in `LICENSE` is unfilled (`Copyright [yyyy] [name of copyright owner]`). If code is copied, the
`NOTICE` attributions that must travel with it include: vendored **Cordis/Cosmokit** (MIT, Shigma),
**DeepSeek MIT** portions (`base/extensions/tools-web`,
`host-infrastructure/src/adapters/public-fetch`, Windows workspace write grant / restricted launch
token in `system-node`, local `DEEPSEEK-LICENSE.txt`), **Nous Research MIT** Computer Use,
**JevLoop Apache-2.0** (`loop-jev/NOTICE`), **Superagent MIT** (`packages/superagent/LICENSE-MIT`
+ per-file "Adapted from dsh-superagent (MIT)" headers), bundled Skill Helper (MIT), Document
Reader upstream PDF/Word/ZIP/OCR licenses, ACP schema (Apache-2.0), Lucide/Iconify (ISC), and
XMarkdown/xterm (MIT). Package `license` fields: 57 Apache-2.0, **11 dual `Apache-2.0 AND MIT`**
(incl. `base`, `host*`, `host-infrastructure`, `package-manager`, `superagent`, `superagent-ui`),
2 MIT — so copied slices of `host-infrastructure`/`package-manager` carry mixed obligations; check
per-file headers. Practically: copy ideas/schemas/contracts where possible, keep DSH's own
implementation, and if any verbatim source is taken, add its license/NOTICE text + a "changed from
agnes-harness" note to DSH's third-party notices. Re-verify against `third-party/*.json` before
distribution (a built binary's bundled dependencies differ from the source tree).

**Other risks.**
- **Pre-alpha / unverified posture.** `README.md:268` and `docs/reference/limitations.md:13-31`
  say developer preview, no public npm release/installer/upgrade commitment, Windows E2E unverified,
  no L1 command sandbox on Windows, "Domain / enterprise" needs per-environment integration. Do not
  treat any of this as production-validated.
- **Designed-but-empty enterprise seams.** `@agnes/enterprise`, `@agnes/connector-db`,
  `@agnes/connector-kb` **do not exist** (inventory §5); `principals-local` allows every action;
  the RBAC `authz.json` is contract-only with no policy engine. Migrating the *schema* yields a
  contract, not a working multi-user authorization system — DSH must implement the provider.
- **State-ownership gaps** (`docs/develop/state-ownership.md:222-233`): no full lock-to-desired
  diff at boot, `profile.packages` is a boot-time copy. Relevant if adopting the governance
  durability model.
- **Circular / 3rd-party signing.** Superagent is DSH-derived; loop-jev is JevLoop-derived;
  some `host-infrastructure`/`system-node` files are already DeepSeek MIT. Copying these back into
  DSH adds no rights and may duplicate notices — prefer DSH's originals.
- **Coupling cost is real.** Every "High value" candidate except #1–#4 and #11 depends on
  `@agnes/system-node` native addons, the daemon worker pool, Host `ext:` rows, or the agnes
  protocol fold. Budget a re-implementation, not a copy; schema/contract reuse is cheap, runtime
  reuse is not.
- **Test evidence is uneven.** Several small high-value packages (`error-sanitization` 0.36,
  `observability` 0.41, `protocol-validation` 0 fast / 1 heavy) lean on the repo-wide `tools/guards`
  suite and cross-package tests rather than their own unit tests; DSH's CI coverage gate
  (`test:coverage`, per-file 100%) will require new focused tests on import. `core-effects` (0.17),
  `core-child-control` (0.07), `loop-default`/`mcp-resources` (0) are the weak spots — already in
  the do-not-migrate list.
