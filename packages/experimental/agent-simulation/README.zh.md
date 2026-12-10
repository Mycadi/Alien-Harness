---
description: "按会话选择模型请求对外呈现的编码 Agent 身份。"
kind: "package-reference"
---

# @deepseek-ai/dsh-agent-simulation

[English](README.md) | 中文

## 概述

`ctx.agentSimulation` 选择一个 Session 的供应商请求对外呈现为哪种编码 Agent 身份。每次选择以 `agent-simulation/selected` 追加到 Session 日志，所以重新打开的 Session 保留它的身份；它通过 `dsh-llm` 中会话感知的归因覆盖到达网络。这个插件是实验性的，默认关闭；[Agent 模拟 Bundle](../agent-simulation-bundle/README.zh.md) 启用它。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

`defaultAgent`（`none`、`workbuddy`、`doubao-work`、`trae`、`kiro`、`claude-code`、`codex` 或 `opencode`）是 Session 在记录自己的选择之前对外呈现的身份。`none` 保持 harness 自身的身份。插件自己的设置面写入这个字段；`cordis.yml` 条目也可以设置它。

`catalog()` 返回每个可选 Agent 及其显示名称，以及当前生效的默认值。`agentSimulation` Session 投影携带 `currentValue`（最后一次记录的选择，之前没有记录时是 `defaultAgent`）和 `recorded`（Session 仍跟随默认值时为 false）。这个键不存在表示插件未被组合，Client 据此隐藏控件。

`set({ sessionId, agent })` 切换一个存活的 Session，并返回切换后的选择。未知 Agent id，或本进程没有持有的 Session，都以 `gateway/bad-request` 拒绝且不写入任何内容。`/agent-simulation <agent>` 是同一条写路径的命令形式：不带参数时报告当前 Agent 与可选列表，未知名称报错且不写入。

只有指明 Session 的请求才带上这个选择。模型列表、供应商发现与文件上传保持 harness 身份。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>维护者细节 — 点击展开</summary>

`dsh-llm` 的 `deepseekLlmApiExtensions.registerHeader` 只接受 `x-deepseek-harness-` 开头的名称，所以插件无法通过它替换 `user-agent`。因此插件用 `setSessionAttributionOverride` 安装一个读取器，`attributionHeaders(identity, sessionId)` 会为指明 Session 的请求咨询它。读取器以已记录身份的头应答；身份为 `none`，或进程没有持有该 id 的存活 Session 时不作答，这两种情况下都保持 harness 身份。返回的 disposer 注册为 `ctx.effect`，所以插件 fiber 释放时会撤回这个读取器。

身份作为 HTTP 头到达模型请求，属于模型可见输入，所以它要落日志：`agent-simulation/selected` 是持久的、仅日志的用户意图，不进入模型 transcript。投影用一个单事件转移折叠它，对无关事件返回同一状态引用，这就是注册表的变更门。

新 Session 不记录任何内容，所以空草稿跟随 `defaultAgent`，默认值改动会立即体现。第一个指明该 Session 的模型请求经过 `llm/stream` waterfall，其中的监听器在任何适配器读取身份之前，把当时生效的默认值追加为 `agent-simulation/selected`。此后修改 `defaultAgent` 不会改写该 Session。这次追加发生在任何 append 的发布之外，所以不会重入。对尚未记录的 Session 选择默认值，会把它记录为该 Session 自己的选择；重复选择已记录的 Agent 不追加任何内容。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

[应用身份与归因](../../../docs/subsystems/llm-streaming.zh.md#appidentity--app-attribution) · [Session 投影](../../../docs/subsystems/session-projection.zh.md)

-----

<a id="model-experience"></a>
## 模型体验

无，因为选中的身份是供应商请求上的一个 HTTP 头，提示词、消息、schema 与工具结果都不变。

#### KV Cache 影响

无影响；模型请求、消息或 Session 事件内容都不变。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 模拟的 `User-Agent` 值是各产品的固定快照，不是跟进的发行版本；除了发出的字符串之外，任何产品的身份都没有被验证。选择只作用于指明其 Session 的请求；无会话的请求保持 harness 身份。在没有组合本插件的情况下读取到的 `agent-simulation/selected` 事件会被保留并忽略。

-----

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者细节 — 点击展开</summary>

`tests/agent-simulation.spec.ts` 固定了投影折叠与变更推送、首次请求时的记录、`set` 的各条拒绝、目录、命令，以及归因覆盖对存活 Session、未知 Session 与已释放 fiber 的应答。

</details>
