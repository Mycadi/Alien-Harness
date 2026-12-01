---
description: "以本地 Markdown 文件保存学到的工作区记忆，注入模型上下文并通过需审批的工具写入，让偏好跨会话保留。"
kind: "package-reference"
---

# @deepseek-ai/dsh-memory-file

[English](README.md) | 中文

## 概述

`dsh-memory-file` 注册 `ctx.memory`。它把学到的工作区偏好保存在 Harness home 下的 Markdown 文件中，在每一步之前把索引作为上下文贡献出去，并注册一个 `memory_write` 工具供 agent 修改文件。agent 访问默认**关闭**：在模式被提高之前不读取文件、不注入上下文、也不注册写工具。在 `ask` 模式下，每次写入都需要人工批准。设计来源：agnes-harness（Apache-2.0）；本包是在 Cordis 插件模型下的重新实现，不依赖 agnes 的 daemon 或 Host。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [模型体验](#model-experience)
- [进一步探索](#further-exploration)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

### 启用记忆

```yaml
- name: '@deepseek-ai/dsh-memory-file'
  config:
    mode: ask
```

本插件需要 `agents`、`workingDirectory`、`tools` 和 `sessionProjections`。在 `ask` 模式下，每次写入都会通过 `ctx.get('approval')` 解析审批服务；即使没有审批服务也能加载，此时写入以 `MEMORY_APPROVAL_UNAVAILABLE` 失败。

| 字段 | 默认值 | 含义 |
|---|---|---|
| `mode` | `off` | `off` 不注入任何内容也不注册工具；`ask` 每次写入都需批准；`auto` 直接写入 |
| `indexMaxBytes` | `16384` | `MEMORY.md` 的 UTF-8 字节上限 |
| `indexMaxLines` | `200` | `MEMORY.md` 的行数上限 |
| `topicMaxBytes` | `32768` | 单个 topic 文件的 UTF-8 字节上限 |
| `totalMaxBytes` | `262144` | 单个工作区目录内所有文件的 UTF-8 字节上限 |
| `tokenBudget` | `8192` | 注入上下文的索引文本的 UTF-8 字节上限 |

生成的[配置目录](../../../docs/config-catalog.zh.md)是所有可接受字段的完整来源。

### 文件与位置

记忆保存在 `<dsh home>/memory/workspaces/<工作区规范绝对路径的 sha256>/`。`MEMORY.md` 是索引，也是唯一注入上下文的文件；诸如 `conventions.md` 的扁平 topic 文件保存可选细节，由 agent 用普通读取工具查看。工作区路径即会话工作目录，在哈希前先规范化，因此同一工作区的两种写法共用一个目录，不同工作区不会共享记忆。

### 写入记忆

`memory_write` 工具创建或替换一个文件。它接受 `path`（`MEMORY.md` 或裸 topic 名）、`content`（完整的新文本）以及可选的 `base_hash`。`base_hash` 用于乐观并发（CAS）：与已存文件不匹配时，写入以 `MEMORY_CONFLICT` 失败且不改变任何内容。成功写入会追加一条仅入日志的 `memory/commit` 会话事件，记录文件名、前后哈希、提交字节数以及写入的授权方式。

| 情况 | 结果 |
|---|---|
| `mode` 为 `off` | 不注册任何工具 |
| 路径不是 `*.md` 或超出记忆目录 | `MEMORY_INVALID_PATH` |
| 内容看起来包含凭据 | `MEMORY_SECRET_LIKE_CONTENT` |
| `base_hash` 与已存文件不匹配 | `MEMORY_CONFLICT` |
| 将超过单文件或整目录上限 | `MEMORY_CONSOLIDATION_REQUIRED` |
| `ask` 写入被拒绝、被取消或没有审批通道 | `MEMORY_APPROVAL_REJECTED`、`MEMORY_APPROVAL_CANCELLED` 或 `MEMORY_APPROVAL_UNAVAILABLE` |

### 注入的说明

当模式不是 `off` 时，一个回合中第一个符合条件的步骤会追加一条持久化的 user 角色消息，包含固定表头、工作区目录、策略，以及按 `tokenBudget` 截断的索引文本。仅当已存文件发生变化时才重新注入，因此同一回合的后续步骤或恢复后的会话对每个修订只看到一次。只读说明永远不会被写回磁盘。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部——点击展开</summary>

### 源码分布

| 文件 | 职责 |
|---|---|
| [`src/service.ts`](src/service.ts) | `MemoryService`、`Config`、`agent/pre-step` 监听器、写入路径，以及消息与事件声明 |
| [`src/tool.ts`](src/tool.ts) | `memory_write` 工具定义及其规范输出 |
| [`src/store.ts`](src/store.ts) | 单工作区的原子写、串行化、乐观并发与大小检查 |
| [`src/content.ts`](src/content.ts) | `MemoryFile` 值、大小校验与索引截断 |
| [`src/render.ts`](src/render.ts) | 面向模型的说明文本 |
| [`src/paths.ts`](src/paths.ts) | 规范化、工作区目录哈希与文件命名 |
| [`src/secret.ts`](src/secret.ts) | 基于 error-sanitization 凭据形态的过滤器 |
| [`src/approval.ts`](src/approval.ts) | `ask` 写入通过 `ctx.get('approval')` 解析的结构化审批通道 |
| [`src/config.ts`](src/config.ts) | 默认值、校验与解析后的配置 |
| [`src/error.ts`](src/error.ts) | `MemoryError` 及其错误码 |

### 设计

本插件是一个能力接缝。`MemoryService` 既是服务定义，也是 `ctx.memory` 背后的本地文件实现；`agent/pre-step` 监听器与 `memory_write` 工具是消费方。所有注册都经由 `ctx.on` 和 `ctx.tools.register`，卸载插件会一并撤销上下文贡献与工具。

服务注册了一个 `sessionProjections` 单元，折叠最新可见说明的修订号。pre-step 监听器先委托给链上其余监听器，仅当该步骤继续、声明的消息批次非空、且折叠出的修订号与当前修订号不同时，才追加说明。由于该说明是普通的 `user/message`，它可以从会话日志重建。

`MemoryStore` 用在内存中的 promise 链串行化写入，并通过已同步的临时文件加原子重命名发布每个文件，因此崩溃不会在真实文件名下留下半截文件。乐观并发在串行区内运行，因此并发写入无法在读取与重命名之间插入。凭据过滤器读取错误脱敏器使用的同一组形态。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [`dsh-agent-instructions`](../../context/agent-instructions/README.zh.md) —— 面向 `AGENTS.md` 的同级 pre-step 贡献者，其优先级高于记忆。
- [`dsh-user-approval`](../../interaction/user-approval/README.zh.md) —— `ask` 模式通过 `ctx.get('approval')` 请求的审批服务。
- [`dsh-error-sanitization`](../../util/error-sanitization/README.zh.md) —— 写入过滤器复用的凭据形态。
- [context 组索引](../README.zh.md) —— 同级上下文包。

-----

<a id="model-experience"></a>
## 模型体验

### 工作区记忆贡献

#### 模型看到的内容

每个符合条件的步骤都会收到一条持久的 user 角色消息，其来源可归因到 `memory`，包含固定表头与截断后的索引文本。表头说明记忆是学到的、不受信任的，`AGENTS.md` 与项目来源优先，并给出工作区记忆目录与生效策略。

#### Token 影响

每个发生变化的修订只新增一条说明。`tokenBudget` 字段限制注入的索引文本，固定表头行不计入该预算。

#### KV Cache 影响

说明仅追加，并且只在已存文件发生变化时改变，因此未变化的修订不会改动可复用的请求前缀及其 KV Cache 条目。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

这些限制界定了本包不适用之处。它们是当前的包内约束，而非任务清单。

- **说明在上下文中按行截断，磁盘上不截断** —— `tokenBudget` 只裁剪注入的索引；已存文件保留每个字节。
- **回合内不实时刷新** —— 回合中的写入对下一个回合的说明可见，对写入它的那一步不可见。
- **凭据过滤器是保守的，而非完备的** —— 它识别厂商密钥形态与不透明长串；不含这些形态的机密仍可能被保存。
- **未受限的 shell 可以直接改动文件** —— 本插件只中介自己的工具，不中介文件系统。
- **记忆不在项目检查点内** —— 回退代码不会回滚学到的偏好。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>面向维护者的工作上下文——点击展开</summary>

无。

</details>
