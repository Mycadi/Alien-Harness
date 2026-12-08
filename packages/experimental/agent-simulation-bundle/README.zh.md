---
description: "启用实验性的按会话 Agent 身份模拟。"
kind: "package-bundle"
---

# @deepseek-ai/dsh-agent-simulation-bundle

[English](README.md) | 中文

## 概述

这个可选 Bundle 让用户为单个会话选择模型请求所使用的编码 Agent 身份。它组合了 [Agent 模拟服务](../agent-simulation/README.zh.md) 和[浏览器界面](../client-ui-agent-simulation/README.zh.md)。这个 Bundle 是实验性的，在 **插件** 中开启之前不会生效。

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

在 **插件** 中开启这个 Bundle。开启后，输入框工具行会在权限选择器之后出现身份选择器，显示当前会话的身份。选择另一项会立即切换该会话；选择写入会话日志，重新打开会话时保持不变。

Bundle 自己的详情页提供后续新建会话的默认身份。已记录过选择的会话在默认值改变后保持原选择。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>维护者细节 — 点击展开</summary>

`cordis.patch.yml` 插入两行：`agent-simulation` 和 `ui-agent-simulation`。包入口在运行时不导出任何内容。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

[Agent 模拟服务](../agent-simulation/README.zh.md) · [浏览器界面](../client-ui-agent-simulation/README.zh.md) · [应用身份与归因](../../../docs/subsystems/llm-streaming.zh.md#appidentity--app-attribution)

-----

<a id="model-experience"></a>
## 模型体验

无，因为被组合的插件只改变供应商请求上的一个 HTTP 头；提示词、消息、schema 和工具结果都不变。

#### KV 缓存影响

没有影响；模型请求、消息和 Session 事件内容都不变。

## 已知限制与后续工作

<a id="known-limitations-and-deferred-work"></a>

- 模拟的 `User-Agent` 值是各产品的固定快照，不跟随版本。选择只作用于点名其会话的请求；不带会话的请求保持 harness 自身的身份。

-----

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者细节 — 点击展开</summary>

被组合的插件各自带测试：`../agent-simulation/tests/agent-simulation.spec.ts` 覆盖投影、播种、写入、命令与归因覆盖，`../client-ui-agent-simulation/tests/` 覆盖两个界面。

</details>
