---
description: "无依赖的密钥、本地路径与个人信息脱敏，以及防止密钥材料进入错误消息的密钥形态检查。"
kind: "package-library"
---

# @deepseek-ai/dsh-error-sanitization

[English](README.md) | 中文

## 概述

`dsh-error-sanitization` 对文本和 JSON 值中的密钥、本地路径与个人信息脱敏，并标记形似密钥材料的错误消息。`redact` 按固定顺序处理：密钥引用与厂商密钥形态，工作区与主目录路径，邮箱、手机号与身份证号，最后是调用方自定义的规则。`publicFailureFromUnknown` 把任意抛出的值收敛为 code、消息和可选的 reason 令牌，使其可以安全跨越进程或线路边界。本包没有依赖，也不注册任何服务。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

在文本或 JSON 值被记录、导出或发送给模型之前先脱敏：

```ts
import { DEFAULT_REDACT_RULES, redact, redactText } from '@deepseek-ai/dsh-error-sanitization'

const rules = { ...DEFAULT_REDACT_RULES, paths: { home: '/home/alice', workspaceRoot: '/home/alice/proj' } }
redactText('open /home/alice/proj/a.ts for a@b.com', rules).text // 'open <workspace>/a.ts for [REDACTED:email]'
redact({ log: 'token sk-abcdefghijklmnop' }, rules) // { log: 'token [REDACTED:sk]' }
```

单独出现的 `secret://name` 引用保持可读，只有赋给它的值会被遮蔽。对象的键不会被修改。自定义规则中的正则无效时会抛出 `SyntaxError`，而不是被跳过。

错误离开进程之前先收敛：

```ts
import { publicFailureFromUnknown } from '@deepseek-ai/dsh-error-sanitization'

declare const error: unknown
publicFailureFromUnknown(error, { fallbackCode: 'E_WORKER', reasonAllowlist: { E_PRESET: ['no-routes'] } })
```

结果保留错误的 `code`，把形似密钥的消息替换为固定文本，只有当 `reason` 是短的 kebab-case 令牌，且（对列入白名单的 code）出现在该 code 的白名单中时才保留它。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/redact.ts`](src/redact.ts) | `redactText`、`redact` 以及规则与命中计数类型 |
| [`src/secret-shapes.ts`](src/secret-shapes.ts) | `looksLikeSecret`、固定替代消息与 `isPublicErrorReason` |
| [`src/public-failure.ts`](src/public-failure.ts) | `publicFailureFromUnknown` |

### 来源

脱敏顺序与密钥形态启发式参考了 agnes-harness 中 `error-sanitization` 包的设计。这里的代码是按本仓库约定重新实现的，`publicFailureFromUnknown` 的按 code 的 reason 白名单由调用方提供，而不是内置列表。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [错误处理规则](../../../.agents/skills/dsh-error-handling/SKILL.md) — 失败如何被类型化、隔离与上报。
- [`dsh-error`](../error/README.zh.md) — 承载本包所路由 code 的 `HarnessError` 基类。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延期工作

这些限制说明本包在哪些场景下不适用。它们是当前的包约束，而不是任务清单。

- **基于模式，不是扫描器** — `redact` 只遮蔽固定的密钥形态、列出的路径和三种个人信息格式；其他密钥会原样通过，除非调用方添加自定义规则。
- **`looksLikeSecret` 漏过含 `/` 的密钥** — 不透明长串规则排除了 `/`，以免深层路径触发误报。
- **个人信息只覆盖中国大陆格式** — 手机号与身份证号模式不匹配其他国家的格式。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作背景——点击展开</summary>

无。

</details>
