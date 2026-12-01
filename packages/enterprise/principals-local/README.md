---
description: "File-backed principals Provider for deployments and maintainers writing, loading, or debugging a JSON policy of organization units, users, roles, and ordered rules."
kind: "package-reference"
---

# @deepseek-ai/dsh-principals-local

English | [中文](README.zh.md)

## Summary

`dsh-principals-local` implements the [`principals`](../principals/README.md) seam from one JSON policy file. The file lists organization units, users, and roles; each role holds ordered rules that allow, deny, or require approval for actions on targets, optionally with a row scope, field mask, row limits, and an expiry. The first matching rule decides, and a request no rule covers is denied. The policy loads when the plugin loads and reloads on demand; an invalid file stops the plugin from loading.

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

Mount the plugin with the path of the policy file:

```yaml
- name: '@deepseek-ai/dsh-principals-local'
  config:
    policyFile: ./principals.json
```

`maxPolicyBytes` (default 1 MiB) and `maxPolicyDepth` (default 16, at most 256) bound the file before it is compiled. The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-principals-local) lists every field.

### Writing a policy

```json
{
  "version": 1,
  "orgUnits": [
    { "id": "hq" },
    { "id": "east", "parent": "hq" }
  ],
  "users": [
    { "id": "alice", "orgUnit": "east", "roles": ["analyst"] }
  ],
  "roles": [
    {
      "name": "analyst",
      "rules": [
        { "effect": "deny", "actions": ["export"], "targets": [{ "kind": "table", "id": "sales.secret" }], "reason": "secret-data" },
        {
          "effect": "allow",
          "actions": ["select", "export"],
          "targets": [{ "kind": "table", "id": "sales.*" }],
          "rowFilter": { "kind": "dept_subtree" },
          "fieldMask": { "visible": ["id", "amount"], "masked": ["ssn"] },
          "limits": { "maxRows": 1000, "exportRequiresGrant": true },
          "expiresAt": "2027-01-01T00:00:00Z"
        }
      ]
    }
  ]
}
```

A user's roles are consulted in listed order, then each role's rules in listed order. The first rule whose action list, target list, and expiry cover the request decides. Put a narrow deny before a broad allow. A rule whose `expiresAt` has passed is skipped, so the next rule decides.

`rowFilter`, `fieldMask`, and `limits` belong to `allow` rules only. A decision's `reason` is the rule's `reason`, or `<role>#<index>` when the rule has none; a request no rule covers is denied with `no-grant`, and a principal that is not a listed user with `unknown-principal`.

### Reloading

`reload()` re-reads the file and swaps the policy in one step, then emits `principals/changed`. When the new file is invalid, `reload()` throws and the previous policy stays active.

### Failures

An unreadable file throws `PRINCIPALS_POLICY_UNREADABLE`. An oversized, non-JSON, too-deep, or schema-violating file throws `PRINCIPALS_POLICY_INVALID` with the offending path. The same code reports a duplicate user or role, a user naming an undefined role or unlisted org unit, and an org unit with an unknown or cyclic parent.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | `LocalPrincipals`: file loading, `authorize`, `reload`, row scope expansion |
| [`src/policy.ts`](src/policy.ts) | The policy file schema (zod) and its compiled form |
| [`src/evaluate.ts`](src/evaluate.ts) | `firstMatch`: ordered rule evaluation with expiry |

### Design

The file passes `JSON.parse`, then `inspectJsonData` from [`dsh-json-boundary`](../../util/json-boundary/README.md) for the byte and depth limits, then the strict schema, so an unknown key is an error rather than a silent no-op. Compilation resolves every user to an `Actor` and every role to its rules once, so `authorize` is a synchronous in-memory scan. The Provider writes no Session events; it emits `principals/decision` for audit listeners.

### Origin

The policy model follows the principals seam of agnes-harness (Apache-2.0), whose local Provider allowed everything. This package adds the policy file and first-match evaluation; no source file was copied.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-principals`](../principals/README.md) — the seam this Provider implements and the decision fields.
- [`dsh-principals-remote-access`](../principals-remote-access/README.md) — enforcing decisions on Remote endpoints.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the Provider is not the right tool. They are current package constraints, not a task backlog.

- **No watching** — the file reloads only when something calls `reload()`; editing it alone changes nothing.
- **No rule inheritance** — a role holds its own rules; roles do not extend other roles, and a user's org unit grants nothing by itself.
- **Closed vocabularies** — actions and target kinds are the fixed sets of the seam; a rule naming another value fails the load.
- **One file** — the whole organization lives in one document under the size limit.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
