---
description: "Stages agent-authored plugin candidates, runs their own tests, and publishes only after a human approves the exact reviewed content, for deployments that let an agent draft plugins."
kind: "package-reference"
---

# @deepseek-ai/dsh-plugin-authoring

English | [中文](README.zh.md)

## Summary

`@deepseek-ai/dsh-plugin-authoring` stages agent-authored plugin candidates, runs their own tests, and publishes a candidate only after a human approves the exact reviewed content. A candidate is staged under the Harness home; every edit invalidates its test and review evidence, and publication runs through the current profile's plugin manager.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

## Use this package

### When to use it

Mount this package when an agent may draft a plugin bundle that a person then reviews and publishes from the Web or RPC surface. It adds a staging area, a `draft → tested → review → publishing → published` lifecycle, and a human gate in front of installation. It does not replace `plugin_manager`: publication delegates to the same install path, so the profile bundle checks that `plugin_manager` already enforces still apply.

### Enable the agent tools

`@deepseek-ai/dsh-plugin-authoring/tools` registers the model-facing staging tools only when its `enabled` config is `true`; the default is `false`. The service itself has no enable switch and is inert until a caller uses it.

```yaml
- id: plugin-authoring
  name: '@deepseek-ai/dsh-plugin-authoring'
- id: tool-plugin-authoring
  name: '@deepseek-ai/dsh-plugin-authoring/tools'
  config:
    enabled: true
```

### The candidate lifecycle

`create` writes a candidate's complete initial file set and returns it in `draft`. `write` replaces the staged tree, refuses a caller that does not present the candidate hash it last observed, and returns the candidate to `draft`. `test` runs the candidate's own `scripts.test` in a private copy of the tree and moves the candidate to `tested` or `failed`. `submit` requires a `tested` candidate with passing evidence and moves it to `review`, binding a review digest. `approve` publishes, and `reject` records a refusal; both require a matching review digest and a human approval.

### Approval and publication

`approve` and `reject` are service methods, not agent tools. The agent-facing module registers exactly `plugin_authoring_create`, `plugin_authoring_write`, `plugin_authoring_test`, and `plugin_authoring_submit`, so an agent has no path to approve or reject its own candidate. Both methods ask `ctx.approval` for a decision and proceed only on `allowed-once`; with no approval service composed they fail and the candidate stays in `review`.

Publication calls `ctx.pluginManager.installBundle` with the candidate's staged directory. When the plugin manager is absent, or when it reports a refused or failed install, `approve` fails and the candidate returns to `review` with its review digest intact. The reviewer recorded on the candidate is the agent that ran the decision.

### Hash binding and staleness

Four hashes bind the evidence. The candidate hash covers the staged file set in path order. Any `write` re-binds it and clears the test and review evidence. A test run stores its verdict against the content hash it observed. `submit` binds a review digest over the package identity, the installed base, the candidate hash, the test hash, and the origin. `approve` and `reject` recompute every hash and refuse as `STALE_CANDIDATE` when any changed, when the staged tree was edited on disk, or when the installed base of the candidate's package moved.

The installed base is the candidate hash of the newest published candidate for the same package name, or `null` when none exists. A new candidate for a package therefore binds the base that its review will be checked against.

### Recovery and persistence

Each candidate lives at `<dsh home>/authoring-candidates/<candidateId>/` as `record.json` plus a `tree/` directory. Records are written atomically with a temporary file and rename, and writes to one candidate are serialized, so concurrent calls on one candidate cannot interleave. Reads re-derive the candidate hash from the staged tree; a tree that no longer matches its record is reset to `draft` with its evidence cleared. A record left in `publishing` by a crash is reported as `interrupted` on the next read.

## Understand the implementation

### Source map

| File | Owns |
|---|---|
| [`src/index.ts`](src/index.ts) | The `PluginAuthoringService` (`ctx.pluginAuthoring`), its `Config`, and the `plugin-authoring/candidate` session event. |
| [`src/store.ts`](src/store.ts) | Atomic record and tree storage, the durable record schema, and traversal-safe tree reads. |
| [`src/paths.ts`](src/paths.ts) | Candidate id validation and relative-path traversal rejection. |
| [`src/hash.ts`](src/hash.ts) | The candidate file-set hash and the review digest. |
| [`src/types.ts`](src/types.ts) | Public value types and the candidate id brand. |
| [`src/tools.ts`](src/tools.ts) | The four model-facing staging tools. |

### The session event

Every state change appends a log-only `plugin-authoring/candidate` session event to the acting agent's session, carrying the event kind, the candidate id and package name, the post-change state, the candidate hash, the base hash, the review hash, the test hash, the origin, and the reviewer. The event never enters the model surface or derived history; UIs and audits replay it from the log.

### Quotas and limits

`Config` bounds a candidate's file count (`maxFilesPerCandidate`), its total UTF-8 bytes (`maxCandidateBytes`), and the number of retained candidates (`maxCandidates`); it also sets the test timeout (`testTimeoutMs`), the termination grace (`testGraceMs`), the retained output bytes (`outputBytes`), the package-manager executable (`testCommand`), and the staging directory (`directory`). A relative directory resolves under the Harness home; an absolute one is used as given. A candidate file path must be relative, without a leading slash, `..` or `.` segments, a backslash, or a colon.

## Model Experience

### Agent-drafted plugin tools

#### What the model sees

The enabled tools are `plugin_authoring_create`, `plugin_authoring_write`, `plugin_authoring_test`, and `plugin_authoring_submit`. Each returns the affected candidate as JSON. The model attributes a candidate to the session and agent that called the tool, and passes the tool call id as the origin's tool call. The model cannot approve or reject a candidate, and no tool exposes approval; publication also requires a human decision from `ctx.approval`, so a tool call can never publish on its own.

#### Token effect

The tool schemas add four short entries to each request while `enabled` is true, and each result is bounded by `outputBytes` and the candidate limits. With `enabled: false` no tool is registered and nothing is added.

#### KV Cache effect

The tool set is fixed for the plugin's lifetime, so the tool schemas stay stable across requests and the reusable prefix is unaffected; results are appended after existing history.

## Known Limitations and Deferred Work

- **Test runner** — the runner executes the candidate's `scripts.test` through `Config.testCommand` with the `test` argument, so a candidate whose tests need another runner must declare them behind that script. The package exposes no RPC or UI route for approve and reject; a controller that resolves an `Agent` calls the service methods directly. A candidate's staged tree is rejected when any entry is a symbolic link, including a Windows junction.
- **Reviewer attribution** — the recorded `reviewer` is the id of the agent whose call ran the decision, not the identity of the person who answered the approval, because `ctx.approval` returns only an outcome. The human gate is the approval answer; the reviewer field attributes the call.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
