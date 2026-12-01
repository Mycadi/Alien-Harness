---
description: "A side-model yes/no judgment service with two opt-in uses — an unexpected-stop reminder and a background title-drift check — for operators who want the agent to catch its own loose ends."
kind: "package-reference"
---

# @deepseek-ai/dsh-judgment

English | [中文](README.zh.md)

## Summary

`dsh-judgment` registers `ctx.judgment`, which answers one structured yes/no question with a configured side model and caches the parsed verdict in memory. Two opt-in uses build on it: `stop` steers one continuation when the final reply promised a next action but ended before performing it, and `title` refreshes the automatic session title when it drifts from the recent conversation. Both uses are off by default, and a judgment failure never changes agent execution; it is logged and ignored. Design credit: agnes-harness (Apache-2.0).

## Table of Contents

- [Use this package](#use-this-package)
  - [Setting it up](#setting-it-up)
  - [Asking a question](#asking-a-question)
  - [The stop use](#the-stop-use)
  - [The title use](#the-title-use)
  - [What is sent](#what-is-sent)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Setting it up

```yaml
- name: '@deepseek-ai/dsh-judgment'
  config:
    route:
      provider: openai
      model: gpt-4o-mini
    timeoutMs: 15000
    maxInputBytes: 16000
    maxOutputTokens: 32
    cache:
      maxEntries: 2000
      ttlMs: 2592000000
    uses:
      stop:
        enabled: false
      title:
        enabled: false
        refreshAfterPrompts: 0
```

The plugin needs `llm`. The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-judgment) lists every field.

Every tunable comes from this config: the route, the deadline, the input and output limits, the cache capacity and lifetime, and the per-use switches. Only `route` has no default. Enabling `uses.stop` or `uses.title` without a route fails at load with a clear error; a route is unused while both uses are off.

### Asking a question

The service resolves one yes/no question and returns a parsed verdict. The answer text must begin with `yes` or `no`; any other answer is an error, and the service never guesses.

```ts
import { type Context } from '@deepseek-ai/cordis'
import { type Session } from '@deepseek-ai/dsh-session'

declare const ctx: Context & { judgment: import('@deepseek-ai/dsh-judgment').JudgmentService }
declare const session: Session

const answer = await ctx.judgment.ask({
  session,
  use: 'stop',
  question: 'Did the reply promise a next action?',
  context: 'The material to judge',
})
// answer: { verdict: 'yes' | 'no', cached: boolean }
```

| Call | Answer |
|---|---|
| `ask({ session, use, question, context, signal? })` | Resolves `{ verdict, cached }`, or rejects on an oversized input, an absent route, a deadline, a provider failure, or an unparseable answer |

Before each model call the service appends a log-only `judgment/request` session event carrying the use, route, system prompt, messages, and output cap. The event never enters the model surface or derived history, and it lets a reader reconstruct every side-model request.

Identical questions with identical context are answered from an in-memory least-recently-used cache and report `cached: true`. The cache holds parsed verdicts only, and it is lost when the plugin unloads or the process restarts.

### The stop use

`uses.stop.enabled` registers an `agent/turn-stopping` listener. When a turn is about to close, the listener reads the latest operator request and the final assistant reply that carries text and no tool call, then asks whether the reply promised a next action but ended before performing it. A `yes` verdict steers one continuation notice into the same turn as a user message; the loop then runs another step.

The listener steers at most one continuation per turn, keeps a per-session marker, and clears that marker when the session is disposed. The question, a missing request or reply, an unparseable answer, a deadline, or any provider failure leaves the turn unchanged and logs a warning.

### The title use

`uses.title.enabled` with a positive `uses.title.refreshAfterPrompts` registers a `session/event` listener. It counts operator prompts and, after the configured number of prompts and a closed turn, asks in the background whether the current accepted title still fits the recent conversation. A `no` verdict calls `ctx.sessionTitle.refresh(session)`.

Counting is in memory and resets per session and per process. Only one check runs per session at a time, and a missing title, an unparseable answer, a deadline, or any provider failure keeps the accepted title and logs a warning. This use requires the `sessionTitle` service; when it is absent the listener does not register.

### What is sent

Each request sends the configured side model one system prompt and one user message. The stop use sends the latest operator request and the final assistant reply text; the title use sends the current title and the recent conversation text. The context is bounded by `maxInputBytes`, and the answer is bounded by `maxOutputTokens`. The selected provider receives the remaining text, so it may still contain confidential information; a locally served model keeps the request local.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | `JudgmentService`, the `Config` schema, the cache, and use registration |
| [`src/types.ts`](src/types.ts) | Shared types and the declaration merges (`judgment/request`, the `judgment` request purpose, the `dsh-judgment` message source) |
| [`src/config.ts`](src/config.ts) | The loader schema, `titleUseActive`, and the load-time route check |
| [`src/cache.ts`](src/cache.ts) | The least-recently-used verdict cache with per-entry TTL |
| [`src/parse.ts`](src/parse.ts) | Verdict parsing |
| [`src/execute.ts`](src/execute.ts) | One auxiliary model call, its deadline, and the `judgment/request` record |
| [`src/uses/stop.ts`](src/uses/stop.ts) | The unexpected-stop listener and its per-turn marker |
| [`src/uses/title.ts`](src/uses/title.ts) | The title-drift listener and its per-session cadence |

### Design

The service owns route preparation, the input byte limit, the output-token cap, the end-to-end deadline, cancellation, the `judgment/request` record, stream assembly, and parsing. The uses own their question, context, cadence, and fail-open handling.

Every registration goes through `ctx.on` or `ctx.effect`, so unloading the plugin removes the listeners and aborts in-flight work. Each use catches its own failures and logs a warning; a judgment never changes a turn's outcome or the accepted title.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-session-title`](../session-title/README.md) — the title service the `title` use refreshes.
- [`dsh-agent`](../../core/agent/README.md) — the `agent/turn-stopping` event and `Agent.steer`.
- [`dsh-llm`](../../llm/llm/README.md) — the model-call seam the service uses.

<a id="model-experience"></a>
## Model Experience

### Judgment contribution

#### What the model sees

The side model never appears in the Session conversation. The main model sees one thing: with `uses.stop.enabled`, a positive stop check steers one durable user-role message, attributable to the `dsh-judgment` source, that tells it to continue the promised next step. The title use adds nothing to any model request.

#### Token effect

The steered message is short and fixed, and it is added at most once per turn. Each judgment request is billed to the configured side-model route, not to the main conversation, and its prompt is bounded by `maxInputBytes`.

#### KV Cache effect

The steered message is appended after the existing history, so the reusable request prefix and its KV Cache entries stay intact. The title use does not touch the main request.

## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Not a completion verifier** — the check reads text and can miss unfinished work or misread a promise. It never grants permission to perform an action.
- **Verdicts are binary** — the parsed answer is a yes or no decision, not a calibrated probability.
- **In-memory state** — the verdict cache, the per-turn stop marker, and the title cadence reset when the plugin unloads or the process restarts.
- **One side-model request per check** — the service does not retry, split, or fall back to another model.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
