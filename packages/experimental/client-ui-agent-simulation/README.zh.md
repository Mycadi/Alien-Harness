---
description: "从输入框和插件自己的设置里选择会话模型请求所使用的编码 Agent 身份。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-agent-simulation

[English](README.md) | 中文

## 概述

这个客户端插件为 [`agentSimulation` Remote](../agent-simulation/README.zh.md) 提供两个界面：输入框工具行里、紧跟权限选择器之后的身份选择器，以及插件自身 Bundle 页面上的默认身份设置。宿主没有组合 Agent 模拟插件时，两者都不出现。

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

[Agent 模拟 Bundle](../agent-simulation-bundle/README.zh.md) 会启用这两个界面。输入框选择器显示当前会话的身份，并列出宿主目录中所有可选 Agent；选择某一项会在该会话上提交 `/agent-simulation <agent>`，这与斜杠命令弹窗是同一条写路径。

Bundle 自己的详情页提供后续新建会话的默认身份。该字段只在宿主提供本插件自身入口时出现，因此没有组合该插件的组合不会留下任何设置痕迹。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>维护者细节 — 点击展开</summary>

每个客户端插件一个 `AgentSimulationCatalogDirectory`，按连接代次读取一次进程级目录，并把得到的 store 在两个界面之间共享；目录不发布变更事件，所以连接代次变化和本插件入口的设置更新是它的失效条件。每次读取都按实际代次和目录自身的 epoch 隔离，因此来自已被替换宿主的迟到结果无法覆盖当前值。

选择器以 `agent-simulation` 注册到 `conversation.input.left`，从 `agentSimulation` Session 投影读取当前值，投影的 `recorded` 为 false 时改用目录里的默认值；投影或目录任一缺席时它不渲染。设置项以 Bundle 的 key 注册到 `plugins.bundle.config`，通过 `ctx.configForms` 写入 `defaultAgent`，并包在 `configForms.whileServed` 里，使该区块只在宿主提供该入口时存在。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

[Agent 模拟服务](../agent-simulation/README.zh.md) · [Session 投影](../../../docs/subsystems/session-projection.zh.md) · [客户端槽位](../../../docs/subsystems/slots.zh.md)

-----

<a id="model-experience"></a>
## 模型体验

无，因为浏览器选择器只提交一条命令；落日志的身份事件与请求头都由宿主插件负责。

#### KV 缓存影响

没有影响；模型请求、消息和 Session 事件都不变。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 目录在连接代次变化和本插件入口的设置更新时重新读取，所以不发布设置更新的 `cordis.yml` 编辑要到下次连接才出现。

-----

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者细节 — 点击展开</summary>

`tests/` 用假的目录和投影渲染选择器与设置区块，并覆盖目录的代次隔离与释放。

</details>
