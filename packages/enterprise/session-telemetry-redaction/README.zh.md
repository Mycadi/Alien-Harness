---
description: "导出会话遥测记录的脱敏规则，供把会话数据发送到外部后端的部署和 record waterfall 的维护者阅读。"
kind: "package-reference"
---

# @deepseek-ai/dsh-session-telemetry-redaction

[English](README.md) | 中文

## 概述

`dsh-session-telemetry-redaction` 在自身不带任何规则的 `session-telemetry/record` waterfall（瀑布式事件）上挂载一个监听器。`metadata` 模式下，每条导出记录保留身份属性，正文替换为固定标记。`content` 模式下正文保留，但密钥、个人数据、已配置的本地路径和自定义模式会被掩码，每个字符串都按配置的长度截断。只有导出的副本会改变，规范 Session 日志不会被重写。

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

把此包与会话遥测后端一起加载：

```yaml
- name: '@deepseek-ai/dsh-session-telemetry-redaction'
  config:
    mode: content
    paths:
      home: /home/deploy
      workspaceRoot: /srv/work
    custom:
      - pattern: 'ticket-[0-9]+'
        replace: '[ticket]'
    maxStringLength: 2048
```

[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-session-telemetry-redaction)列出所有字段。

| 字段 | 默认值 | 含义 |
|---|---|---|
| `mode` | `metadata` | `metadata` 扣留每条正文；`content` 在脱敏和截断后保留正文 |
| `secrets` | `true` | 掩码密钥引用赋值和常见厂商密钥形态 |
| `pii` | `true` | 掩码邮箱、中国大陆手机号和身份证号 |
| `paths` | `{}` | 要分别掩码为 `~` 和 `<workspace>` 的 `home`、`workspaceRoot` 位置和 `username` |
| `custom` | `[]` | 额外模式，最后应用 |
| `maxStringLength` | `4096` | `content` 模式保留的最长字符串，至少为 16 |

### 记录的样子

| 记录部分 | `metadata` | `content` |
|---|---|---|
| `body` | `[WITHHELD:metadata-mode]` | 每个字符串先脱敏，再截断并附 `…[truncated N chars]` 标记 |
| `attributes` | 字符串值脱敏 | 字符串值脱敏 |
| `sourceEvent`、`channel`、`time`、`severity` | 不变 | 不变 |

脱敏先于截断，因此跨越长度上限的密钥会先被掩码再被截断。监听器使用 `prepend`，无论插件加载顺序如何，它都会转换其他记录监听器返回的结果。不是有效正则表达式的自定义模式会使插件无法加载并报 `SESSION_TELEMETRY_REDACTION_INVALID_RULE`，所以不会有未脱敏的记录被导出。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部细节——点击展开</summary>

### 源码地图

| 文件 | 作用 |
|---|---|
| [`src/index.ts`](src/index.ts) | 插件入口：`Config`、模式校验和 `session-telemetry/record` 监听器 |

### 设计

监听器先调用 `next()`，再把返回的记录转换为新对象，因此记录从不被修改。文本掩码使用 [`dsh-error-sanitization`](../../util/error-sanitization/README.zh.md) 的 `redactText`；对象键是标识符，保持不变。

</details>

-----

<a id="further-exploration"></a>
## 延伸阅读

- [`dsh-session-telemetry`](../../session/session-telemetry/README.zh.md)——捕获端和 `session-telemetry/record` waterfall。
- [`dsh-error-sanitization`](../../util/error-sanitization/README.zh.md)——脱敏分组及其顺序。
- [enterprise 组地图](../README.zh.md)——同组的其他企业包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延后工作

这些限制说明此包不适用的场景。它们是当前的包约束，不是任务待办清单。

- **基于模式**——掩码只能发现脱敏分组和自定义模式描述的形态；没有可识别形态的密钥在 `content` 模式下会原样通过。不允许任何正文外发时请使用 `metadata` 模式。
- **仅字符串**——数字、布尔值和对象键不会被脱敏。
- **仅导出副本**——直接读取规范 Session 日志的后端不在覆盖范围内。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作上下文——点击展开</summary>

无。

</details>
