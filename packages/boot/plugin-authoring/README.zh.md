---
description: "暂存由 agent 编写的插件候选，运行其自带测试，并仅在人工批准确切已审内容后发布，供需要让 agent 起草插件的部署使用。"
kind: "package-reference"
---

# @deepseek-ai/dsh-plugin-authoring

[English](README.md) | 中文

## 概述

`@deepseek-ai/dsh-plugin-authoring` 暂存由 agent 编写的插件候选，运行候选自带的测试，并且只有在人工批准某份确切的已审内容后才发布该候选。候选暂存在 Harness home 下；任何编辑都会使其测试与审查证据失效，发布则走当前 profile 的插件管理器。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [模型体验](#model-experience)
- [已知限制与后续工作](#known-limitations-and-deferred-work)
- [开发备注](#dev-note)

-----

<a id="use-this-package"></a>
## 使用本包

### 何时使用

当 agent 可以起草插件 bundle、随后由人从 Web 或 RPC 界面审查并发布时，挂载本包。它提供暂存区、`draft → tested → review → publishing → published` 生命周期，以及安装在人工闸门之后。它不替代 `plugin_manager`：发布委托给同一条安装通道，因此 `plugin_manager` 已执行的 profile bundle 检查仍然适用。

### 启用 agent 工具

`@deepseek-ai/dsh-plugin-authoring/tools` 仅在其 `enabled` 配置为 `true` 时注册面向模型的暂存工具，默认值为 `false`。服务本身没有启用开关，在调用方使用它之前保持静默。

```yaml
- id: plugin-authoring
  name: '@deepseek-ai/dsh-plugin-authoring'
- id: tool-plugin-authoring
  name: '@deepseek-ai/dsh-plugin-authoring/tools'
  config:
    enabled: true
```

### 候选生命周期

`create` 写入候选的完整初始文件集，并返回处于 `draft` 的候选。`write` 替换已暂存的树，拒绝未提交其上次观测到的候选哈希的调用方，并将候选退回 `draft`。`test` 在树的私有副本中运行候选自带的 `scripts.test`，把候选推进到 `tested` 或 `failed`。`submit` 要求候选处于 `tested` 且有通过的证据，将其推进到 `review` 并绑定审查摘要。`approve` 发布，`reject` 记录拒绝；两者都要求匹配的审查摘要和人工批准。

### 批准与发布

`approve` 与 `reject` 是服务方法，不是 agent 工具。面向模型的模块只注册 `plugin_authoring_create`、`plugin_authoring_write`、`plugin_authoring_test` 和 `plugin_authoring_submit`，因此 agent 没有批准或拒绝自己候选的路径。两个方法都向 `ctx.approval` 请求决定，仅在 `allowed-once` 时继续；未组合批准服务时它们失败，候选保持 `review`。

发布以候选的暂存目录调用 `ctx.pluginManager.installBundle`。当插件管理器缺失，或它报告安装被拒绝或失败时，`approve` 失败，候选回到 `review` 且其审查摘要保持不变。候选上记录的审查者是执行该决定的 agent。

### 哈希绑定与过期

四个哈希绑定证据。候选哈希按路径顺序覆盖已暂存的文件集。任何 `write` 都会重新绑定它，并清除测试与审查证据。测试运行按其观测到的内容哈希存储结论。`submit` 绑定一份审查摘要，覆盖包身份、已安装基线、候选哈希、测试哈希与来源。`approve` 与 `reject` 重新计算每个哈希，当任一发生变化、暂存树在磁盘上被编辑、或候选所属包的已安装基线发生移动时，以 `STALE_CANDIDATE` 拒绝。

已安装基线是同一包名下最新已发布候选的候选哈希，不存在时为 `null`。因此同一包的新候选会绑定其审查将要对照的基线。

### 恢复与持久化

每个候选位于 `<dsh home>/authoring-candidates/<candidateId>/`，包含 `record.json` 与 `tree/` 目录。记录以临时文件加重命名的方式原子写入，对同一候选的写入按顺序串行，因此同一候选上的并发调用不会交错。读取会从暂存树重新推导候选哈希；不再与其记录匹配的树会被重置为 `draft` 并清除证据。崩溃遗留在 `publishing` 的记录会在下次读取时报告为 `interrupted`。

<a id="understand-the-implementation"></a>
## 理解实现

### 源文件索引

| 文件 | 职责 |
|---|---|
| [`src/index.ts`](src/index.ts) | `PluginAuthoringService`（`ctx.pluginAuthoring`）、其 `Config`，以及 `plugin-authoring/candidate` 会话事件。 |
| [`src/store.ts`](src/store.ts) | 记录与树的原子存储、持久记录 schema，以及防穿越的树读取。 |
| [`src/paths.ts`](src/paths.ts) | 候选 id 校验与相对路径穿越拒绝。 |
| [`src/hash.ts`](src/hash.ts) | 候选文件集哈希与审查摘要。 |
| [`src/types.ts`](src/types.ts) | 公开值类型与候选 id 品牌。 |
| [`src/tools.ts`](src/tools.ts) | 四个面向模型的暂存工具。 |

### 会话事件

每次状态变化都会向行为 agent 的会话追加一条仅日志的 `plugin-authoring/candidate` 会话事件，携带事件种类、候选 id 与包名、变化后的状态、候选哈希、基线哈希、审查哈希、测试哈希、来源与审查者。该事件从不进入模型表面或派生历史；UI 与审计从日志重放它。

### 配额与限制

`Config` 限制候选的文件数（`maxFilesPerCandidate`）、其 UTF-8 总字节数（`maxCandidateBytes`）以及保留的候选数量（`maxCandidates`）；它还设置测试超时（`testTimeoutMs`）、终止宽限期（`testGraceMs`）、保留的输出字节（`outputBytes`）、包管理器可执行文件（`testCommand`）以及暂存目录（`directory`）。相对目录在 Harness home 下解析；绝对目录按给定值使用。候选文件路径必须是相对路径，不得有前导斜杠、`..` 或 `.` 段、反斜杠或冒号。

<a id="model-experience"></a>
## 模型体验

### Agent 起草的插件工具

#### 模型看到的内容

启用的工具为 `plugin_authoring_create`、`plugin_authoring_write`、`plugin_authoring_test` 和 `plugin_authoring_submit`。每个都以 JSON 返回受影响的候选。模型把候选归属到调用该工具的会话与 agent，并将工具调用 id 作为来源的工具调用。模型不能批准或拒绝候选，也没有工具暴露批准；发布还要求来自 `ctx.approval` 的人工决定，因此一次工具调用永远无法自行发布。

#### Token 影响

`enabled` 为 true 时，工具 schema 会给每个请求增加四个简短条目，每个结果受 `outputBytes` 与候选限制约束。`enabled: false` 时不注册任何工具，也不增加内容。

#### KV Cache 影响

工具集在插件生命周期内固定，因此工具 schema 在各请求间保持稳定，可复用前缀不受影响；结果追加在现有历史之后。

<a id="known-limitations-and-deferred-work"></a>
## 已知限制与后续工作

- **测试运行器** — 运行器以 `Config.testCommand` 加 `test` 参数执行候选的 `scripts.test`，因此测试需要其他运行器的候选必须把这些测试声明在该脚本之后。本包不暴露用于 approve 与 reject 的 RPC 或 UI 路由；解析出 `Agent` 的控制器直接调用服务方法。当任一目录项是符号链接（包括 Windows 目录联接）时，候选的暂存树会被拒绝。
- **评审者归属** — 记录的 `reviewer` 是执行该决定的调用所属 agent 的 id，而不是回答审批的那个人的身份，因为 `ctx.approval` 只返回结果。人工把关来自审批回答；reviewer 字段只标明是哪次调用。

<a id="dev-note"></a>
### 开发备注

<details>
<summary>维护者工作背景，点击展开</summary>

无。

</details>
