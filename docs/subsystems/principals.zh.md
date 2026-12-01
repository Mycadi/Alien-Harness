# Principals

[English](principals.md) | 中文

principals seam（能力接缝）为企业部署回答一个问题：该用户能否对此目标执行此动作，以及适用何种行范围、字段掩码和限制。Service Definition（服务定义）[`@deepseek-ai/dsh-principals`](../../packages/enterprise/principals/README.zh.md)拥有 `ctx.principals`、组织层级、匹配辅助函数和决策词表。[基于文件的 Provider](../../packages/enterprise/principals-local/README.zh.md)根据包含单元、用户、角色和有序规则的 JSON 策略做决定。[Remote access 桥接包](../../packages/enterprise/principals-remote-access/README.zh.md)把方法级决策转换为用户主体的 Remote access 答复。

决策是同步的数据级决策。此 seam 不写入 Session 事件。把决策暴露给模型的 Consumer（消费者）必须自行记录它，因为任何模型可见的内容都必须能从 Session 日志重建。

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — the language sides differ only in locale-specific paired document paths. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.zh.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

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

Types: [Principal](typert.zh.md)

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

Types: [Principal](typert.zh.md)

Source: [`packages/enterprise/principals/src/index.ts`](../../packages/enterprise/principals/src/index.ts)
<!-- END GENERATED cordis-surface -->
