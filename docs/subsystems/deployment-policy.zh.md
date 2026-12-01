# 部署策略

[English](deployment-policy.md) | 中文

部署策略保存运维方允许每个部署来源获得的授权。部署目录由客户编写，并为其来源请求授权；[`@deepseek-ai/dsh-deployment-policy`](../../packages/enterprise/deployment-policy/README.zh.md)拥有 `ctx.deploymentPolicy`，回答运维方的上限覆盖了每个请求中的多少。上限来自一个必须解析到部署目录之外的 JSON 文件，因此部署无法提高自己的上限。文件中未列出的来源上限为空，无法加载的策略会使插件在加载时失败。

<!-- BEGIN GENERATED cordis-surface (gen-cordis-catalog.ts) — do not edit between markers -->

<a id="cordis-surface"></a>

## Cordis API

Generated from source by `scripts/gen-cordis-catalog.ts` (verified fresh by `pnpm run verify-cordis-catalog` in doc-sync; regenerate with `pnpm run gen-cordis-catalog`) — the language sides differ only in locale-specific paired document paths. Signature blocks use a `ts cordis-catalog` fence and keep the original source JSDoc; dispatch modes are defined in the [primer](../cordis-primer.zh.md#dispatch-modes), and the framework-inherited `ctx` API lives in [cordis-api/inherited.md](../cordis-api/inherited.md).

<a id="ctxdeploymentpolicy--deploymentpolicy"></a>

### `ctx.deploymentPolicy` — `DeploymentPolicy`

Operator-owned grant ceiling (`ctx.deploymentPolicy`). A source the operator never mentioned has an empty ceiling, so every grant it requests is refused.

```ts cordis-catalog
/**
 * The grants the operator allows one source.
 * @param sourceId - deployment source id.
 * @returns the ceiling entries; empty for a source the policy does not list.
 */
ceilingFor(sourceId: string): readonly string[]

/**
 * Split a source's requested grants into those the ceiling covers and those it does not. The request comes from
 * a customer-authored descriptor, so a malformed entry is refused instead of throwing.
 * @param sourceId - deployment source id.
 * @param requested - grants the source asks for.
 * @returns granted and refused grants.
 */
check(sourceId: string, requested: readonly string[]): GrantCheck

/**
 * Re-read the policy file and replace the ceiling, then emit `deployment-policy/changed`. When the file can no
 * longer be loaded, the ceiling becomes empty so every grant is refused, `deployment-policy/changed` is emitted,
 * and the failure is rethrown.
 * @throws HarnessError when the file is unreadable, invalid, or inside the deployment directory.
 */
reload(): void
```

Source: [`packages/enterprise/deployment-policy/src/index.ts`](../../packages/enterprise/deployment-policy/src/index.ts)

<a id="deployment-policy-events"></a>

### `deployment-policy/*` events

<a id="deployment-policychanged--emit"></a>

#### `deployment-policy/changed` — emit

The ceiling was reloaded from the policy file, or emptied because the reload failed. Consumers that cache granted capabilities recompute.

```ts cordis-catalog
/**
 * The ceiling was reloaded from the policy file, or emptied because the reload failed. Consumers that cache
 * granted capabilities recompute.
 * @mode emit
 */
'deployment-policy/changed'(): void
```

Source: [`packages/enterprise/deployment-policy/src/index.ts`](../../packages/enterprise/deployment-policy/src/index.ts)
<!-- END GENERATED cordis-surface -->
