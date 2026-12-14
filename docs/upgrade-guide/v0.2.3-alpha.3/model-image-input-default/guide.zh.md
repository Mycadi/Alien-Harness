---
kind: upgrade-guide
description: "未声明输入类型的模型现在默认接受图片，纯文本的网关模型必须显式声明 `[text]`。"
---

# 未声明输入类型的模型现在接受图片

[English](guide.md) | 中文

## 变更

此前，未声明输入类型的模型按纯文本处理，包括：没有 `inputModalities` 的 DeepSeek 目录条目或 `modelOverrides` 值、`models` 中不存在的 DeepSeek 模型 id，以及 `input` 和路由 `defaultInput` 都没有描述的 pi-ai 模型。此时 harness 会把附带图片替换为占位文本，并以 `MODEL_DOES_NOT_SUPPORT_IMAGES` 拒绝读取图片（截图、`read_image`、办公文档渲染）。

现在这些情况一律默认为 `['text', 'image']`，设置 → 模型中的输入类型复选框也默认同时勾选两项。因此，若网关对某个未声明的模型只提供文本服务，它会收到并拒绝图片内容；图片仍保留在 Session 中，同一请求会重复失败。

## 迁移

1. 未声明且仅支持文本的 DeepSeek 模型：在 profile 的 DeepSeek `models` 或 `modelOverrides` 中显式声明。
   ```yaml
   models: [{ id: deepseek-v4-pro, inputModalities: [text] }]
   ```
2. 未声明且仅支持文本的 pi-ai 模型：声明该模型的 `input`，或收窄路由的 `defaultInput`。
   ```yaml
   defaultInput: [text]
   ```
3. 在设置 → 模型中确认每个纯文本模型已取消勾选图片，或发送一张附带图片，确认模型收到的是占位文本而不是图片块。
