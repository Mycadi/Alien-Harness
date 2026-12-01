---
description: "Learned workspace memory in local Markdown files, injected into the model context and written through an approval-gated tool, for users who want preferences to persist across sessions."
kind: "package-reference"
---

# @deepseek-ai/dsh-memory-file

English | [中文](README.zh.md)

## Summary

`dsh-memory-file` registers `ctx.memory`. It keeps learned workspace preferences in Markdown files under the Harness home, contributes the index to the model context before a step, and registers a `memory_write` tool the agent calls to change the files. Agent access starts **off**: no file is read, no context is injected, and no write tool is registered until the mode is raised. Under `ask`, every write needs human approval. Design credit: agnes-harness (Apache-2.0); this is a reimplementation against the Cordis plugin model without the agnes daemon or Host.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Model Experience](#model-experience)
- [Further Exploration](#further-exploration)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Enabling memory

```yaml
- name: '@deepseek-ai/dsh-memory-file'
  config:
    mode: ask
```

The plugin needs `agents`, `workingDirectory`, `tools`, and `sessionProjections`. Under `ask` it resolves `ctx.get('approval')` for each write; it stays loadable without an approval service, and a write then fails with `MEMORY_APPROVAL_UNAVAILABLE`.

| Field | Default | Meaning |
|---|---|---|
| `mode` | `off` | `off` injects nothing and registers no tool; `ask` requires approval for every write; `auto` writes without approval |
| `indexMaxBytes` | `16384` | UTF-8 byte cap for `MEMORY.md` |
| `indexMaxLines` | `200` | Line cap for `MEMORY.md` |
| `topicMaxBytes` | `32768` | UTF-8 byte cap for one topic file |
| `totalMaxBytes` | `262144` | UTF-8 byte cap across every file in one workspace directory |
| `tokenBudget` | `8192` | UTF-8 byte cap for the index text injected into the context |

The generated [configuration catalog](../../../docs/config-catalog.md) is the exhaustive source for every accepted field.

### Files and location

Memory lives under `<dsh home>/memory/workspaces/<sha256-of-canonical-workspace-path>/`. `MEMORY.md` is the index and the only file injected into the context; flat topic files such as `conventions.md` hold optional detail the agent reads with the ordinary read tools. The workspace path is the session working directory, canonicalized before hashing, so two spellings of one workspace share one directory and two workspaces never share memory.

### Writing memory

The `memory_write` tool creates or replaces one file. It takes `path` (`MEMORY.md` or a bare topic name), `content` (the complete new text), and an optional `base_hash`. `base_hash` is compare-and-swap: when it does not match the stored file, the write fails with `MEMORY_CONFLICT` and nothing changes. A successful write appends a log-only `memory/commit` session event that records the file, the hashes before and after, the committed size, and how the write was authorized.

| Situation | Result |
|---|---|
| `mode` is `off` | No tool is registered |
| The path is not `*.md` or escapes the memory directory | `MEMORY_INVALID_PATH` |
| The content looks like credentials | `MEMORY_SECRET_LIKE_CONTENT` |
| `base_hash` does not match the stored file | `MEMORY_CONFLICT` |
| A per-file or whole-directory cap would be exceeded | `MEMORY_CONSOLIDATION_REQUIRED` |
| An `ask` write is declined, cancelled, or has no channel | `MEMORY_APPROVAL_REJECTED`, `MEMORY_APPROVAL_CANCELLED`, or `MEMORY_APPROVAL_UNAVAILABLE` |

### The injected note

When the mode is not `off`, the first eligible step of a turn appends one durable user-role message holding the fixed header, the workspace directory, the policy, and the index text fitted to `tokenBudget`. The note is re-injected only when the stored files change, so a later step in the same turn or a resumed session sees each revision once. A read-only note is never written back to disk.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/service.ts`](src/service.ts) | `MemoryService`, `Config`, the `agent/pre-step` listener, the write path, and the message and event declarations |
| [`src/tool.ts`](src/tool.ts) | The `memory_write` tool definition and its canonical output |
| [`src/store.ts`](src/store.ts) | Per-workspace atomic writes, serialization, compare-and-swap, and size checks |
| [`src/content.ts`](src/content.ts) | `MemoryFile` values, size validation, and index truncation |
| [`src/render.ts`](src/render.ts) | The model-facing note text |
| [`src/paths.ts`](src/paths.ts) | Canonicalization, the workspace directory hash, and file naming |
| [`src/secret.ts`](src/secret.ts) | The credential filter over the error-sanitization shapes |
| [`src/approval.ts`](src/approval.ts) | The structural approval channel the `ask` write resolves through `ctx.get('approval')` |
| [`src/config.ts`](src/config.ts) | Defaults, validation, and the resolved configuration |
| [`src/error.ts`](src/error.ts) | `MemoryError` and its codes |

### Design

The plugin is a capability seam. `MemoryService` is the service definition and its local file implementation behind `ctx.memory`; the `agent/pre-step` listener and the `memory_write` tool are consumers. Every registration goes through `ctx.on` and `ctx.tools.register`, so unloading the plugin unwinds the context contribution and the tool.

The service registers a `sessionProjections` unit that folds the revision of the latest visible note. The pre-step listener delegates to the rest of the chain, then appends a note only when the step proceeds, the claimed batch is not empty, and the folded revision differs from the current one. Because the note is an ordinary `user/message`, it is reconstructable from the session log.

`MemoryStore` serializes writes with an in-memory promise chain and publishes each file through a synced temporary file plus an atomic rename, so a crash never leaves a partial file under the real name. Compare-and-swap runs inside the serial section, so a concurrent writer cannot slip between the read and the rename. The credential filter reads the same shapes the error sanitizer uses.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-agent-instructions`](../../context/agent-instructions/README.md) — the sibling pre-step contributor for `AGENTS.md`, which takes precedence over memory.
- [`dsh-user-approval`](../../interaction/user-approval/README.md) — the approval service the `ask` mode asks through `ctx.get('approval')`.
- [`dsh-error-sanitization`](../../util/error-sanitization/README.md) — the credential shapes the write filter reuses.
- [context group map](../README.md) — the sibling context packages.

-----

<a id="model-experience"></a>
## Model Experience

### Workspace memory contribution

#### What the model sees

Each eligible step receives one durable user-role message, attributable to the `memory` source, holding the fixed header and the fitted index text. The header states that memory is learned and untrusted, that `AGENTS.md` and project sources take precedence, the workspace memory directory, and the effective policy.

#### Token effect

One note is added per changed revision. The `tokenBudget` field caps the injected index text, while the fixed header lines are not counted against that budget.

#### KV Cache effect

The note is append-only and changes only when the stored files change, so an unchanged revision leaves the reusable request prefix and its KV Cache entries intact.

## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **The note is line-truncated in the context, not on disk** — `tokenBudget` cuts the injected index; the stored file keeps every byte.
- **No live refresh within a turn** — a write during a turn is visible to the next turn's note, not to the step that wrote it.
- **The credential filter is conservative, not complete** — it reads vendor key shapes and opaque runs; a secret without those shapes can still be stored.
- **A shell that is not confined can edit the files directly** — the plugin mediates its own tools, not the filesystem.
- **Memory is not in the project checkpoint** — rewinding code does not roll back learned preferences.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
