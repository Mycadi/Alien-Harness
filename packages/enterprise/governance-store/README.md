---
description: "Durable per-profile Skill and MCP server trust decisions with serial changes and atomic writes through the storage domain facility."
kind: "package-library"
---

# @deepseek-ai/dsh-governance-store

English | [中文](README.zh.md)

## Summary

`dsh-governance-store` records what an operator decided about each Skill and MCP server of a profile: trusted, untrusted, or rejected, and enabled or disabled. Each decision is bound to the revision it was made for, so an edit returns a reviewed item to untrusted. One record per profile lives in a `dsh-storage-domain` domain; each change is one atomic write, and changes of a profile run in call order. The package registers no plugin, service, or event, and enforces nothing: the code that starts a server or loads a Skill reads the decision and applies it.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Open the store once per process, with the profiles the host serves:

```ts
import { GovernanceStore } from '@deepseek-ai/dsh-governance-store'
import type { DomainFacility } from '@deepseek-ai/dsh-storage-domain'

declare const domains: DomainFacility // the host's ctx.storageDomain
const store = await GovernanceStore.open(domains, { profiles: ['main'] })

// A Skill scan: a Skill seen for the first time is trusted and enabled, unless it requires review.
await store.applyScan('main', {
  current: [{ resourceId: 'release-notes', revision: 'rev-1' }],
  observed: [{ resourceId: 'release-notes', revision: 'rev-1' }],
  capability: { 'release-notes': 'capability-hash-1' },
})
store.skillState('main', 'release-notes', { revision: 'rev-1', capabilityHash: 'capability-hash-1' })

// An MCP server: a new or edited definition starts untrusted and disabled.
await store.defineMcp('main', 'search', 'rev-1')
await store.setMcpTrust('main', 'search', 'rev-1', 'trusted')
await store.setMcpDesired('main', 'search', 'rev-1', 'enabled')
store.mcpMayStart('main', 'search', 'rev-1') // true only for this revision
```

Reads (`snapshot`, `skillState`, `mcpMayStart`) are synchronous and come from memory. Changes return a promise that resolves after the record is durable. A change that finds nothing to change writes nothing.

- **Skills.** A decision follows its Skill across edits: the scan rebinds it to the new revision and capability hash. A Skill that requires review returns to untrusted when either changes. `markSkillRemoved` drops a Skill's decisions and stops later scans from trusting it on first sight; `clearSkillRemoved` allows it again.
- **MCP servers.** `defineMcp` with an unchanged revision keeps the decision. An edit starts untrusted and disabled, unless the caller passes `preservesBehavior: true` for an edit that changes neither what runs nor where it connects. `setMcpTrust` and `setMcpDesired` take the revision the operator reviewed and refuse with `GOVERNANCE_STALE_REVISION` when the definition has changed since.
- **Refusals.** Every refusal is a `GovernanceStoreError` with a `GOVERNANCE_*` code. A profile the store does not serve is refused with `GOVERNANCE_PROFILE_SCOPE`. A record that no longer validates when the domain opens fails with the domain's `invalid-record` error.

`mcpMayStart` is the only start condition the store defines: the server is trusted, enabled, and decided for exactly the revision about to start.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/store.ts`](src/store.ts) | `GovernanceStore`, the `governance` domain, and the per-profile change queue |
| [`src/trust.ts`](src/trust.ts) | Pure rules: scan decisions, effective Skill state, MCP definition and start rules |
| [`src/schema.ts`](src/schema.ts) | Stored record types, the zod schema that validates them, and the id patterns |
| [`src/error.ts`](src/error.ts) | `GovernanceStoreError` and its codes |

### Storage

The `governance` domain (version 1) has one table, `profiles`, keyed by profile name. A change reads the in-memory record, builds the next one, validates it against the schema, and writes it with one `table.put`, so the storage backend publishes it atomically. Each profile has its own queue: a change starts after the previous change of that profile has finished, and a failed change does not block the next one. Ids must start with a letter or digit, which keeps `__proto__` and similar names out of the stored maps.

### Origin

The trust rules follow the Skill and MCP trust design in the `resource-control-store` of agnes-harness (Apache-2.0). This code is a reimplementation under this repository's conventions. It keeps the first-sight decision, rebinding on edit, review-required Skills, and revision-bound MCP trust. It replaces agnes-harness's own file writer and recovery journal with `dsh-storage-domain`, and leaves out its operation protocol.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-resource-governance`](../resource-governance/README.md) — allowlists that admit MCP servers and Skill providers; they answer a different question than the operator's per-item decision stored here.
- [`dsh-storage-domain`](../../storage/storage-domain/README.md) — the domain facility the store opens, and its write and close behavior.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Decisions are not enforced here** — no package reads the store yet. `dsh-skill` admission candidates carry no revision or capability hash, so wiring a Skill decision into admission needs those fields first.
- **One process owns a store** — a domain opens once per process, and there is no cross-process lock. Two processes writing the same storage root can overwrite each other's changes.
- **No change history** — the store keeps the current decision only. It writes no audit record of who decided.
- **Skill capability hashes are caller-supplied** — the store compares them and does not compute them.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
