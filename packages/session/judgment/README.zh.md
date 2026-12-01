---
description: "侧模型 yes/no 判断服务，附带两个可选用例——意外收工提醒与后台标题漂移检查，帮助操作者让代理收束自己的未竟之事。"
kind: "package-reference"
---

# @deepseek-ai/dsh-judgment

[English](README.md) | 中文

## 概述

`dsh-judgment` 注册 `ctx.judgment`，用配置好的侧模型回答单个结构化 yes/no 问题，并在内存中缓存解析出的结论。两个可选用例建立在其上：`stop` 在最后一条回复承诺了后续动作却在执行前结束时，注入一次续跑；`title` 在自动会话标题偏离最近对话时刷新标题。两个用例默认关闭，判断失败绝不改变代理执行，只记日志并忽略。设计来源：agnes-harness（Apache-2.0）。

## 目录

- [使用本包](#use-this-package)
  - [配置](#setting-it-up)
  - [提问](#asking-a-question)
  - [stop 用例](#the-stop-use)
  - [title 用例](#the-title-use)
  - [发送内容](#what-is-sent)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

<a id="setting-it-up"></a>
### 配置

```yaml
- name: '@deepseek-ai/dsh-judgment'
  config:
    route:
      provider: openai
      model: gpt-4o-mini
    timeoutMs: 15000
    maxInputBytes: 16000
    maxOutputTokens: 32
    cache:
      maxEntries: 2000
      ttlMs: 2592000000
    uses:
      stop:
        enabled: false
      title:
        enabled: false
        refreshAfterPrompts: 0
```

本插件需要 `llm`。[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-judgment) 列出全部字段。

所有可调项都来自此配置：路由、截止时间、输入与输出上限、缓存容量与生存时间、各用例开关。仅 `route` 无默认值。启用 `uses.stop` 或 `uses.title` 却不配路由时，加载阶段以明确错误失败；两个用例都关闭时路由未被使用。

<a id="asking-a-question"></a>
### 提问

服务解析单个 yes/no 问题并返回解析出的结论。回答文本必须以 `yes` 或 `no` 开头；其它回答视为错误，服务从不猜测。

```ts
import { type Context } from '@deepseek-ai/cordis'
import { type Session } from '@deepseek-ai/dsh-session'

declare const ctx: Context & { judgment: import('@deepseek-ai/dsh-judgment').JudgmentService }
declare const session: Session

const answer = await ctx.judgment.ask({
  session,
  use: 'stop',
  question: 'Did the reply promise a next action?',
  context: 'The material to judge',
})
// answer: { verdict: 'yes' | 'no', cached: boolean }
```

| 调用 | 结果 |
|---|---|
| `ask({ session, use, question, context, signal? })` | 返回 `{ verdict, cached }`；输入过大、缺少路由、超时、提供方失败或回答无法解析时以拒绝结束 |

每次模型调用前，服务向会话追加仅记日志的 `judgment/request` 事件，携带用例、路由、系统提示、消息与输出上限。该事件不进入模型可见面或派生的历史，并让读者重建每次侧模型请求。

问题相同、上下文也相同（即上下文、问题、用例三者相同）时，答案取自内存中的最近最少使用缓存，并报告 `cached: true`。缓存只保存解析后的结论，插件卸载或进程重启后丢失。

<a id="the-stop-use"></a>
### stop 用例

`uses.stop.enabled` 注册一个 `agent/turn-stopping` 监听器。回合即将关闭时，监听器读取最新的操作者请求，以及最后一条含文本且不含工具调用的助手回复，然后询问该回复是否承诺了后续动作却在执行前结束。结论为 `yes` 时，以一条用户消息把续跑提示注入同一回合；循环随后运行下一步。

监听器每个回合至多注入一次续跑，按会话保留标记，并在会话销毁时清除该标记。缺少请求或回复、无法解析、超时或任何提供方失败都让回合保持不变并记一条警告。

<a id="the-title-use"></a>
### title 用例

`uses.title.enabled` 配合正的 `uses.title.refreshAfterPrompts` 注册一个 `session/event` 监听器。它统计操作者提示，在达到配置的数量且回合关闭后，于后台询问当前已接受标题是否仍贴合最近对话。结论为 `no` 时调用 `ctx.sessionTitle.refresh(session)`。

统计在内存中，按会话与进程重置。每个会话同一时间只运行一次检查；缺少标题、无法解析、超时或任何提供方失败都保留已接受标题并记一条警告。本用例需要 `sessionTitle` 服务；该服务缺失时监听器不注册。

<a id="what-is-sent"></a>
### 发送内容

每次请求向配置的侧模型发送一个系统提示和一个用户消息。stop 用例发送最新的操作者请求与最后一条助手回复文本；title 用例发送当前标题与最近对话文本。上下文受 `maxInputBytes` 限制，回答受 `maxOutputTokens` 限制。被选中的提供方会收到剩余文本，因此其中仍可能含机密信息；本地服务的模型可让该请求留在本地。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部 — 点击展开</summary>

### 源码导览

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | `JudgmentService`、`Config` schema、缓存与用例注册 |
| [`src/types.ts`](src/types.ts) | 共享类型与声明合并（`judgment/request`、`judgment` 请求用途、`dsh-judgment` 消息来源） |
| [`src/config.ts`](src/config.ts) | 加载 schema、`titleUseActive`、加载期路由检查 |
| [`src/cache.ts`](src/cache.ts) | 带逐条生存时间的最近最少使用结论缓存 |
| [`src/parse.ts`](src/parse.ts) | 结论解析 |
| [`src/execute.ts`](src/execute.ts) | 单次侧模型调用、其截止时间与 `judgment/request` 记录 |
| [`src/uses/stop.ts`](src/uses/stop.ts) | 意外收工监听器与其按回合标记 |
| [`src/uses/title.ts`](src/uses/title.ts) | 标题漂移监听器与其按会话节奏 |

### 设计

服务负责路由准备、输入字节上限、输出 token 上限、端到端截止时间、取消、`judgment/request` 记录、流装配与解析。用例负责各自的问题、上下文、节奏与 fail-open 处理。

所有注册都经 `ctx.on` 或 `ctx.effect`，因此卸载插件会移除监听器并中止在途工作。每个用例捕获自身失败并记警告；判断绝不改变回合结果或已接受标题。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [`dsh-session-title`](../session-title/README.zh.md) —— `title` 用例所刷新的标题服务。
- [`dsh-agent`](../../core/agent/README.zh.md) —— `agent/turn-stopping` 事件与 `Agent.steer`。
- [`dsh-llm`](../../llm/llm/README.zh.md) —— 服务所用的模型调用接缝。

<a id="model-experience"></a>
## 模型体验

### 判断贡献

#### 模型看到的内容

辅助模型不会出现在 Session 对话中。主模型只会看到一件事：启用 `uses.stop.enabled` 后，停止检查为肯定时会引导一条持久的用户角色消息（来源为 `dsh-judgment`），要求它继续执行已承诺的下一步。title 用例不会向任何模型请求添加内容。

#### Token 影响

被引导的消息简短且固定，每个回合至多添加一次。每次判断请求计入所配置的辅助模型路由，而不是主对话，其提示词受 `maxInputBytes` 限制。

#### KV Cache 影响

被引导的消息追加在现有历史之后，因此可复用的请求前缀及其 KV Cache 条目保持不变。title 用例不会触及主请求。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与后续工作

这些限制界定本包不适用的场景。它们是当前包约束，不是任务清单。

- **不是完成度校验器** —— 检查只读文本，可能漏掉未竟工作或误读承诺。它绝不授予执行动作的权限。
- **结论是二值的** —— 解析出的回答是一个 yes 或 no 决策，不是校准过的概率。
- **状态在内存中** —— 结论缓存、按回合的 stop 标记与标题节奏在插件卸载或进程重启后重置。
- **每次检查一次侧模型请求** —— 服务不重试、不拆分、不切换到其它模型。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作上下文 — 点击展开</summary>

无。

</details>
