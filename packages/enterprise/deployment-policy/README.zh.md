---
description: "客户编写部署的运维方授权上限，供设定部署能给自己多少授权的运维方和检查所请求授权的 Consumer（消费者）阅读。"
kind: "package-reference"
---

# @deepseek-ai/dsh-deployment-policy

[English](README.md) | 中文

## 概述

`dsh-deployment-policy` 注册 `ctx.deploymentPolicy`，保存运维方允许每个部署来源获得的授权。部署目录由客户编写并请求授权；`check(sourceId, requested)` 把请求拆分为上限覆盖的授权和未覆盖的授权。上限来自一个必须解析到部署目录之外的 JSON 策略文件，因为部署能编辑的上限就是自我授权。文件中未列出的来源上限为空，所有请求都会被拒绝。设计来源：agnes-harness（Apache-2.0）；此包是重新实现。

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

```yaml
- name: '@deepseek-ai/dsh-deployment-policy'
  config:
    policyFile: /etc/dsh/deployment-policy.json
    deploymentDir: /srv/customer/deploy
```

`policyFile` 和 `deploymentDir` 必填。大小和深度限制见[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-deployment-policy)。

策略文件按来源 id 列出上限：

```json
{
  "version": 1,
  "sources": {
    "crm-sync": ["notes/read", "files/*"],
    "report-export": []
  }
}
```

来源 id 由小写字母、数字和 `-` 组成，以字母开头，最长 64 个字符。授权由 `/` 分隔的段组成，每段含字母、数字、`.`、`_` 和 `-`，最长 256 个字符，可以 `/*` 结尾。一个文件最多 256 个来源，每个来源最多 64 个授权。未知键会使加载失败。

### 检查请求

| 调用 | 答复 |
|---|---|
| `ceilingFor(sourceId)` | 已列出的授权；未列出的来源为空 |
| `check(sourceId, requested)` | `{ granted, refused }`，保持请求顺序且无重复 |
| `reload()` | 重新读取文件并发出 `deployment-policy/changed` |

精确条目只覆盖自身。`files/*` 覆盖 `files/a`、`files/a/b` 和更窄的 `files/a/*`，但不覆盖 `files`，也不覆盖更宽的模式。格式错误的请求授权会被拒绝而不是抛出，因为请求由客户编写。

### 失败行为

| 情形 | 结果 |
|---|---|
| 无法解析或读取策略文件或部署目录 | 插件加载失败，`DEPLOYMENT_POLICY_UNREADABLE` |
| 策略文件解析到部署目录内 | 插件加载失败，`DEPLOYMENT_POLICY_SELF_AUTHORIZATION` |
| 文件过大、不是 JSON、嵌套过深或违反 schema | 插件加载失败，`DEPLOYMENT_POLICY_INVALID` |
| `reload()` 遇到以上任一情形 | 上限变为空，发出 `deployment-policy/changed`，并抛出错误 |

路径在解析链接之后比较，因此链接或 `..` 段无法把文件放进该目录。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | `DeploymentPolicy` 服务：`Config`、路径包含检查、有界加载、`check()`、`reload()` |
| [`src/grants.ts`](src/grants.ts) | 授权语法和覆盖规则 |

### 设计

加载时先解析两个真实路径，拒绝从部署目录出发的相对路径不离开该目录的策略文件，然后通过 `dsh-json-boundary` 和严格 schema 读取。上限在两次重新加载之间不可变。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [部署策略子系统](../../../docs/subsystems/deployment-policy.zh.md)——生成的 `ctx.deploymentPolicy` API。
- [`dsh-json-boundary`](../../util/json-boundary/README.zh.md)——加载时使用的有界 JSON 检查。
- [enterprise 组地图](../README.zh.md)——同组的其他企业包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延后工作

这些限制说明此包不适用的场景。它们是当前的包约束，不是任务待办清单。

- **授权是不透明字符串**——此包只比较文本，不知道授权允许什么。由 Consumer 把授权映射到能力。
- **没有版本范围**——授权没有版本部分；部署需要时请把版本编码进路径段。
- **放置由运维方控制**——此包会比较路径，但无法阻止运维方把 `deploymentDir` 指向与真实部署无关的位置。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
