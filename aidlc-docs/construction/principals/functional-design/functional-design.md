# U3 principals: functional design

Scope: FR-3. Three packages in a new `packages/enterprise/` group: `principals` (Service Definition), `principals-local` (Provider), `principals-remote-access` (Consumer).

Reference design (reimplemented, no source copied): agnes `PrincipalsSeam` and `authz.json`. The agnes local provider allowed everything. This provider decides.

## Gap against existing DSH mechanism

`ctx.remoteAccess` already authorizes method calls of non-owner Peers with roles, bindings and conditions. It has no organization hierarchy, no row scope, no field mask, no limits, no approval outcome, no expiry, and no decision id. U3 adds those as a data-level decision and bridges its method-level part into `remoteAccess`, so there is one decision site per concern and no second RBAC engine.

## Decisions

| # | Decision | Why |
|---|---|---|
| D1 | The seam is synchronous. | `RemoteAccessPolicy.bindings()` and conditions are synchronous and read in-memory state; an async seam would force a cache in the Consumer. An IdP-backed Provider can keep its own in-memory snapshot. |
| D2 | The principal kind is `user`, `{ kind: 'user', id: PrincipalUserId }`, declared by `principals`. | `PrincipalMap` is merge-extensible; the value carries no credential and is safe in a Session log. |
| D3 | First matching rule wins. Order: the user's role list, then each role's rule list. | Deterministic and explainable. `deny` rules placed earlier act as exceptions. |
| D4 | A rule that has expired is skipped, not denied. | Expiry ends a grant; it is not a prohibition. The `Decision.expiresAt` of an allow carries the rule's expiry so callers do not cache past it. |
| D5 | No matching rule yields `deny` with reason `no-grant`; an unknown principal yields `deny` with `unknown-principal`. | Default deny. |
| D6 | Row scopes: `all_org`, `self`, `own_dept`, `dept_subtree`, `named_regions`. `ref(...)` is not ported. | `ref` needs an external reference store that DSH does not have. |
| D7 | `Principals.expandRowScope(actor, scope)` resolves a scope to concrete org units or the user id. | `dept_subtree` has no meaning for a consumer without the hierarchy. |
| D8 | The Provider reads one policy file, validated with zod after `inspectJsonData`. `maxPolicyBytes` and `maxPolicyDepth` are Config fields. | Fail loud at load; bounded input from disk. |
| D9 | `reload()` re-reads the file, swaps atomically, and emits `principals/changed`. A failed reload keeps the old policy and throws. | A bad edit must not widen or drop access silently. |
| D10 | The Provider emits `principals/decision` for every `authorize()` call. It does not write Session events. | U3 decides for Peers, not for model requests. Session events are written by U6, where decisions shape model-visible tool results (model-visible ⟺ logged). |
| D11 | The bridge governs only the explicit `governedActions` list from its Config, mapped to target kind `endpoint` with the action name as id and action `execute`. | A role action list must be closed, and DSH has no endpoint catalog the bridge could enumerate. Fails loud when the list is empty or malformed. |
| D12 | `require_approval` maps to a `remoteAccess` deny with reason `approval-required`. | DSH has no approval flow for Peer calls yet; refusing is the safe reading. |

## Domain model

- `Target`: `{ kind, id }`. Kinds: datasource, db, table, field, model, skill, mcp, kb, menu, button, endpoint. `id` is 1 to 256 characters.
- `Action`: `select`, `export`, `execute`, `discover`, or `admin.<name>` with `<name>` matching `[a-z_]{1,32}`.
- `Decision`: `{ decisionId, effect: allow | deny | require_approval, rowFilter?, fieldMask?, limits?, reason, expiresAt? }`.
- `Actor`: `{ userId, orgUnit?, roles }`.
- Policy file: `{ version: 1, orgUnits: [{ id, parent? }], users: [{ id, orgUnit?, roles }], roles: [{ name, rules }] }`. A rule is `{ effect, actions, targets, rowFilter?, fieldMask?, limits?, expiresAt?, reason? }`. Target ids match exactly, by prefix with a trailing `*`, or all with `*`. Actions match exactly or with `*`.
- Validation at load: unique ids, parents and org units that exist, no hierarchy cycle, users' roles defined, `expiresAt` parses as an ISO instant.

## Failure behavior

- Load errors throw `HarnessError` with codes `PRINCIPALS_POLICY_INVALID` or `PRINCIPALS_POLICY_UNREADABLE`.
- `authorize()` never throws for a well-typed call; it returns a deny.
- A bridge condition that throws is already contained by `remoteAccess` as `policy-failed`.

## Test plan

- `principals`: hierarchy (subtree, cycles, unknown parent, duplicates), matching helpers, `expandRowScope`, abstract class via a stub subclass.
- `principals-local`: every effect, ordering, expiry, wildcard matching, default deny, unknown principal, decision and changed events, reload success and failure, load failures (missing file, oversized, bad JSON, schema violations).
- `principals-remote-access`: policy registered and disposed with the plugin, allow, deny, approval, unknown principal, `invalidate` on `principals/changed`, config validation.
