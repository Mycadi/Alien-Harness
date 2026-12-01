# Principals

English | [中文](principals.zh.md)

The principals seam answers one question for enterprise deployments: for this user, may this action run on this target, and under which row scope, field mask, and limits. The Service Definition [`@deepseek-ai/dsh-principals`](../../packages/enterprise/principals/README.md) owns `ctx.principals`, the organization hierarchy, the matching helpers, and the decision vocabulary. The [file-backed Provider](../../packages/enterprise/principals-local/README.md) decides from a JSON policy of units, users, roles, and ordered rules. The [Remote access bridge](../../packages/enterprise/principals-remote-access/README.md) turns method-level decisions into Remote access answers for user principals.

Decisions are synchronous and data-level. The seam writes no Session event. A Consumer that exposes a decision to a model must log it itself, because anything model-visible has to be reconstructable from the Session log.

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — the language sides differ only in locale-specific paired document paths. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

<a id="ctxprincipals--principals-abstract-seam"></a>

### `ctx.principals` — `Principals` (abstract seam)

Service Definition of the principals capability seam; Providers implement every member.

```ts cordis-catalog
/**
 * Resolve a Peer's principal to the user the policy knows.
 * @param principal - caller identity of a Peer.
 * @returns the actor, or `undefined` for a principal that is not a listed `user`.
 */
abstract actorOf(principal: Principal): Actor | undefined

/**
 * Decide one action on one target. Never throws for a well-formed request; an unknown principal and a
 * missing grant are deny decisions. Emits `principals/decision` before returning.
 * @param principal - caller identity of a Peer.
 * @param action - the requested action.
 * @param target - the requested target.
 * @returns the decision, with a fresh `decisionId`.
 */
abstract authorize(principal: Principal, action: Action, target: Target): Decision

/**
 * Resolve a row scope for one actor.
 * @param actor - the actor the scope applies to.
 * @param scope - the scope a decision carried.
 * @returns concrete users, units, or regions a Consumer can filter rows by.
 */
abstract expandRowScope(actor: Actor, scope: RowScope): ExpandedRowScope

/**
 * The unit and all its descendants.
 * @param unit - root of the subtree.
 * @returns the unit followed by its descendants; empty when the unit is not listed.
 */
abstract subtreeOf(unit: OrgUnitId): readonly OrgUnitId[]
```

Types: [Principal](typert.md)

Source: [`packages/enterprise/principals/src/index.ts`](../../packages/enterprise/principals/src/index.ts)

<a id="principals-events"></a>

### `principals/*` events

<a id="principalschanged--emit"></a>

#### `principals/changed` — emit

The policy behind the Provider changed. Consumers that cache decisions or derived access, such as the Remote access snapshots, recompute.

```ts cordis-catalog
/**
 * The policy behind the Provider changed. Consumers that cache decisions or derived access, such as the
 * Remote access snapshots, recompute.
 * @mode emit
 */
'principals/changed'(): void
```

Source: [`packages/enterprise/principals/src/index.ts`](../../packages/enterprise/principals/src/index.ts)

<a id="principalsdecision--emit"></a>

#### `principals/decision` — emit

One `authorize()` call was answered. Audit and observability listeners subscribe here; the decision is already final.

```ts cordis-catalog
/**
 * One `authorize()` call was answered. Audit and observability listeners subscribe here; the decision is
 * already final.
 * @param principal - the caller the decision is about.
 * @param action - the requested action.
 * @param target - the requested target.
 * @param decision - the answer returned to the caller.
 * @mode emit
 */
'principals/decision'(principal: Principal, action: Action, target: Target, decision: Decision): void
```

Types: [Principal](typert.md)

Source: [`packages/enterprise/principals/src/index.ts`](../../packages/enterprise/principals/src/index.ts)
<!-- END GENERATED cordis-surface -->
