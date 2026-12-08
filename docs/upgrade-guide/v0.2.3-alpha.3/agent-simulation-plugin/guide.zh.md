---
kind: upgrade-guide
description: "llm 插件的 agentSimulation Config 字段与通用设置里的 Agent 模拟行已移除，实验性的 agent-simulation Bundle 以按会话的身份取代它们。"
---

# Agent 模拟移入实验性插件

[English](guide.md) | 中文

## 变更

在 0.2.3-alpha.2 中，`llm` 插件带有一个 volatile 的 `agentSimulation` Config 字段（`none`、`workbuddy`、`trae`、`kiro`、`claude-code`、`codex` 或 `opencode`），它为整个进程的每个请求替换 harness 的 `User-Agent`；通用设置 → 交互与快捷键 → Agent 模拟负责编辑它。两者现在都已移除。`attributionHeaders(identity?, sessionId?)` 新增一个可选的 Session id，并会咨询通过新增的 `setSessionAttributionOverride(source)` 注册的读取器；没有注册读取器时，每次调用的行为与之前完全一致，保持 harness 身份。

替代品是实验性的 `@deepseek-ai/dsh-agent-simulation-bundle`，在 **插件** 中开启之前不会生效。它按会话而非按进程选择身份，把选择以 `agent-simulation/selected` 追加到会话日志，并在输入框工具行提供选择器。插件自己的设置面持有 `defaultAgent`，即之后创建的会话开始时使用的身份。

受影响：任何为 `llm` 设置 `agentSimulation` 的 `cordis.yml` 条目、profile patch 或 overlay，以及在通用设置里选过身份的用户。

## 迁移

1. 从每一行 `llm` 中删除 `agentSimulation`，例如 profile 的 `$DSH_HOME/profiles/<profile>/cordis.patch.yml` 或自定义 `cordis.yml`。保留该键的行现在会加载失败，因为 Config schema 已不再声明它。
2. 要保留进程级的默认身份，在 **插件** 中开启 **Agent simulation**，并在它的插件详情里设置 `defaultAgent`，或把插件行加进 patch：

   ```yaml
   - insert:
       - id: agent-simulation
         name: '@deepseek-ai/dsh-agent-simulation'
         config: { defaultAgent: kiro }
   ```

3. 要保留按会话的选择，在权限选择器之后的输入框选择器里选择身份。已有会话从默认值开始，之后记录了什么就保持什么。
4. 用 `dsh --profile <profile> --dump-config` 确认没有任何 `llm` 行带 `agentSimulation`，然后启动一个会话，在 Bundle 开启时检查输入框工具行是否出现身份选择器。
