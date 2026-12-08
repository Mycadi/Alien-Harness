---
description: "Choose the coding-agent identity a Session's model requests present themselves as, from the composer and the plugin's own settings."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-agent-simulation

English | [中文](README.zh.md)

## Summary

This Client plugin adds two surfaces for the [`agentSimulation` Remote](../agent-simulation/README.md): an identity selector in the composer tool row, right after the permission selector, and the plugin's own default-identity setting on its bundle page. Both disappear when the Host does not compose the agent-simulation plugin.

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

The [agent-simulation bundle](../agent-simulation-bundle/README.md) enables both surfaces. The composer selector shows the current Session's identity and lists every selectable agent from the Host catalog; choosing one submits `/agent-simulation <agent>` on that Session, which is the same write path the slash-command popup uses.

The bundle's own details hold the default identity for Sessions created later. The field appears only while the Host serves this plugin's entry, so a composition without it shows no trace of the setting.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Maintainer details — click to expand</summary>

One `AgentSimulationCatalogDirectory` per Client plugin reads the process-level catalog once per connection generation and shares the resulting store between both surfaces; the catalog publishes no change event, so a generation change and a settings update of the plugin's own entry are its invalidations. A read is fenced by the actual generation and by the directory's own epoch, so a late settlement from a replaced Host cannot overwrite the current one.

The selector registers as `agent-simulation` in `conversation.input.left` and reads its current value from the `agentSimulation` Session projection, or from the catalog default while the projection's `recorded` is false; it renders nothing while either the projection or the catalog is absent. The setting registers under the bundle's key in `plugins.bundle.config` and writes `defaultAgent` through `ctx.configForms`, inside `configForms.whileServed` so the section exists only where the Host serves the entry.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

[Agent simulation service](../agent-simulation/README.md) · [Session projections](../../../docs/subsystems/session-projection.md) · [Client slots](../../../docs/subsystems/slots.md)

-----

<a id="model-experience"></a>
## Model Experience

None, as the browser selector only submits a command; the Host plugin owns the logged identity event and the request header.

#### KV Cache effect

No effect; no model request, message, or Session event changes.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The catalog is read again on a connection generation change and on a settings update of this plugin's entry, so a `cordis.yml` edit that does not publish a settings update appears after the next connection.

-----

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Maintainer details — click to expand</summary>

`tests/` renders the selector and the settings section against a fake catalog and projection, and covers the directory's generation fencing and disposal.

</details>
