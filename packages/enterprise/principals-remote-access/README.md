---
description: "Bridge from the principals seam into Remote access for deployments and maintainers governing selected Remote endpoints and events for user principals."
kind: "package-reference"
---

# @deepseek-ai/dsh-principals-remote-access

English | [中文](README.zh.md)

## Summary

`dsh-principals-remote-access` registers the Remote access policy for `user` principals. For each action in its `governedActions` list it asks `ctx.principals.authorize(principal, 'execute', { kind: 'endpoint', id: action })` and allows the call only when the decision is `allow`. Every other endpoint stays denied for users. Owner access is unchanged. The package turns the decision into a method-level answer only; row filters, field masks, and limits stay with the Consumer that reads the decision itself.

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

Load a principals Provider and Remote access, then list the endpoints and events users may reach:

```yaml
- name: '@deepseek-ai/dsh-principals-local'
  config:
    policyFile: ./principals.json
- name: '@deepseek-ai/dsh-principals-remote-access'
  config:
    governedActions:
      - session/list
      - event:session/updated
```

`governedActions` is required and non-empty. Each entry is `<namespace>/<method>` or `event:<name>`, at most 256 characters. A malformed entry fails at load. The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-principals-remote-access) lists the field.

### What a policy rule means

The policy file names these actions as `execute` on a target of kind `endpoint` whose id is the action string:

```json
{ "effect": "allow", "actions": ["execute"], "targets": [{ "kind": "endpoint", "id": "session/*" }] }
```

| Decision | Remote access answer |
|---|---|
| `allow` | The call is allowed |
| `deny` | Refused with the decision's `reason` (`no-grant` when no rule covers it) |
| `require_approval` | Refused with `approval-required` |
| Principal is not a listed user | Refused with `unknown-principal` |
| Action not in `governedActions` | Refused with `no-allow` |

A refused call surfaces as `remote-access/denied` with that reason. The package invalidates access snapshots on `principals/changed`, so open Peers see a policy reload without reconnecting.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: `Config`, the user policy, and the `principals/changed` listener |

### Design

The bridge registers one `RemoteAccessPolicy` for the `user` kind. Its `bindings()` returns nothing for a principal the Provider does not know, and otherwise one `global`-resource binding whose role lists the governed actions and whose condition calls `authorize`. Remote access calls a condition only for a listed action, so unlisted endpoints never reach principals. `explain()` names `unknown-principal` for an unlisted user.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-principals`](../principals/README.md) — the decision fields and events.
- [`dsh-principals-local`](../principals-local/README.md) — the file-backed Provider.
- [`dsh-api-remote-access`](../../api/remote-access/README.md) — roles, bindings, conditions, and snapshots.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the bridge is not the right tool. They are current package constraints, not a task backlog.

- **Global resource only** — the binding names the `global` resource, so a governed call that touches another resource kind has no matching binding and is refused with `no-allow`.
- **Method level only** — the bridge reads `effect` and `reason`; it does not apply row filters, field masks, or limits.
- **No approval flow** — `require_approval` is a refusal here.
- **Static list** — the governed endpoints are fixed by configuration, not derived from the policy file.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
