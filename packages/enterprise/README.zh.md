---
description: "企业治理家族的包映射：组织感知的访问决策及其接入 Remote access 的桥接包，供部署选择或组合企业级包时阅读。"
kind: "package-group"
---

# enterprise/：企业治理家族

[English](README.md) | 中文

## 概述

`enterprise/` 组提供单用户 harness 不需要的治理能力。首个能力是 `principals`：用户在组织中是谁，以及对一个目标执行一个动作时适用什么数据级决策。此组是可选的，`dsh` 基础组合包不启用其中任何包；部署按需挂载。设计参考 agnes-harness（Apache-2.0），每个包都按本仓库的约定重新实现。

## 目录

- [包](#packages)
- [相关文档](#related-documentation)
- [开发备注](#dev-note)

-----

<a id="packages"></a>
## 包

`principals`、`principals-local` 和 `principals-remote-access` 组成一个 capability seam（能力接缝）：Service Definition（服务定义）、Provider（提供者）和 Consumer 桥接。`deployment-policy` 是独立的小型 Service Definition。`resource-governance` 和 `session-telemetry-redaction` 是挂载到现有事件上的规则集。`governance-store` 是保存运维信任决定的库，由宿主基于自己的存储域打开它。

| 包 | 提供什么 |
|---|---|
| [`deployment-policy/`](deployment-policy/README.zh.md) | 每个部署来源的运维方授权上限；拒绝位于客户部署目录内的策略文件 |
| [`governance-store/`](governance-store/README.zh.md) | 按 profile 持久化的 Skill 与 MCP 信任决定，绑定到已审核的修订版本 |
| [`package-signing/`](package-signing/README.zh.md) | 按 Ed25519 签名目录核对每个已安装的组合包，并记录决定 |
| [`principals/`](principals/README.zh.md) | `ctx.principals` Service Definition：组织层级、匹配辅助函数与数据级决策 |
| [`principals-local/`](principals-local/README.zh.md) | 基于文件的 Provider，根据包含单元、用户、角色和有序规则的 JSON 策略做决定 |
| [`principals-remote-access/`](principals-remote-access/README.zh.md) | 用 principals 决策管控用户主体对已配置 Remote 端点的访问 |
| [`resource-governance/`](resource-governance/README.zh.md) | 只放行已批准的 MCP 服务器和技能提供方的允许列表 |
| [`session-integrity/`](session-integrity/README.zh.md) | 对已存储的会话事件日志生成哈希链封印，在每次 flush 时写入并可按需校验 |
| [`session-telemetry-redaction/`](session-telemetry-redaction/README.zh.md) | 对导出的会话遥测记录脱敏并限制长度，或扣留其正文 |

-----

<a id="related-documentation"></a>
## 相关文档

- [架构](../../docs/architecture.zh.md)——capability seam 及其角色。
- [部署策略子系统](../../docs/subsystems/deployment-policy.zh.md)——授权上限及生成的 `ctx.deploymentPolicy` API。
- [Principals 子系统](../../docs/subsystems/principals.zh.md)——seam 的决策词表与生成的 `ctx.principals` API。
- [`dsh-api-remote-access`](../api/remote-access/README.zh.md)——桥接包所扩展的方法级访问控制。

<a id="dev-note"></a>
## 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
