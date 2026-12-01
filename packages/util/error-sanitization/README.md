---
description: "Dependency-free redaction of secrets, local paths, and personal data, and a secret-shape check that keeps key material out of error messages."
kind: "package-library"
---

# @deepseek-ai/dsh-error-sanitization

English | [中文](README.zh.md)

## Summary

`dsh-error-sanitization` masks secrets, local paths, and personal data in text and JSON values, and flags error messages that look like key material. `redact` applies one fixed order: secret references and vendor key shapes, workspace and home paths, email, phone, and ID numbers, then caller patterns. `publicFailureFromUnknown` reduces any thrown value to a code, a message, and an optional reason token safe to cross a process or wire boundary. The package has no dependencies and registers no service.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Redact text or a JSON-shaped value before it is logged, exported, or sent to a model:

```ts
import { DEFAULT_REDACT_RULES, redact, redactText } from '@deepseek-ai/dsh-error-sanitization'

const rules = { ...DEFAULT_REDACT_RULES, paths: { home: '/home/alice', workspaceRoot: '/home/alice/proj' } }
redactText('open /home/alice/proj/a.ts for a@b.com', rules).text // 'open <workspace>/a.ts for [REDACTED:email]'
redact({ log: 'token sk-abcdefghijklmnop' }, rules) // { log: 'token [REDACTED:sk]' }
```

A bare `secret://name` reference stays readable; only a value assigned to one is masked. Object keys are never changed. A custom rule with an invalid regular expression throws a `SyntaxError` instead of being skipped.

Reduce an error before it leaves the process:

```ts
import { publicFailureFromUnknown } from '@deepseek-ai/dsh-error-sanitization'

declare const error: unknown
publicFailureFromUnknown(error, { fallbackCode: 'E_WORKER', reasonAllowlist: { E_PRESET: ['no-routes'] } })
```

The result keeps the error `code`, replaces a secret-shaped message with a fixed stand-in, and keeps a `reason` only when it is a short kebab-case token and, for a listed code, appears in that code's allowlist.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/redact.ts`](src/redact.ts) | `redactText`, `redact`, and the rule and hit types |
| [`src/secret-shapes.ts`](src/secret-shapes.ts) | `looksLikeSecret`, the fixed stand-in message, and `isPublicErrorReason` |
| [`src/public-failure.ts`](src/public-failure.ts) | `publicFailureFromUnknown` |

### Origin

The redaction order and the secret-shape heuristics follow the design of the `error-sanitization` package in agnes-harness. The code here is a reimplementation under this repository's conventions, and `publicFailureFromUnknown` takes its per-code reason allowlist from the caller instead of a built-in list.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Error-handling rules](../../../.agents/skills/dsh-error-handling/SKILL.md) — how failures are typed, contained, and reported.
- [`dsh-error`](../error/README.md) — the `HarnessError` base class that carries the codes this package routes on.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Pattern-based, not a scanner** — `redact` masks fixed key shapes, listed paths, and three personal-data formats; other secrets pass through unless the caller adds a custom rule.
- **`looksLikeSecret` misses secrets containing `/`** — `/` is excluded from the opaque-run rule so deep paths do not trip it.
- **Personal data covers mainland China formats** — phone and ID patterns do not match other national formats.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
