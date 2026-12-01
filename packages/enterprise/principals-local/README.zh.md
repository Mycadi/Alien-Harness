---
description: "基于文件的 principals Provider（提供者），供部署与维护者编写、加载或调试包含组织单元、用户、角色和有序规则的 JSON 策略。"
kind: "package-reference"
---

# @deepseek-ai/dsh-principals-local

[English](README.md) | 中文

## 概述

`dsh-principals-local` 根据一个 JSON 策略文件实现 [`principals`](../principals/README.zh.md) seam（能力接缝）。文件列出组织单元、用户和角色；每个角色持有有序规则，对目标上的动作允许、拒绝或要求审批，并可附带行范围、字段掩码、行数限制和过期时间。第一条匹配的规则做出决定，没有规则覆盖的请求会被拒绝。策略在插件加载时载入，也可按需重新加载；文件无效时插件不会加载。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [已知限制与延后工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

### 配置

挂载插件并给出策略文件的路径：

```yaml
- name: '@deepseek-ai/dsh-principals-local'
  config:
    policyFile: ./principals.json
```

`maxPolicyBytes`（默认 1 MiB）和 `maxPolicyDepth`（默认 16，最大 256）在编译之前限制文件大小与嵌套深度。每个字段见[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-principals-local)。

### 编写策略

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

用户的角色按列出的顺序查询，每个角色内的规则也按列出的顺序查询。第一条动作列表、目标列表和过期时间都覆盖该请求的规则做出决定。应把范围窄的拒绝规则放在范围宽的允许规则之前。`expiresAt` 已过的规则会被跳过，由下一条规则决定。

`rowFilter`、`fieldMask` 和 `limits` 只属于 `allow` 规则。决策的 `reason` 是规则的 `reason`，规则没有设置时为 `<角色>#<序号>`；没有规则覆盖的请求以 `no-grant` 拒绝，不是已列出用户的主体以 `unknown-principal` 拒绝。

### 重新加载

`reload()` 重新读取文件并一次性替换策略，然后触发 `principals/changed`。新文件无效时，`reload()` 抛出异常，原策略保持生效。

### 失败

文件无法读取时抛出 `PRINCIPALS_POLICY_UNREADABLE`。文件过大、不是 JSON、嵌套过深或违反 schema 时抛出 `PRINCIPALS_POLICY_INVALID` 并指出出错的路径。重复的用户或角色、用户引用了未定义的角色或未列出的组织单元、组织单元的父级未知或形成环，也使用同一错误码。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | `LocalPrincipals`：文件加载、`authorize`、`reload`、行范围展开 |
| [`src/policy.ts`](src/policy.ts) | 策略文件 schema（zod）及其编译形式 |
| [`src/evaluate.ts`](src/evaluate.ts) | `firstMatch`：带过期时间的有序规则评估 |

### 设计

文件先经过 `JSON.parse`，再由 [`dsh-json-boundary`](../../util/json-boundary/README.zh.md) 的 `inspectJsonData` 检查字节数与深度，最后通过严格 schema，所以未知键会报错，而不是被静默忽略。编译时一次性把每个用户解析为 `Actor`、每个角色解析为其规则，因此 `authorize` 是同步的内存扫描。此 Provider 不写入 Session 事件，只触发 `principals/decision` 供审计监听器使用。

### 来源

策略模型参考 agnes-harness（Apache-2.0）的 principals seam，其本地 Provider 允许一切请求。本包增加了策略文件和首条匹配评估，没有复制任何源文件。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [`dsh-principals`](../principals/README.zh.md)——此 Provider 实现的 seam 及决策字段。
- [`dsh-principals-remote-access`](../principals-remote-access/README.zh.md)——在 Remote 端点上执行决策。
- [enterprise 组地图](../README.zh.md)——同组的其他企业级包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延后工作

这些限制说明此 Provider 不适用的场景，是当前包的约束，而不是任务待办。

- **不监视文件**——只有调用 `reload()` 才会重新加载；单独编辑文件不会改变任何行为。
- **没有规则继承**——角色只持有自己的规则，不继承其他角色；用户所属的组织单元本身不授予任何权限。
- **封闭词表**——动作和目标类型是 seam 规定的固定集合；规则中出现其他值会使加载失败。
- **单个文件**——整个组织写在一份受大小限制的文档中。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
