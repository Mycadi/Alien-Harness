---
description: "Hash-chain seals over stored Session event logs, written at each flush and checked on demand, for operators who need to detect edits, removals, or truncation of a recorded Session."
kind: "package-reference"
---

# @deepseek-ai/dsh-session-integrity

English | [中文](README.zh.md)

## Summary

`dsh-session-integrity` registers `ctx.sessionIntegrity`. After each `session/flush` it reads the Session's durable events and extends a SHA-256 hash chain over them, then stores the chain head in its own storage domain. `verify(id)` recomputes the chain from the stored log and reports an edited, removed, reordered, or truncated event inside the sealed prefix. The Session log format is unchanged. Design credit: agnes-harness (Apache-2.0); this is a reimplementation as a sidecar seal.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Setting it up

```yaml
- name: '@deepseek-ai/dsh-session-integrity'
  config:
    sealOnFlush: true
    pageSize: 500
```

The plugin needs `storageDomain` and `sessionPersistence`. The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-session-integrity) lists both fields.

### Sealing and verifying

```ts
import { type Context } from '@deepseek-ai/cordis'
import { type SessionId } from '@deepseek-ai/dsh-session'

declare const ctx: Context & { sessionIntegrity: import('@deepseek-ai/dsh-session-integrity').SessionIntegrity }
declare const id: SessionId

const sealed = await ctx.sessionIntegrity.seal(id) // { eventCount, headDigest, added }
const checked = await ctx.sessionIntegrity.verify(id) // { sealedEvents, unsealedEvents }
```

| Call | Answer |
|---|---|
| `seal(id)` | Extends the seal over events stored since the last seal and returns `{ eventCount, headDigest, added }`. A Session with no event has no seal |
| `verify(id)` | Re-reads the whole log and returns `{ sealedEvents, unsealedEvents }`, or throws when the sealed prefix no longer matches |

With `sealOnFlush` on, every `session/flush` first flushes `ctx.sessionPersistence` and then seals that Session. Sealing is a checkpoint of what is durable, so events appended after the last flush are unsealed until the next one.

### Failure behavior

| Situation | Result |
|---|---|
| An event inside the sealed prefix was changed, removed from the middle, or inserted | `verify` throws `SESSION_INTEGRITY_SEQUENCE` for a broken `seq` order, otherwise `SESSION_INTEGRITY_MISMATCH` |
| The log has fewer events than the seal covers | `seal` and `verify` throw `SESSION_INTEGRITY_TRUNCATED` |
| No stored Session has the id | `SessionPersistenceNotFoundError` from the persistence Service |
| Sealing fails during a flush | A warning is logged, the previous seal stays, and the flush itself is not failed |

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | `SessionIntegrity` Service, `Config`, the `session/flush` listener, and the per-Session serial queue |
| [`src/chain.ts`](src/chain.ts) | Canonical JSON, the link function, and `extendChain` |
| [`src/schema.ts`](src/schema.ts) | The `session_integrity` storage domain and its `seals` table |
| [`src/error.ts`](src/error.ts) | `SessionIntegrityError` and its codes |

### Design

Each link is the SHA-256 of the canonical JSON of the algorithm name, the Session id, the previous link, and one event. Keys are sorted at every depth and members whose value is `undefined` are left out, so an event hashes the same before and after a storage round trip. Binding the Session id keeps a log copied into another Session from validating under that Session's seal.

The seal is one record per Session: event count, head link, and write time. The Session log is not touched, so no `SESSION_FORMAT_VERSION` change is involved. `seal` reads only the last sealed event to detect truncation and then the new events, so its cost follows the number of new events. `verify` reads the whole log.

Seal and verify calls for one Session run in order. Calls for different Sessions run concurrently.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-session-persistence`](../../session/session-persistence/README.md) — the log storage the seals read.
- [`dsh-package-signing`](../package-signing/README.md) — a signed catalog for installed bundles, the equivalent control for plugins.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Not a defense against a writer of both stores** — the chain uses no secret key. Someone who can rewrite the Session log and the `session_integrity` domain can produce a matching chain. Protect the domain with separate permissions or copy the head digest to a store the profile cannot write.
- **Events after the last flush are unsealed** — `verify` reports them as `unsealedEvents` and cannot vouch for them.
- **`verify` is linear** — it re-reads the whole log, so run it on demand, not on every request.
- **`seal` does not re-check old content** — it detects a log cut below the seal, not an edit inside the covered prefix. `verify` detects both.
- **Sealing starts when the plugin does** — a Session stored before then is sealed over its whole log at its next flush, which vouches for the log as it is at that moment.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
