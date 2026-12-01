---
description: "只放行已批准的客户编写 MCP 服务器和技能提供方的允许列表，供其用户或客户自行编写服务器与技能配置的部署运维方阅读。"
kind: "package-reference"
---

# @deepseek-ai/dsh-resource-governance

[English](README.md) | 中文

## 概述

`dsh-resource-governance` 在两个准入事件上挂载监听器：`mcp-manager/admit` 检查每个 MCP 服务器条目，`skills/admit` 检查提供方列出的每个技能。没有配置允许列表时，所有 stdio 可执行文件、HTTP 主机和技能提供方都会被拒绝。被拒绝的 MCP 条目会在写入处校验失败、探测失败，或在挂载时保持 `failed`；被拒绝的技能不会进入目录。设计来源：agnes-harness（Apache-2.0）；此包基于 DSH 自己的准入事件重新实现。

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

请在 `dsh-mcp-manager` 之前加载此插件。管理器加载时会校验组合期条目，晚到的监听器无法停止已在运行的服务器。

```yaml
- name: '@deepseek-ai/dsh-resource-governance'
  config:
    mcp:
      stdio:
        allowedExecutables: [npx, /opt/tools/runner]
      http:
        allowedHosts: [mcp.example.com, '*.corp.example']
    skills:
      allowedProviders: [filesystem]
```

所有字段见[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-resource-governance)。每个列表默认为空，即拒绝该类的全部资源。

### 拒绝哪些资源

| 资源 | 在以下情况被拒绝 |
|---|---|
| stdio MCP 服务器 | `command` 不与 `allowedExecutables` 中的某一项完全相同，或 `env` 设置了 `PATH`、`HOME`、`SHELL`、`NODE_OPTIONS`、`LD_PRELOAD`、`LD_LIBRARY_PATH`、`DYLD_INSERT_LIBRARIES` 或 `DYLD_LIBRARY_PATH`（不区分大小写） |
| HTTP MCP 服务器 | URL 无法解析、不是 `https:`、带有用户名或密码，或主机名不被任何 `allowedHosts` 条目匹配 |
| 技能 | 列出它的提供方不在 `allowedProviders` 中 |

精确的主机条目只匹配该主机。`*.corp.example` 匹配任意层级的子域，但不匹配 `corp.example` 本身。拒绝原因会写出可执行文件、主机或环境变量名，但不会写出环境变量的值。

### 失败行为

| 情形 | 结果 |
|---|---|
| 允许列表包含 shell（`sh`、`bash`、`zsh`、`dash`、`ksh`、`csh`、`tcsh`、`fish`、`cmd`、`powershell`、`pwsh`）、空可执行文件，或不是小写名称或 `*.后缀` 的主机 | 插件加载失败，`RESOURCE_GOVERNANCE_INVALID_RULE` |
| 组合或设置写入中有被拒绝的条目 | 写入或加载被拒绝，信息为 `servers.<name>: refused by policy: <reason>` |
| 挂载时条目被拒绝 | 服务器显示 `failed`，原因为 `load`，信息为 `refused by policy: <reason>` |
| `probe()` 时条目被拒绝 | 探测抛出该原因 |
| 技能候选项被拒绝 | 记录警告并从目录中省略 |

插件通过 `ctx.skills.register()` 注册的技能属于插件代码，不做检查。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | 插件入口：`Config`、允许列表校验与两个准入监听器 |
| [`src/rules.ts`](src/rules.ts) | 纯规则：可执行文件与主机匹配、保留环境变量名、URL 检查 |

### 设计

监听器是同步的，只读取所需的条目字段。它们返回原因字符串，由首个非空即停的 `bail` 分发交给管理器或技能注册表。此包不注册服务，因此除这两个事件外没有可供调用的接口。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [`dsh-mcp-manager`](../../mcp/mcp-manager/README.zh.md)——`mcp-manager/admit` 事件及拒绝的呈现方式。
- [`dsh-skill`](../../skill/skill/README.zh.md)——`skills/admit` 事件与目录。
- [enterprise 组地图](../README.zh.md)——同组的其他企业包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延后工作

这些限制说明此包不适用的场景。它们是当前的包约束，不是任务待办清单。

- **检查的是命令文本**——如果运维方把解释器之类能执行任意代码的程序加入允许列表，该程序仍可运行任意代码。请只允许已知服务器的启动器，不要允许解释器。
- **不解析主机名**——主机条目只匹配 URL 中的名称；解析到内网地址的名称不会被发现。
- **不扫描技能内容**——只检查列出技能的提供方，不检查技能的文字内容。
- **加载之后新增的本地 MCP 服务器**——监听器无法停止在此插件加载之前已挂载的服务器；请保持上述加载顺序。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
