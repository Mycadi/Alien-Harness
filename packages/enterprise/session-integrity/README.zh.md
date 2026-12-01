---
description: "对已存储的会话事件日志生成哈希链封印，在每次 flush 时写入并可按需校验，供需要发现已记录会话被编辑、删除或截断的运维方使用。"
kind: "package-reference"
---

# @deepseek-ai/dsh-session-integrity

[English](README.md) | 中文

## 概述

`dsh-session-integrity` 注册 `ctx.sessionIntegrity`。每次 `session/flush` 之后，它读取会话已持久化的事件，在其上延伸一条 SHA-256 哈希链，并把链头存入自己的存储域。`verify(id)` 根据已存储的日志重新计算哈希链，报告已封印前缀内被编辑、删除、重排或截断的事件。会话日志格式不变。设计参考 agnes-harness（Apache-2.0）；本包以旁路封印的方式重新实现。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [已知限制与暂缓事项](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

### 配置

```yaml
- name: '@deepseek-ai/dsh-session-integrity'
  config:
    sealOnFlush: true
    pageSize: 500
```

插件依赖 `storageDomain` 和 `sessionPersistence`。两个字段见[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-session-integrity)。

### 封印与校验

```ts
import { type Context } from '@deepseek-ai/cordis'
import { type SessionId } from '@deepseek-ai/dsh-session'

declare const ctx: Context & { sessionIntegrity: import('@deepseek-ai/dsh-session-integrity').SessionIntegrity }
declare const id: SessionId

const sealed = await ctx.sessionIntegrity.seal(id) // { eventCount, headDigest, added }
const checked = await ctx.sessionIntegrity.verify(id) // { sealedEvents, unsealedEvents }
```

| 调用 | 结果 |
|---|---|
| `seal(id)` | 把封印延伸到上次封印之后已存储的事件，返回 `{ eventCount, headDigest, added }`。没有事件的会话没有封印 |
| `verify(id)` | 重新读取整个日志，返回 `{ sealedEvents, unsealedEvents }`；已封印前缀不再匹配时抛出错误 |

开启 `sealOnFlush` 后，每次 `session/flush` 会先 flush `ctx.sessionPersistence`，再封印该会话。封印是对已持久化内容的检查点，因此最近一次 flush 之后追加的事件在下一次 flush 前处于未封印状态。

### 失败行为

| 情形 | 结果 |
|---|---|
| 已封印前缀内的事件被修改、从中间删除或被插入 | `seq` 顺序被破坏时 `verify` 抛出 `SESSION_INTEGRITY_SEQUENCE`，否则抛出 `SESSION_INTEGRITY_MISMATCH` |
| 日志中的事件少于封印覆盖的数量 | `seal` 和 `verify` 抛出 `SESSION_INTEGRITY_TRUNCATED` |
| 没有该 id 的已存储会话 | 持久化服务抛出 `SessionPersistenceNotFoundError` |
| flush 期间封印失败 | 记录警告，保留之前的封印，flush 本身不失败 |

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节：点击展开</summary>

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | `SessionIntegrity` Service、`Config`、`session/flush` 监听器和按会话串行的队列 |
| [`src/chain.ts`](src/chain.ts) | 规范化 JSON、链接函数和 `extendChain` |
| [`src/schema.ts`](src/schema.ts) | `session_integrity` 存储域及其 `seals` 表 |
| [`src/error.ts`](src/error.ts) | `SessionIntegrityError` 及其错误码 |

### 设计

每个链接是算法名、会话 id、上一个链接和一个事件的规范化 JSON 的 SHA-256。键在每一层按序排列，值为 `undefined` 的成员被忽略，所以事件经过存储往返前后哈希相同。绑定会话 id 能避免被复制到另一个会话的日志通过那个会话的封印校验。

封印是每个会话一条记录：事件数、链头和写入时间。会话日志本身不被改动，因此不涉及 `SESSION_FORMAT_VERSION` 变更。`seal` 只读取最后一个已封印事件来发现截断，再读取新事件，所以开销随新事件数增长。`verify` 读取整个日志。

同一会话的 seal 与 verify 调用按顺序执行，不同会话的调用并发执行。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [`dsh-session-persistence`](../../session/session-persistence/README.zh.md)：封印所读取的日志存储。
- [`dsh-package-signing`](../package-signing/README.zh.md)：已安装组合包的签名目录，是插件侧的对应控制。
- [企业组包映射](../README.zh.md)：同组的其他企业级包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与暂缓事项

这些限制说明本包不适用的场景，是当前包的约束，不是待办清单。

- **不防御能同时写两个存储的人**：哈希链不使用密钥。能同时改写会话日志和 `session_integrity` 存储域的人可以生成匹配的哈希链。请为存储域设置独立权限，或把链头摘要复制到 profile 无法写入的存储。
- **最近一次 flush 之后的事件未封印**：`verify` 把它们报告为 `unsealedEvents`，无法为其担保。
- **`verify` 是线性的**：它重新读取整个日志，应按需运行，不要在每次请求时运行。
- **`seal` 不重新检查旧内容**：它能发现日志被截到封印之下，发现不了已覆盖前缀内的编辑；`verify` 两者都能发现。
- **封印从插件启动时开始**：此前已存储的会话会在下一次 flush 时对整个日志封印，担保的是那一刻日志的样子。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文：点击展开</summary>

无。

</details>
