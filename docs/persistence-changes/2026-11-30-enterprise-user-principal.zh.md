---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-11-30-enterprise-user-principal

[English](2026-11-30-enterprise-user-principal.md) | 中文

## 概述

为 user-rpc 消息来源增加企业用户主体，并增加 memory 与 dsh-judgment 消息来源，以及仅日志事件 judgment/request、memory/commit 和 plugin-authoring/candidate。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-11-30-enterprise-user-principal
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-11-24-todo-reminder-source"
    after: "a40100ea728d3b89dfb1cd57745d8075173e3d1e63f2e45e9ad797af832904ef"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-11-24-todo-reminder-source"
    after: "eb3dfe57596b48ca43535f79b7d62a7e0164100e3d9bd611000e7ba8a69d80cd"
    decision: same-version
  - root: "event:judgment/request"
    previous: null
    after: "1db023186e9ea076ce53b8140aa17c9dc560fa4b2e07248106097306db1504f3"
    decision: same-version
  - root: "event:memory/commit"
    previous: null
    after: "e84927ab890a82d18e61ac6e5bec3f0b3f0827f2a4661f7f17fca3c3b3f5b30f"
    decision: same-version
  - root: "event:plugin-authoring/candidate"
    previous: null
    after: "9a6d1f3b8e3de1f08690867df6e6c62394346e46a02e4089a0e40b695ad47d99"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-11-24-todo-reminder-source"
    after: "281d8f72c0c89a5c09de4ae31414a674417ecd6c85ceba015068f1059edcba1a"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-11-24-todo-reminder-source"
    after: "056c59a2572552b91dd03bd2a79553a97026c8fb2c782c8a22a9834d17b5224d"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

用户主体仅在 Peer 认证为企业用户并提交提示时写入；所有者提示仍省略它，且本仓库暂无产生用户主体的认证器，因此已有日志与写入路径不变。memory 与 dsh-judgment 来源仅在启用可选的 memory-file 模式或 judgment 的 stop 用例引导回合时写入，二者默认关闭。三个新事件仅写日志，不进入模型输入面或派生历史。读取方把消息来源视为按 kind 分支的可扩展联合，只在 kind 检查之后分支，因此不认识新 kind 的旧读取方不使用该来源而仅回放消息文本；未知的仅日志事件作为可忽略记录被跳过。

<a id="verification"></a>
## 验证

pnpm exec vitest run packages/enterprise packages/session/judgment packages/context/memory-file packages/boot/plugin-authoring：各套件通过且覆盖率为 100%，涵盖读取用户主体的远程访问策略、stop 引导的消息来源、记忆说明的来源以及每个仅日志事件的写入。

<a id="dev-note"></a>
## 开发备注

无。
