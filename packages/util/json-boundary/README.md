---
description: "Bounded, getter-free inspection of untrusted JSON-shaped data that returns a detached copy or the reason the value was refused."
kind: "package-library"
---

# @deepseek-ai/dsh-json-boundary

English | [中文](README.zh.md)

## Summary

`dsh-json-boundary` inspects untrusted JSON-shaped data before it is stored, logged, or forwarded. `inspectJsonData` walks the value without calling getters or `toJSON`, enforces a byte limit and a nesting limit while it walks, and returns a detached copy or a typed refusal reason. It refuses cycles, class instances, symbol keys, sparse arrays, accessor properties, `JSON.rawJSON` objects, and numbers JSON cannot carry unchanged. The package registers no service.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Inspect a value from a model, tool, or wire source before trusting it:

```ts
import { inspectJsonData } from '@deepseek-ai/dsh-json-boundary'

declare const payload: unknown
const result = inspectJsonData(payload, { maxBytes: 65_536, maxDepth: 32 })
if (!result.ok) throw new Error(`payload refused: ${result.reason}`)
result.value // detached JsonValue
result.bytes // exact UTF-8 size of its JSON text
```

Both limits are required; the package has no defaults. `maxBytes` is a non-negative safe integer and `maxDepth` is an integer from 0 to 256, where a top-level container is depth 0. Any other limit returns `invalid-limit`. The function never throws; a Proxy trap that throws is reported as `unreadable`.

The refusal reasons are `invalid-limit`, `too-deep`, `over-limit`, `cycle`, `lossy-number`, `unsupported-type`, `raw-json`, `non-plain-object`, `symbol-key`, `sparse-array`, `non-data-property`, and `unreadable`. The reason never contains the rejected value, so it is safe to log.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/inspect.ts`](src/inspect.ts) | `inspectJsonData` and the limit, result, and reason types |

### Origin

The walk follows the `inspectJsonData` design in the `protocol-validation` package of agnes-harness. This code is a reimplementation under this repository's conventions. It reuses `hasPlainPrototype` from `dsh-util-values`, requires explicit limits, reports a closed set of reasons, and rejects negative zero. Image admission stays in `dsh-attachment-local`, and schema validation stays with the schema library each package already uses.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-util-values`](../values/README.md) — `isJsonValue` and `snapshotJsonValue` check lossless JSON without a size or depth limit.
- [Error-handling rules](../../../.agents/skills/dsh-error-handling/SKILL.md) — how refusals at a trust boundary are typed and reported.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Not a schema validator** — the package checks that data is bounded JSON, not that it has the fields a caller expects.
- **Size is checked after a lower-bound walk** — escape sequences can make the serialized text larger than the running estimate, so the exact size is measured once at the end.
- **Recursive walk** — `maxDepth` is capped at 256 to keep the call stack safe.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
