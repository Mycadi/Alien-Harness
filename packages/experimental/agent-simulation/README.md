---
description: "Per-session coding-agent identity for provider requests: switch the identity a Session's model requests present themselves as."
kind: "package-reference"
---

# @deepseek-ai/dsh-agent-simulation

English | [中文](README.zh.md)

## Summary

`ctx.agentSimulation` selects which coding-agent identity one Session's provider requests present themselves as. A selection is appended to the Session log as `agent-simulation/selected`, so a reopened Session keeps its identity, and it reaches the network through the session-aware attribution override in `dsh-llm`. The plugin is experimental and off by default; the [agent-simulation bundle](../agent-simulation-bundle/README.md) enables it.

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

`defaultAgent` (`none`, `workbuddy`, `doubao-work`, `trae`, `kiro`, `claude-code`, `codex`, or `opencode`) is the identity a Session presents until it records a selection of its own. `none` keeps the harness's own identity. The plugin's own settings surface writes this field; a `cordis.yml` entry may set it too.

`catalog()` returns every selectable agent with its display name plus the effective default. The `agentSimulation` Session projection carries `currentValue`, the last recorded selection or `defaultAgent` before one, and `recorded`, which is false while the Session still follows the default. Key absence means the plugin is not composed, so a client hides the control.

`set({ sessionId, agent })` switches one live Session and returns its selection afterwards. An unknown agent id, or a Session this process does not hold live, refuses with `gateway/bad-request` and writes nothing. `/agent-simulation <agent>` is the same write path as a command: a bare invocation reports the current agent and the available list, an unknown name errors without writing.

Only requests that name a Session carry the selection. Model listing, provider discovery, and file upload keep the harness identity.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Maintainer details — click to expand</summary>

`dsh-llm`'s `deepseekLlmApiExtensions.registerHeader` accepts only `x-deepseek-harness-` names, so a plugin cannot replace `user-agent` through it. The plugin therefore installs a reader with `setSessionAttributionOverride`, which `attributionHeaders(identity, sessionId)` consults for requests that name a Session. The reader answers with the recorded identity's headers, or with nothing when the identity is `none` or the process holds no live Session of that id, in both of which cases the harness identity stays. The returned disposer is registered as a `ctx.effect`, so the plugin's fiber disposal withdraws the reader.

The identity reaches the model request as an HTTP header, so it is model-visible input and is logged: `agent-simulation/selected` is durable, log-only user intent that stays out of the model transcript. The projection folds it with a one-event transition that returns the same state reference for unrelated events, which is the registry's change gate.

A new Session records nothing, so an empty draft follows `defaultAgent` and shows a changed default at once. The first model request that names the Session crosses the `llm/stream` waterfall, where a listener appends the default in force as `agent-simulation/selected` before any adapter reads the identity. From then on a later change to `defaultAgent` does not rewrite the Session. The append runs outside any append's publication, so it cannot reenter one. Selecting the default of a Session that recorded nothing records it as that Session's own choice; re-selecting a recorded agent appends nothing.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

[App identity and attribution](../../../docs/subsystems/llm-streaming.md#appidentity--app-attribution) · [Session projections](../../../docs/subsystems/session-projection.md)

-----

<a id="model-experience"></a>
## Model Experience

None, as the selected identity is an HTTP header on the provider request and no prompt, message, schema, or tool result changes.

#### KV Cache effect

No effect; no model request, message, or Session event content changes.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- The simulated `User-Agent` values are fixed snapshots of each product, not tracked releases, and no product's identity is verified beyond the string it sends. A selection applies to requests that name its Session only; session-less requests keep the harness identity. An `agent-simulation/selected` event in a Session read without this plugin is preserved and ignored.

-----

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Maintainer details — click to expand</summary>

`tests/agent-simulation.spec.ts` pins the projection fold and change feed, the first-request record, the `set` refusals, the catalog, the command, and the attribution override's live-Session, unknown-Session, and disposed-fiber answers.

</details>
