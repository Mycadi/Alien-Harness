---
description: "Checks each installed bundle against an Ed25519-signed catalog of approved content and records every install decision in an append-only log, for operators who control which plugins their profiles may run."
kind: "package-reference"
---

# @deepseek-ai/dsh-package-signing

English | [中文](README.zh.md)

## Summary

`dsh-package-signing` mounts a listener on `plugin-manager/admit-install`. After pnpm installs a bundle, the listener hashes the installed files and looks the name, version, and hash up in a catalog an operator signed with an Ed25519 key. In `enforce` policy, content the catalog does not list is refused and the profile files are restored. Every decision is appended to a JSON-lines log. Design credit: agnes-harness (Apache-2.0); this is a reimplementation on DSH's own install event.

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

Sign the catalog off the deployment host, keep the private key there, and give the plugin only the public key.

```ts
import { signCatalog, treeDigest } from '@deepseek-ai/dsh-package-signing'

declare const privateKeyPem: string // Ed25519 private key; never stored on the deployment host
const digest = await treeDigest('node_modules/acme-plugin', { maxFiles: 20_000, maxBytes: 256 * 1024 * 1024 })
const catalog = signCatalog({
  keyId: 'ops-2026',
  issuedAt: new Date().toISOString(),
  entries: [{ name: 'acme-plugin', version: '1.2.0', treeDigest: digest, publisher: 'Acme Corp' }],
}, privateKeyPem)
// Write JSON.stringify(catalog) to the file catalogPath names.
```

```yaml
- name: '@deepseek-ai/dsh-package-signing'
  config:
    policy: enforce
    catalogPath: /etc/dsh/approved-packages.json
    keys:
      ops-2026: |
        -----BEGIN PUBLIC KEY-----
        ...
        -----END PUBLIC KEY-----
    auditPath: /var/log/dsh/package-installs.jsonl
```

The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-package-signing) lists every field. Load the plugin in the same profile as `dsh-plugin-manager`; the manager asks it before it selects the installed bundle.

### What is checked

| Policy | A package is admitted when |
|---|---|
| `enforce` (default) | the verified catalog lists its exact name and version, and the installed files hash to the listed `treeDigest` |
| `record` | always; the decision and any problem are only recorded |

A refusal restores `package.json`, the lockfile, and `node_modules` as they were. The result is an operation error: `<name> refused by policy: <reason>`. The catalog is read and verified again on every install, so replacing it takes effect without a restart. The keys come only from configuration; a key a downloaded package ships is never consulted.

### The decision log

`auditPath` names a file that receives one JSON object per line: time, name, version, spec, tree digest, `admitted` or `refused`, the catalog's publisher, and a note. It records refusals as well as admissions. Appends complete in call order and the file is created with owner-only permission on POSIX hosts. An empty `auditPath` records nothing.

### Failure behavior

| Situation | Result |
|---|---|
| `enforce` without `catalogPath`, a catalog without `keys`, or a key that is not an Ed25519 public key | Plugin fails to load, `PACKAGE_SIGNING_INVALID_CONFIG` |
| The catalog is unreadable, over 1 MiB, malformed, names an unknown key, or fails its signature at load | Plugin fails to load, `PACKAGE_SIGNING_CATALOG` |
| The same happens to the catalog at install time | The install is refused with the catalog reason under `enforce`, and admitted with the reason noted under `record` |
| The installed tree holds a link or special file, or exceeds `maxFiles` or `maxBytes` | The install is refused under `enforce`, `PACKAGE_SIGNING_TREE` is the noted reason |
| The log cannot be written for an install the catalog approved | The install is refused with `the install could not be recorded` |
| The log cannot be written for an install already refused | The refusal stands and a warning is logged |

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: `Config`, load-time validation, and the `plugin-manager/admit-install` listener |
| [`src/digest.ts`](src/digest.ts) | `treeDigest`: sorted path and file-hash lines hashed with SHA-256 |
| [`src/catalog.ts`](src/catalog.ts) | Catalog schema, canonical JSON, `signCatalog`, and signature verification |
| [`src/audit.ts`](src/audit.ts) | `AuditLog`: serialized appends of JSON lines |
| [`src/error.ts`](src/error.ts) | `PackageSigningError` and its codes |

### Design

The digest covers each file's relative path and content hash. It skips `node_modules` and `.git` at every depth, ignores modes and timestamps, and refuses links and special files, so a link cannot make the hash cover a file outside the package. The signature covers the catalog statement in canonical JSON, with keys sorted at every depth, so a re-serialized file verifies the same.

The listener is asynchronous because it reads files. The manager dispatches the event with `ctx.serial`, so listeners run in order and the first refusal reason ends the install.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-plugin-manager`](../../boot/plugin-manager/README.md) — the `installBundle` flow and the `plugin-manager/admit-install` event.
- [`dsh-resource-governance`](../resource-governance/README.md) — allowlists for MCP servers and skill providers, the same kind of operator control at a different install point.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Only `installBundle` is checked** — a bundle that exists before the plugin loads or is edited by hand afterwards is not asked. `updateBundle` installs through `installBundle`, so it is asked too, and so is the reinstallation of the previous version after a failed update: a catalog that lacks the previous version leaves the package uninstalled.
- **pnpm has already run** — the package was fetched and its dependencies were linked before the check. Build scripts stay governed by the plugin manager's own build approval, not by this plugin.
- **No registry attestation** — npm attestations and Sigstore bundles are not read; trust comes only from the catalog the operator signs.
- **Dependencies are not covered** — the digest covers the installed package, not the packages under its `node_modules`. List each package you approve.
- **No key rotation or revocation list** — change `keys` and re-sign the catalog to rotate; there is no expiry on `issuedAt`.
- **The log is not tamper-evident** — it is append-only by convention. Ship it to a store the profile cannot write.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
