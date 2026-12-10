---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-10-agent-simulation-doubao-work

[English](2026-12-10-agent-simulation-doubao-work.md) | 中文

## 概述

在 agent-simulation/selected 的 agent 联合类型中新增 doubao-work。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-12-10-agent-simulation-doubao-work
baseline: false
changes:
  - root: "event:agent-simulation/selected"
    previous: "2026-12-08-agent-simulation-selected"
    after: "0caec63ba317f67a094b954fbc6a095e54e88ab3bb281c4e6f501ae229acfc6e"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

已有记录的含义完全不变：此前记录的所有 agent 字符串仍被接受并折叠为同一身份。未装载 agent-simulation 插件的读取方不会产生该事件，并原样保留未知的可忽略记录。装有该插件但早于此备选项的读取方在验证投影时拒绝这个未知值，而不是把它误读成其他身份；记录本身原样保留在日志中，认识 doubao-work 的读取方会原样读回。

<a id="verification"></a>
## 验证

pnpm exec vitest run packages/experimental/agent-simulation/tests/agent-simulation.spec.ts：20 个测试通过。

<a id="dev-note"></a>
## 开发备注

无。
