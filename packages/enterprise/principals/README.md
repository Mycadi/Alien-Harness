---
description: "The principals seam for developers and maintainers choosing, consuming, or implementing organization-aware, data-level access decisions over ctx.principals."
kind: "package-reference"
---

# @deepseek-ai/dsh-principals

English | [中文](README.zh.md)

## Summary

`dsh-principals` defines `ctx.principals`, the Service Definition that answers who a user is in the organization and what one action on one target is allowed to do. `authorize(principal, action, target)` returns a `Decision`: an effect (`allow`, `deny`, or `require_approval`), an optional row filter, field mask, row limits, an expiry, and a reason. A Provider owns the policy; a Consumer asks and honors every field of the decision. The package also ships the organization hierarchy, the target and action matching helpers, and the `user` principal kind. It decides nothing by itself and registers no Provider.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Choosing a Provider

Method-level access to Remote endpoints already lives in [`dsh-api-remote-access`](../../api/remote-access/README.md). Choose this seam when a deployment also needs data-level decisions: which tables, models, skills, or endpoints a user may touch, which rows and fields they see, how many rows they may export, and until when. [`dsh-principals-local`](../principals-local/README.md) is the file-backed Provider; [`dsh-principals-remote-access`](../principals-remote-access/README.md) connects any Provider to Remote access.

### Asking for a decision

A Consumer resolves the caller with `actorOf(principal)`, calls `authorize(principal, action, target)`, and acts on the `Decision`:

| Field | Meaning for the Consumer |
|---|---|
| `effect` | `allow` proceeds, `deny` refuses, `require_approval` pauses for a human |
| `rowFilter` | A `RowScope` to turn into concrete rows with `expandRowScope(actor, scope)` |
| `fieldMask` | Field names that stay `visible` and field names that are `masked` |
| `limits` | `maxRows`, and `exportRequiresGrant` when export needs its own grant |
| `expiresAt` | ISO time after which the answer no longer holds |
| `reason` | Name of the rule or fixed reason (`no-grant`, `unknown-principal`) for logs and refusals |
| `decisionId` | Fresh branded id for tying the decision to its audit record |

`authorize` never throws for a well-formed request; an unknown principal and a missing grant are `deny` decisions. A Consumer must not cache a decision past its `expiresAt` or past a `principals/changed` event.

### Actions, targets, and ids

Actions are `select`, `export`, `execute`, `discover`, or `admin.<name>` with a lowercase name of at most 32 characters. Target kinds are `datasource`, `db`, `table`, `field`, `model`, `skill`, `mcp`, `kb`, `menu`, `button`, and `endpoint`; a target id has 1 to 256 characters. A rule pattern matches an id exactly, by `prefix*`, or with `*` for any id.

### Events

`principals/decision` fires after each `authorize` call with the principal, action, target, and decision, for audit and observability listeners. `principals/changed` fires when the Provider's policy changed, so Consumers drop cached decisions. The generated [Cordis API](../../../docs/cordis-api/context.md) lists both event signatures.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | The abstract `Principals` Service Definition, its events, and the package exports |
| [`src/types.ts`](src/types.ts) | Branded ids, targets, actions, row scopes, field masks, limits, and decisions |
| [`src/matching.ts`](src/matching.ts) | `isAction`, `isTarget`, `matchesAction`, `matchesTargetId` |
| [`src/hierarchy.ts`](src/hierarchy.ts) | `OrgHierarchy`: parent links, cycle and reference checks, subtree listing |
| [`src/principal.ts`](src/principal.ts) | The `user` principal kind merged into `PrincipalMap` and `userPrincipal()` |

### Design

The seam is synchronous because Remote access asks it from synchronous conditions and never caches an answer. Row scopes (`all_org`, `self`, `own_dept`, `dept_subtree`, `named_regions`) stay symbolic in a decision; `expandRowScope` resolves them against the organization so the policy file does not repeat unit lists. The `user` principal carries only a branded user id and no credential.

### Origin

The decision model, target kinds, and row scope names follow the principals seam of agnes-harness (Apache-2.0). This package is a reimplementation under this repository's conventions; no source file was copied.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-principals-local`](../principals-local/README.md) — the file-backed Provider and its policy format.
- [`dsh-principals-remote-access`](../principals-remote-access/README.md) — the bridge into method-level Remote access.
- [`dsh-api-remote-access`](../../api/remote-access/README.md) — roles, bindings, and conditions for Remote endpoints.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the seam is not the right tool. They are current package constraints, not a task backlog.

- **No enforcement** — the seam returns decisions; a Consumer that ignores `rowFilter`, `fieldMask`, or `limits` leaks the data they protect.
- **Synchronous Providers only** — a Provider that needs I/O per decision must keep its state in memory.
- **No approval workflow** — `require_approval` names the outcome; collecting the approval is the Consumer's concern.
- **One principal kind** — only `user` principals resolve to an actor; the `owner` and other kinds are unknown principals.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
