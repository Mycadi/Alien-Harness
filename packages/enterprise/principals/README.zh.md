---
description: "principals seam（能力接缝）：供开发者与维护者选择、使用或实现基于 ctx.principals 的组织感知、数据级访问决策。"
kind: "package-reference"
---

# @deepseek-ai/dsh-principals

[English](README.md) | 中文

## 概述

`dsh-principals` 定义 `ctx.principals`，这个 Service Definition（服务定义）回答两件事：用户在组织中是谁，以及对一个目标执行一个动作时允许做什么。`authorize(principal, action, target)` 返回 `Decision`（决策）：效果（`allow`、`deny` 或 `require_approval`）、可选的行过滤、字段掩码、行数限制、过期时间和原因。Provider（提供者）持有策略，Consumer（消费者）发起询问并遵守决策的每个字段。包内还提供组织层级、目标与动作的匹配辅助函数，以及 `user` 主体类型。它自身不做任何决定，也不注册 Provider。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [已知限制与延后工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

### 选择 Provider

Remote 端点的方法级访问控制已由 [`dsh-api-remote-access`](../../api/remote-access/README.zh.md) 提供。部署还需要数据级决策时选择此 seam：用户可以访问哪些表、模型、技能或端点，能看到哪些行和字段，最多可导出多少行，以及授权到何时为止。[`dsh-principals-local`](../principals-local/README.zh.md) 是基于文件的 Provider；[`dsh-principals-remote-access`](../principals-remote-access/README.zh.md) 把任意 Provider 接入 Remote access。

### 请求决策

Consumer 用 `actorOf(principal)` 解析调用者，调用 `authorize(principal, action, target)`，并按 `Decision` 行事：

| 字段 | 对 Consumer 的含义 |
|---|---|
| `effect` | `allow` 继续，`deny` 拒绝，`require_approval` 暂停等待人工 |
| `rowFilter` | 一个 `RowScope`，用 `expandRowScope(actor, scope)` 转换为具体的行范围 |
| `fieldMask` | 保持 `visible`（可见）的字段名与 `masked`（掩码）的字段名 |
| `limits` | `maxRows`，以及导出需要单独授权时的 `exportRequiresGrant` |
| `expiresAt` | ISO 时间，过后该答复不再成立 |
| `reason` | 规则名或固定原因（`no-grant`、`unknown-principal`），用于日志与拒绝信息 |
| `decisionId` | 全新的 branded id，用于把决策关联到审计记录 |

对格式正确的请求，`authorize` 不会抛出异常；未知主体和缺少授权都是 `deny` 决策。Consumer 不得把决策缓存到超过其 `expiresAt` 或 `principals/changed` 事件之后。

### 动作、目标与 id

动作为 `select`、`export`、`execute`、`discover`，或 `admin.<name>`，其中名称由 1 到 32 个小写字母或下划线组成。目标类型为 `datasource`、`db`、`table`、`field`、`model`、`skill`、`mcp`、`kb`、`menu`、`button` 和 `endpoint`；目标 id 为 1 到 256 个字符。规则模式可以精确匹配 id、按 `前缀*` 匹配，或用 `*` 匹配任意 id。

### 事件

每次 `authorize` 调用后会触发 `principals/decision`，携带主体、动作、目标和决策，供审计与可观测性监听器使用。Provider 的策略变化时触发 `principals/changed`，Consumer 应丢弃缓存的决策。两个事件的签名见生成的 [Cordis API](../../../docs/cordis-api/context.zh.md)。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | 抽象的 `Principals` Service Definition、其事件与包导出 |
| [`src/types.ts`](src/types.ts) | branded id、目标、动作、行范围、字段掩码、限制与决策 |
| [`src/matching.ts`](src/matching.ts) | `isAction`、`isTarget`、`matchesAction`、`matchesTargetId` |
| [`src/hierarchy.ts`](src/hierarchy.ts) | `OrgHierarchy`：父子关系、环与引用检查、子树列表 |
| [`src/principal.ts`](src/principal.ts) | 合并进 `PrincipalMap` 的 `user` 主体类型与 `userPrincipal()` |

### 设计

此 seam 是同步的，因为 Remote access 在同步条件中询问它，且从不缓存答复。行范围（`all_org`、`self`、`own_dept`、`dept_subtree`、`named_regions`）在决策中保持符号形式；`expandRowScope` 按组织结构把它们解析为具体范围，因此策略文件无需重复列出单元。`user` 主体只携带 branded 用户 id，不含凭据。

### 来源

决策模型、目标类型和行范围名称参考 agnes-harness（Apache-2.0）的 principals seam。本包按本仓库的约定重新实现，没有复制任何源文件。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [`dsh-principals-local`](../principals-local/README.zh.md)——基于文件的 Provider 及其策略格式。
- [`dsh-principals-remote-access`](../principals-remote-access/README.zh.md)——接入方法级 Remote access 的桥接包。
- [`dsh-api-remote-access`](../../api/remote-access/README.zh.md)——Remote 端点的角色、绑定与条件。
- [enterprise 组地图](../README.zh.md)——同组的其他企业级包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延后工作

这些限制说明此 seam 不适用的场景，是当前包的约束，而不是任务待办。

- **不负责执行**——seam 只返回决策；Consumer 若忽略 `rowFilter`、`fieldMask` 或 `limits`，就会泄露它们所保护的数据。
- **仅限同步 Provider**——每次决策都需要 I/O 的 Provider 必须把状态保存在内存中。
- **没有审批流程**——`require_approval` 只给出结果；收集审批由 Consumer 负责。
- **只有一种主体类型**——只有 `user` 主体会解析为 actor；`owner` 及其他类型都是未知主体。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
