---
description: "Enable experimental per-session coding-agent identity for provider requests."
kind: "package-bundle"
---

# @deepseek-ai/dsh-agent-simulation-bundle

English | [中文](README.zh.md)

## Summary

This optional bundle lets a person choose which coding-agent identity one Session's model requests present themselves as. It composes the [agent-simulation service](../agent-simulation/README.md) and the [browser surfaces](../client-ui-agent-simulation/README.md). The bundle is experimental and off until it is switched on in **Plugins**.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Turn the bundle on in **Plugins**. An identity selector then appears in the composer tool row, right after the permission selector, and shows the current Session's identity. Choosing another entry switches that Session immediately; the choice is written to the Session log, so reopening the Session keeps it.

The bundle's own details hold the default identity for Sessions created later. A Session that already recorded a selection keeps it when the default changes.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Maintainer details — click to expand</summary>

`cordis.patch.yml` inserts two rows: `agent-simulation` and `ui-agent-simulation`. The package entry exports nothing at runtime.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

[Agent simulation service](../agent-simulation/README.md) · [Browser surfaces](../client-ui-agent-simulation/README.md) · [App identity and attribution](../../../docs/subsystems/llm-streaming.md#appidentity--app-attribution)

-----

<a id="model-experience"></a>
## Model Experience

None, as the composed plugins change only an HTTP header on the provider request; no prompt, message, schema, or tool result changes.

#### KV Cache effect

No effect; no model request, message, or Session event content changes.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The simulated `User-Agent` values are fixed snapshots of each product, not tracked releases. A selection applies to requests that name its Session only; session-less requests keep the harness identity.

-----

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Maintainer details — click to expand</summary>

The composed plugins carry their own tests: `../agent-simulation/tests/agent-simulation.spec.ts` for the projection, seeding, writes, command, and attribution override, and `../client-ui-agent-simulation/tests/` for the two surfaces.

</details>
