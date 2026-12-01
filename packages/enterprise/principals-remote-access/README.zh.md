---
description: "从 principals seam（能力接缝）接入 Remote access 的桥接包，供部署与维护者管控用户主体对选定 Remote 端点和事件的访问。"
kind: "package-reference"
---

# @deepseek-ai/dsh-principals-remote-access

[English](README.md) | 中文

## 概述

`dsh-principals-remote-access` 为 `user` 主体注册 Remote access 策略。对 `governedActions` 列表中的每个动作，它调用 `ctx.principals.authorize(principal, 'execute', { kind: 'endpoint', id: action })`，只有决策为 `allow` 时才放行调用。其他端点对用户保持拒绝，owner 的访问不受影响。此包只把决策转换为方法级答复；行过滤、字段掩码和限制仍由自行读取决策的 Consumer（消费者）处理。

## 目录

- [使用此包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [延伸阅读](#further-exploration)
- [已知限制与延后工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用此包

### 配置

加载 principals Provider（提供者）和 Remote access，然后列出用户可访问的端点和事件：

```yaml
- name: '@deepseek-ai/dsh-principals-local'
  config:
    policyFile: ./principals.json
- name: '@deepseek-ai/dsh-principals-remote-access'
  config:
    governedActions:
      - session/list
      - event:session/updated
```

`governedActions` 必填且不能为空。每一项是 `<namespace>/<method>` 或 `event:<name>`，长度不超过 256 个字符。格式错误的条目会在加载时失败。字段见[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-principals-remote-access)。

### 策略规则的含义

策略文件把这些动作写成对 `endpoint` 类型目标的 `execute`，目标 id 就是动作字符串：

```json
{ "effect": "allow", "actions": ["execute"], "targets": [{ "kind": "endpoint", "id": "session/*" }] }
```

| 决策 | Remote access 的答复 |
|---|---|
| `allow` | 放行调用 |
| `deny` | 以决策的 `reason` 拒绝（没有规则覆盖时为 `no-grant`） |
| `require_approval` | 以 `approval-required` 拒绝 |
| 主体不是已列出的用户 | 以 `unknown-principal` 拒绝 |
| 动作不在 `governedActions` 中 | 以 `no-allow` 拒绝 |

被拒绝的调用以 `remote-access/denied` 和上述原因呈现。包会在 `principals/changed` 时使访问快照失效，已连接的 Peer 无需重连即可看到策略重新加载的结果。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | 插件入口：`Config`、用户策略与 `principals/changed` 监听器 |

### 设计

桥接包为 `user` 类型注册一个 `RemoteAccessPolicy`。对 Provider 不认识的主体，它的 `bindings()` 返回空；否则返回一个 `global` 资源绑定，其角色列出受管动作，其条件调用 `authorize`。Remote access 只对列出的动作调用条件，所以未列出的端点永远不会到达 principals。对未列出的用户，`explain()` 给出 `unknown-principal`。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [`dsh-principals`](../principals/README.zh.md)——决策字段与事件。
- [`dsh-principals-local`](../principals-local/README.zh.md)——基于文件的 Provider。
- [`dsh-api-remote-access`](../../api/remote-access/README.zh.md)——角色、绑定、条件与快照。
- [enterprise 组地图](../README.zh.md)——同组的其他企业级包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延后工作

这些限制说明此桥接包不适用的场景，是当前包的约束，而不是任务待办。

- **仅限 global 资源**——绑定针对 `global` 资源，因此涉及其他资源类型的受管调用没有匹配的绑定，会以 `no-allow` 拒绝。
- **仅限方法级**——桥接包只读取 `effect` 和 `reason`，不应用行过滤、字段掩码或限制。
- **没有审批流程**——在这里 `require_approval` 就是拒绝。
- **静态列表**——受管端点由配置固定，不从策略文件推导。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
