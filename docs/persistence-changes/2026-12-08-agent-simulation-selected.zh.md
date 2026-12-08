---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-08-agent-simulation-selected

[English](2026-12-08-agent-simulation-selected.md) | 中文

## 概述

新增 agent-simulation/selected 会话事件，并记录删除全部出站数据通道时遗留的 session-log-deepseek/delivery-accepted 移除。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-12-08-agent-simulation-selected
baseline: false
changes:
  - root: "event:agent-simulation/selected"
    previous: null
    after: "9dfceb37ca1db2443016581dbfebbe8ba0eab432a91a832a5c3e949f9f6f3104"
    decision: same-version
  - root: "event:session-log-deepseek/delivery-accepted"
    previous: "2026-09-11-initial"
    after: null
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

agent-simulation/selected 是仅由实验性 agent-simulation 插件写入的新可选事件。未装载该插件的读取方不会产生它，并按可忽略处理未知类型，因此旧读取方保留记录，新读取方原样重放；它缺席不改变任何行为。session-log-deepseek/delivery-accepted 已随删除全部出站数据通道时的 session-log-deepseek 包一同移除：不再有任何写入方产生它，每个已发布格式迁移中点名它的处置条目都保留，当前格式把未知类型读作可忽略而不是失败。

<a id="verification"></a>
## 验证

pnpm exec vitest run packages/experimental/agent-simulation/tests/agent-simulation.spec.ts：16 个测试通过。

<a id="dev-note"></a>
## 开发备注

无。
