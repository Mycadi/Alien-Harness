---
description: "按 Ed25519 签名的已批准内容目录核对每个已安装的组合包，并把每次安装决定写入只追加日志，面向控制 profile 可运行哪些插件的运维人员。"
kind: "package-reference"
---

# @deepseek-ai/dsh-package-signing

[English](README.md) | 中文

## 概述

`dsh-package-signing` 在 `plugin-manager/admit-install` 上挂载监听器。pnpm 安装组合包后，监听器对已安装文件计算哈希，并在运维人员用 Ed25519 密钥签名的目录中查找名称、版本与哈希。在 `enforce` 策略下，目录未列出的内容会被拒绝，profile 文件随之恢复。每个决定都追加到 JSON Lines 日志。设计参考 agnes-harness（Apache-2.0）；这里基于 DSH 自己的安装事件重新实现。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [已知限制与延期工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

### 配置

在部署主机之外签名目录，私钥留在那里，只把公钥交给插件。

```ts
import { signCatalog, treeDigest } from '@deepseek-ai/dsh-package-signing'

declare const privateKeyPem: string // Ed25519 private key; never stored on the deployment host
const digest = await treeDigest('node_modules/acme-plugin', { maxFiles: 20_000, maxBytes: 256 * 1024 * 1024 })
const catalog = signCatalog({
  keyId: 'ops-2026',
  issuedAt: new Date().toISOString(),
  entries: [{ name: 'acme-plugin', version: '1.2.0', treeDigest: digest, publisher: 'Acme Corp' }],
}, privateKeyPem)
// Write JSON.stringify(catalog) to the file catalogPath names.
```

```yaml
- name: '@deepseek-ai/dsh-package-signing'
  config:
    policy: enforce
    catalogPath: /etc/dsh/approved-packages.json
    keys:
      ops-2026: |
        -----BEGIN PUBLIC KEY-----
        ...
        -----END PUBLIC KEY-----
    auditPath: /var/log/dsh/package-installs.jsonl
```

[配置目录](../../../docs/config-catalog.zh.md#deepseek-aidsh-package-signing)列出每个字段。把插件加载到与 `dsh-plugin-manager` 相同的 profile 中；管理器在选中已安装的组合包之前询问它。

### 检查内容

| 策略 | 在以下情况放行包 |
|---|---|
| `enforce`（默认） | 已验证的目录列出了它的确切名称与版本，且已安装文件的哈希等于所列的 `treeDigest` |
| `record` | 始终放行；只记录决定与发现的问题 |

拒绝会把 `package.json`、锁文件和 `node_modules` 恢复原样。结果是操作错误：`<name> refused by policy: <reason>`。每次安装都会重新读取并验证目录，所以替换目录无需重启即可生效。密钥只来自配置；下载的包自带的密钥从不参与。

### 决定日志

`auditPath` 指向的文件每行接收一个 JSON 对象：时间、名称、版本、spec、树哈希、`admitted` 或 `refused`、目录给出的发布者以及备注。拒绝与放行都会记录。追加按调用顺序完成，在 POSIX 主机上文件以仅所有者可访问的权限创建。`auditPath` 为空则不记录。

### 失败行为

| 情形 | 结果 |
|---|---|
| `enforce` 没有 `catalogPath`、有目录却没有 `keys`，或某个密钥不是 Ed25519 公钥 | 插件加载失败，`PACKAGE_SIGNING_INVALID_CONFIG` |
| 加载时目录不可读、超过 1 MiB、格式错误、点名未知密钥或签名不符 | 插件加载失败，`PACKAGE_SIGNING_CATALOG` |
| 安装时目录出现同样的问题 | `enforce` 下以目录原因拒绝安装，`record` 下放行并在备注中写明原因 |
| 已安装的树含有链接或特殊文件，或超过 `maxFiles`、`maxBytes` | `enforce` 下拒绝安装，备注的原因是 `PACKAGE_SIGNING_TREE` |
| 目录批准的安装无法写入日志 | 以 `the install could not be recorded` 拒绝安装 |
| 已被拒绝的安装无法写入日志 | 拒绝仍然成立，并记录一条警告 |

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现细节——点击展开</summary>

### 源码地图

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | 插件入口：`Config`、加载时校验，以及 `plugin-manager/admit-install` 监听器 |
| [`src/digest.ts`](src/digest.ts) | `treeDigest`：对排序后的路径与文件哈希行再做 SHA-256 |
| [`src/catalog.ts`](src/catalog.ts) | 目录模式、规范 JSON、`signCatalog` 与签名验证 |
| [`src/audit.ts`](src/audit.ts) | `AuditLog`：串行追加 JSON 行 |
| [`src/error.ts`](src/error.ts) | `PackageSigningError` 及其代码 |

### 设计

摘要覆盖每个文件的相对路径与内容哈希。它在任意深度跳过 `node_modules` 与 `.git`，忽略权限位与时间戳，并拒绝链接与特殊文件，因此链接无法让哈希覆盖包外的文件。签名覆盖规范 JSON 形式的目录声明（每层键均已排序），重新序列化的文件验证结果不变。

监听器因读取文件而是异步的。管理器用 `ctx.serial` 派发该事件，所以监听器按顺序运行，第一个拒绝原因即结束安装。

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [`dsh-plugin-manager`](../../boot/plugin-manager/README.zh.md) — `installBundle` 流程与 `plugin-manager/admit-install` 事件。
- [`dsh-resource-governance`](../resource-governance/README.zh.md) — MCP 服务器与 Skill 提供方的允许列表，同类运维控制，作用于不同的安装点。
- [enterprise 分组地图](../README.zh.md) — 同组的其他企业级包。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与延期工作

这些限制说明本包在哪些场景下不适用。它们是当前的包约束，而不是任务清单。

- **只检查 `installBundle`** — 插件加载前已存在的组合包，或之后被手工编辑的组合包不会被询问。`updateBundle` 经由 `installBundle` 安装，所以同样会被询问，更新失败后重新安装旧版本也是如此：目录若没有旧版本，该包将保持未安装。
- **pnpm 已经运行** — 检查之前，包已被拉取、依赖已被链接。构建脚本仍由插件管理器自己的构建批准管理，不归本插件管。
- **不读取注册表证明** — 不读取 npm attestations 与 Sigstore bundle；信任只来自运维人员签名的目录。
- **不覆盖依赖** — 摘要覆盖已安装的包本身，不含其 `node_modules` 下的包。请列出你批准的每个包。
- **没有密钥轮换或吊销列表** — 更换 `keys` 并重新签名目录即为轮换；`issuedAt` 没有有效期。
- **日志不可防篡改** — 它只是约定上的只追加。请把它转存到 profile 无法写入的存储。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者的工作背景——点击展开</summary>

无。

</details>
