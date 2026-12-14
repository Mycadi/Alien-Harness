---
kind: upgrade-guide
description: "Models that declare no input types now accept images, so a text-only gateway model must declare `[text]` explicitly."
---

# Models without an input-type declaration now accept images

English | [中文](guide.zh.md)

## Change

Before, a model that declared no input types was text-only. That covered a DeepSeek catalog entry or `modelOverrides` value without `inputModalities`, a DeepSeek model id absent from `models`, and a pi-ai model that neither its `input` nor the route's `defaultInput` described. The harness replaced attached images with placeholder text and refused image reads (screenshot, `read_image`, office rendering) with `MODEL_DOES_NOT_SUPPORT_IMAGES`.

Now every one of those defaults to `['text', 'image']`, and the Settings → Models input-type checkboxes start with both selected. A gateway that serves an undeclared model text-only therefore receives image content it rejects, and the durable image stays in the Session, so the same request repeats.

## Migration

1. Undeclared text-only DeepSeek models: add an explicit list in the profile's DeepSeek `models` or `modelOverrides`.
   ```yaml
   models: [{ id: deepseek-v4-pro, inputModalities: [text] }]
   ```
2. Undeclared text-only pi-ai models: declare the model's `input`, or narrow the route's `defaultInput`.
   ```yaml
   defaultInput: [text]
   ```
3. Confirm in Settings → Models that Image is cleared for each text-only model, or send one attached image and check the model receives placeholder text instead of an image block.
