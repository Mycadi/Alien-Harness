---
description: "Package map for the enterprise governance family: organization-aware access decisions and their bridge into Remote access, for deployments choosing or composing enterprise packages."
kind: "package-group"
---

# enterprise/ — enterprise governance family

English | [中文](README.zh.md)

## Summary

The `enterprise/` group adds governance that a single-user harness does not need. Its first capability is `principals`: who a user is in the organization and what data-level decision applies to one action on one target. The group is optional. No package here is enabled in the `dsh` base bundle; a deployment mounts the ones it needs. Designs credit agnes-harness (Apache-2.0); every package is a reimplementation under this repository's conventions.

## Table of Contents

- [Packages](#packages)
- [Related documentation](#related-documentation)
- [Dev Note](#dev-note)

-----

<a id="packages"></a>
## Packages

`principals`, `principals-local`, and `principals-remote-access` form one capability seam: a Service Definition, a Provider, and a Consumer bridge. `deployment-policy` is a small Service Definition on its own. `resource-governance` and `session-telemetry-redaction` are rule sets that mount on existing events. `governance-store` is a library that keeps operator trust decisions; the host opens it over its storage domain.

| Package | What it provides |
|---|---|
| [`deployment-policy/`](deployment-policy/README.md) | Operator-owned grant ceiling per deployment source; refuses a policy file inside the customer deployment directory |
| [`governance-store/`](governance-store/README.md) | Durable per-profile Skill and MCP trust decisions bound to the reviewed revision |
| [`package-signing/`](package-signing/README.md) | Checks each installed bundle against an Ed25519-signed catalog and logs the decision |
| [`principals/`](principals/README.md) | The `ctx.principals` Service Definition: organization hierarchy, matching helpers, and data-level decisions |
| [`principals-local/`](principals-local/README.md) | File-backed Provider that decides from a JSON policy of units, users, roles, and ordered rules |
| [`principals-remote-access/`](principals-remote-access/README.md) | Governs configured Remote endpoints for user principals with principals decisions |
| [`resource-governance/`](resource-governance/README.md) | Allowlists that admit only approved MCP servers and skill providers |
| [`session-integrity/`](session-integrity/README.md) | Hash-chain seals over stored Session event logs, written at each flush and checked on demand |
| [`session-telemetry-redaction/`](session-telemetry-redaction/README.md) | Redacts and bounds exported Session telemetry records, or withholds their bodies |

-----

<a id="related-documentation"></a>
## Related documentation

- [Architecture](../../docs/architecture.md) — capability seams and their roles.
- [Deployment policy subsystem](../../docs/subsystems/deployment-policy.md) — the grant ceiling and its generated `ctx.deploymentPolicy` API.
- [Principals subsystem](../../docs/subsystems/principals.md) — the seam's decision vocabulary and generated `ctx.principals` API.
- [`dsh-api-remote-access`](../api/remote-access/README.md) — method-level access that the bridge extends.

<a id="dev-note"></a>
## Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
