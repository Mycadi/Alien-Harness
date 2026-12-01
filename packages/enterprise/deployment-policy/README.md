---
description: "Operator-owned grant ceiling for customer-authored deployments, for operators setting how much a deployment may grant itself and for Consumers that check requested grants."
kind: "package-reference"
---

# @deepseek-ai/dsh-deployment-policy

English | [中文](README.zh.md)

## Summary

`dsh-deployment-policy` registers `ctx.deploymentPolicy`, the grants an operator allows each deployment source. A deployment directory is customer-authored and asks for grants; `check(sourceId, requested)` splits the request into grants the ceiling covers and grants it does not. The ceiling is read from a JSON policy file that must resolve outside the deployment directory, because a ceiling the deployment can edit is self-authorization. A source the file does not list has an empty ceiling and is refused everything. Design credit: agnes-harness (Apache-2.0); this is a reimplementation.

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
- name: '@deepseek-ai/dsh-deployment-policy'
  config:
    policyFile: /etc/dsh/deployment-policy.json
    deploymentDir: /srv/customer/deploy
```

`policyFile` and `deploymentDir` are required. The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-deployment-policy) lists the size and depth limits.

The policy file lists the ceiling per source id:

```json
{
  "version": 1,
  "sources": {
    "crm-sync": ["notes/read", "files/*"],
    "report-export": []
  }
}
```

A source id is lowercase letters, digits, and `-`, starting with a letter, at most 64 characters. A grant is `/`-separated segments of letters, digits, `.`, `_`, and `-`, at most 256 characters, optionally ending in `/*`. A file has at most 256 sources and 64 grants per source. Unknown keys fail the load.

### Checking a request

| Call | Answer |
|---|---|
| `ceilingFor(sourceId)` | The listed grants; empty for an unlisted source |
| `check(sourceId, requested)` | `{ granted, refused }`, in request order and without duplicates |
| `reload()` | Re-reads the file and emits `deployment-policy/changed` |

An exact entry covers only itself. `files/*` covers `files/a`, `files/a/b`, and the narrower `files/a/*`, but not `files` and not a wider pattern. A malformed requested grant is refused rather than thrown, since the request is customer-authored.

### Failure behavior

| Situation | Result |
|---|---|
| Policy file or deployment directory cannot be resolved or read | Plugin fails to load, `DEPLOYMENT_POLICY_UNREADABLE` |
| Policy file resolves inside the deployment directory | Plugin fails to load, `DEPLOYMENT_POLICY_SELF_AUTHORIZATION` |
| File is oversized, not JSON, too deep, or violates the schema | Plugin fails to load, `DEPLOYMENT_POLICY_INVALID` |
| `reload()` hits any of these | The ceiling becomes empty, `deployment-policy/changed` is emitted, and the error is thrown |

Paths are compared after resolving links, so a link or a `..` segment cannot place the file inside the directory.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | `DeploymentPolicy` service: `Config`, path containment, bounded loading, `check()`, `reload()` |
| [`src/grants.ts`](src/grants.ts) | Grant syntax and the coverage rule |

### Design

Loading resolves both real paths, refuses a policy file whose relative path from the deployment directory does not leave it, then reads through `dsh-json-boundary` and a strict schema. The ceiling is immutable between reloads.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Deployment policy subsystem](../../../docs/subsystems/deployment-policy.md) — the generated `ctx.deploymentPolicy` API.
- [`dsh-json-boundary`](../../util/json-boundary/README.md) — the bounded JSON inspection used for loading.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Grants are opaque strings** — the package compares text and does not know what a grant allows. A Consumer maps grants to capabilities.
- **No version ranges** — a grant has no version component; encode one in the segments if a deployment needs it.
- **Operator-controlled placement** — the package compares paths but cannot stop an operator from pointing `deploymentDir` somewhere unrelated to the real deployment.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
