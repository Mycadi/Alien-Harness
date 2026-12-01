---
description: "对不可信 JSON 形态数据做有界、不触发 getter 的检查，返回脱离原对象的副本或拒绝原因。"
kind: "package-library"
---

# @deepseek-ai/dsh-json-boundary

[English](README.md) | 中文

## 概述

`dsh-json-boundary` 在不可信的 JSON 形态数据被存储、记录或转发之前检查它。`inspectJsonData` 遍历值时不调用 getter 或 `toJSON`，遍历过程中同时执行字节上限与嵌套上限，返回脱离原对象的副本或带类型的拒绝原因。它拒绝环、类实例、symbol 键、稀疏数组、访问器属性、`JSON.rawJSON` 对象，以及 JSON 无法原样承载的数字。本包不注册任何服务。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

在信任来自模型、工具或线路的值之前先检查：

```ts
import { inspectJsonData } from '@deepseek-ai/dsh-json-boundary'

declare const payload: unknown
const result = inspectJsonData(payload, { maxBytes: 65_536, maxDepth: 32 })
if (!result.ok) throw new Error(`payload refused: ${result.reason}`)
result.value // detached JsonValue
result.bytes // exact UTF-8 size of its JSON text
```

两个上限都必须提供，本包没有默认值。`maxBytes` 是非负安全整数，`maxDepth` 是 0 到 256 的整数，顶层容器的深度为 0。其他上限返回 `invalid-limit`。该函数从不抛出异常；会抛出的 Proxy 陷阱被报告为 `unreadable`。

拒绝原因有 `invalid-limit`、`too-deep`、`over-limit`、`cycle`、`lossy-number`、`unsupported-type`、`raw-json`、`non-plain-object`、`symbol-key`、`sparse-array`、`non-data-property` 和 `unreadable`。原因中不包含被拒绝的值，因此可以安全记录。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/inspect.ts`](src/inspect.ts) | `inspectJsonData` 以及上限、结果与原因类型 |

### 来源

遍历方式参考了 agnes-harness 中 `protocol-validation` 包的 `inspectJsonData` 设计。这里的代码是按本仓库约定重新实现的：复用 `dsh-util-values` 的 `hasPlainPrototype`，要求显式上限，报告封闭的原因集合，并拒绝负零。图片准入仍由 `dsh-attachment-local` 负责，模式校验仍由各包已使用的模式库负责。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [`dsh-util-values`](../values/README.zh.md) — `isJsonValue` 与 `snapshotJsonValue` 检查无损 JSON，但没有大小或深度上限。
- [错误处理规则](../../../.agents/skills/dsh-error-handling/SKILL.md) — 信任边界处的拒绝如何被类型化与上报。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延期工作

这些限制说明本包在哪些场景下不适用。它们是当前的包约束，而不是任务清单。

- **不是模式校验器** — 本包只检查数据是有界 JSON，不检查它是否具有调用方期望的字段。
- **先按下界遍历再检查大小** — 转义序列可能使序列化文本大于遍历时的估计值，因此精确大小在最后测量一次。
- **递归遍历** — `maxDepth` 上限为 256，以保证调用栈安全。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作背景——点击展开</summary>

无。

</details>
