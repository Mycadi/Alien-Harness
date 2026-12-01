---
description: "Redaction rules for exported Session telemetry records, for deployments that send Session data to an external backend and for maintainers of the record waterfall."
kind: "package-reference"
---

# @deepseek-ai/dsh-session-telemetry-redaction

English | [中文](README.zh.md)

## Summary

`dsh-session-telemetry-redaction` mounts one listener on the `session-telemetry/record` waterfall, which ships with no rules. In `metadata` mode each exported record keeps its identity attributes and its body is replaced by a fixed marker. In `content` mode the body stays, with secrets, personal data, configured local paths, and custom patterns masked and every string cut to a configured length. Only the exported copy changes; the canonical Session log is never rewritten.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

### Setting it up

Load the package next to a Session telemetry backend:

```yaml
- name: '@deepseek-ai/dsh-session-telemetry-redaction'
  config:
    mode: content
    paths:
      home: /home/deploy
      workspaceRoot: /srv/work
    custom:
      - pattern: 'ticket-[0-9]+'
        replace: '[ticket]'
    maxStringLength: 2048
```

The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-session-telemetry-redaction) lists every field.

| Field | Default | Meaning |
|---|---|---|
| `mode` | `metadata` | `metadata` withholds every body; `content` keeps it after redaction and truncation |
| `secrets` | `true` | Mask secret-reference assignments and well-known vendor key shapes |
| `pii` | `true` | Mask email addresses, mainland China phone numbers, and national ID numbers |
| `paths` | `{}` | `home` and `workspaceRoot` locations and a `username` to mask as `~` and `<workspace>` |
| `custom` | `[]` | Extra patterns, applied last |
| `maxStringLength` | `4096` | Longest string kept in `content` mode, at least 16 |

### What the record looks like

| Part of the record | `metadata` | `content` |
|---|---|---|
| `body` | `[WITHHELD:metadata-mode]` | Every string redacted, then cut with a `…[truncated N chars]` marker |
| `attributes` | String values redacted | String values redacted |
| `sourceEvent`, `channel`, `time`, `severity` | Unchanged | Unchanged |

Redaction runs before truncation, so a secret that straddles the length limit is masked before it is cut. The listener is `prepend`, so it transforms what every other record listener returns, whatever the plugin load order. A custom pattern that is not a valid regular expression stops the plugin from loading with `SESSION_TELEMETRY_REDACTION_INVALID_RULE`, so no record is exported unredacted.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: `Config`, pattern validation, and the `session-telemetry/record` listener |

### Design

The listener calls `next()` first and transforms the returned record into a new object, so records are never mutated. Text masking is [`dsh-error-sanitization`](../../util/error-sanitization/README.md) `redactText`; object keys are identifiers and stay unchanged.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-session-telemetry`](../../session/session-telemetry/README.md) — the capture side and the `session-telemetry/record` waterfall.
- [`dsh-error-sanitization`](../../util/error-sanitization/README.md) — the redaction groups and their order.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **Pattern based** — masking finds the shapes the redaction groups and custom patterns describe; a secret with no recognizable shape passes through in `content` mode. Use `metadata` mode when no body may leave.
- **Strings only** — numbers, booleans, and object keys are not redacted.
- **Export copy only** — a backend that reads the canonical Session log directly is not covered.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
