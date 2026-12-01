---
description: "按 profile 持久化的 Skill 与 MCP 服务器信任决定，变更串行执行，并通过存储域设施原子写入。"
kind: "package-library"
---

# @deepseek-ai/dsh-governance-store

[English](README.md) | 中文

## 概述

`dsh-governance-store` 记录运维人员对某个 profile 中每个 Skill 与 MCP 服务器的决定：受信任、未信任或已拒绝，以及启用或禁用。每个决定都绑定到它所针对的修订版本，因此编辑会让已审核的条目回到未信任状态。每个 profile 在 `dsh-storage-domain` 域中有一条记录；每次变更是一次原子写入，同一 profile 的变更按调用顺序执行。本包不注册任何插件、服务或事件，也不执行任何决定：启动服务器或加载 Skill 的代码需要读取决定并应用它。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

每个进程打开一次存储，并传入宿主提供服务的 profile：

```ts
import { GovernanceStore } from '@deepseek-ai/dsh-governance-store'
import type { DomainFacility } from '@deepseek-ai/dsh-storage-domain'

declare const domains: DomainFacility // the host's ctx.storageDomain
const store = await GovernanceStore.open(domains, { profiles: ['main'] })

// A Skill scan: a Skill seen for the first time is trusted and enabled, unless it requires review.
await store.applyScan('main', {
  current: [{ resourceId: 'release-notes', revision: 'rev-1' }],
  observed: [{ resourceId: 'release-notes', revision: 'rev-1' }],
  capability: { 'release-notes': 'capability-hash-1' },
})
store.skillState('main', 'release-notes', { revision: 'rev-1', capabilityHash: 'capability-hash-1' })

// An MCP server: a new or edited definition starts untrusted and disabled.
await store.defineMcp('main', 'search', 'rev-1')
await store.setMcpTrust('main', 'search', 'rev-1', 'trusted')
await store.setMcpDesired('main', 'search', 'rev-1', 'enabled')
store.mcpMayStart('main', 'search', 'rev-1') // true only for this revision
```

读取（`snapshot`、`skillState`、`mcpMayStart`）是同步的，数据来自内存。变更返回的 promise 在记录持久化之后才完成。无事可改的变更不会写入。

- **Skill。** 决定会跟随 Skill 跨越编辑：扫描把它重新绑定到新的修订版本与能力哈希。需要审核的 Skill 在二者任一变化时回到未信任状态。`markSkillRemoved` 丢弃 Skill 的决定，并使之后的扫描不再在首次发现时信任它；`clearSkillRemoved` 重新允许它。
- **MCP 服务器。** 修订版本不变的 `defineMcp` 保留原决定。编辑会回到未信任且禁用状态，除非调用方为既不改变运行内容也不改变连接目标的编辑传入 `preservesBehavior: true`。`setMcpTrust` 与 `setMcpDesired` 接收运维人员审核过的修订版本，若此后定义已变化，则以 `GOVERNANCE_STALE_REVISION` 拒绝。
- **拒绝。** 每次拒绝都是带 `GOVERNANCE_*` 代码的 `GovernanceStoreError`。存储未提供服务的 profile 以 `GOVERNANCE_PROFILE_SCOPE` 拒绝。域打开时若已存储的记录不再通过校验，则以域的 `invalid-record` 错误失败。

`mcpMayStart` 是存储定义的唯一启动条件：服务器受信任、已启用，且决定针对的正是即将启动的修订版本。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/store.ts`](src/store.ts) | `GovernanceStore`、`governance` 域，以及按 profile 划分的变更队列 |
| [`src/trust.ts`](src/trust.ts) | 纯规则：扫描决定、Skill 有效状态、MCP 定义与启动规则 |
| [`src/schema.ts`](src/schema.ts) | 已存储记录的类型、校验它们的 zod 模式，以及 id 模式 |
| [`src/error.ts`](src/error.ts) | `GovernanceStoreError` 及其代码 |

### 存储

`governance` 域（版本 1）只有一张表 `profiles`，以 profile 名为键。一次变更读取内存中的记录，构造下一条记录，按模式校验，再用一次 `table.put` 写入，因此存储后端以原子方式发布它。每个 profile 有自己的队列：变更在该 profile 的上一次变更完成后才开始，失败的变更不会阻塞下一次。id 必须以字母或数字开头，使 `__proto__` 之类的名字进不了已存储的映射。

### 来源

信任规则参考了 agnes-harness（Apache-2.0）中 `resource-control-store` 的 Skill 与 MCP 信任设计。这里的代码是按本仓库约定重新实现的：保留首次发现决定、编辑时重新绑定、需审核的 Skill，以及绑定修订版本的 MCP 信任；用 `dsh-storage-domain` 取代 agnes-harness 自带的文件写入器与恢复日志，并省略其操作协议。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [`dsh-resource-governance`](../resource-governance/README.zh.md) — 准入 MCP 服务器与 Skill 提供方的允许列表；它回答的问题不同于这里保存的、运维人员对单个条目的决定。
- [`dsh-storage-domain`](../../storage/storage-domain/README.zh.md) — 存储打开的域设施及其写入与关闭行为。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延期工作

这些限制说明本包在哪些场景下不适用。它们是当前的包约束，而不是任务清单。

- **这里不执行决定** — 目前没有任何包读取该存储。`dsh-skill` 的准入候选项没有修订版本或能力哈希，所以要把 Skill 决定接入准入，需要先有这些字段。
- **一个进程拥有一个存储** — 域在每个进程中只能打开一次，并且没有跨进程锁。两个进程写同一个存储根目录可能互相覆盖对方的变更。
- **没有变更历史** — 存储只保留当前决定，不写入记录谁做了决定的审计记录。
- **Skill 能力哈希由调用方提供** — 存储只比较它们，不计算它们。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作背景——点击展开</summary>

无。

</details>
