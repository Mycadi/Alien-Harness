---
description: "Allowlists that admit only approved customer-authored MCP servers and skill providers, for operators of deployments whose users or customers write their own server and skill configuration."
kind: "package-reference"
---

# @deepseek-ai/dsh-resource-governance

English | [中文](README.zh.md)

## Summary

`dsh-resource-governance` mounts listeners on two admission events: `mcp-manager/admit` for every MCP server entry and `skills/admit` for every skill a provider lists. With no allowlist configured, every stdio executable, HTTP host, and skill provider is refused. A refused MCP entry fails validation where it is written, fails its probe, or stays `failed` at mount; a refused skill is left out of the catalog. Design credit: agnes-harness (Apache-2.0); this is a reimplementation on DSH's own admission events.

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

Load the plugin before `dsh-mcp-manager`. The manager validates composition-time entries when it loads, and a listener that arrives later does not stop a server that is already running.

```yaml
- name: '@deepseek-ai/dsh-resource-governance'
  config:
    mcp:
      stdio:
        allowedExecutables: [npx, /opt/tools/runner]
      http:
        allowedHosts: [mcp.example.com, '*.corp.example']
    skills:
      allowedProviders: [filesystem]
```

The [configuration catalog](../../../docs/config-catalog.md#deepseek-aidsh-resource-governance) lists every field. Each list defaults to empty, which refuses everything of that kind.

### What is refused

| Resource | Refused when |
|---|---|
| stdio MCP server | `command` is not exactly one of `allowedExecutables`, or `env` sets `PATH`, `HOME`, `SHELL`, `NODE_OPTIONS`, `LD_PRELOAD`, `LD_LIBRARY_PATH`, `DYLD_INSERT_LIBRARIES`, or `DYLD_LIBRARY_PATH` in any letter case |
| HTTP MCP server | the URL does not parse, is not `https:`, carries a user name or password, or names a host that no `allowedHosts` entry matches |
| skill | the provider that listed it is not in `allowedProviders` |

An exact host entry matches only that host. `*.corp.example` matches every subdomain at any depth, never `corp.example` itself. The refusal reason names the executable, host, or environment variable name and never an environment value.

### Failure behavior

| Situation | Result |
|---|---|
| An allowlist names a shell (`sh`, `bash`, `zsh`, `dash`, `ksh`, `csh`, `tcsh`, `fish`, `cmd`, `powershell`, `pwsh`), an empty executable, or a host that is not a lowercase name or `*.suffix` | Plugin fails to load, `RESOURCE_GOVERNANCE_INVALID_RULE` |
| A refused entry in the composition or a settings write | The write or load is rejected with `servers.<name>: refused by policy: <reason>` |
| A refused entry at mount | The server shows `failed` with reason `load` and `refused by policy: <reason>` |
| A refused entry at `probe()` | The probe throws with the reason |
| A refused skill candidate | Logged as a warning and omitted from the catalog |

Skills registered by plugins through `ctx.skills.register()` are plugin code and are not checked.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

### Source map

| File | Role |
|---|---|
| [`src/index.ts`](src/index.ts) | Plugin entry: `Config`, allowlist validation, and the two admission listeners |
| [`src/rules.ts`](src/rules.ts) | Pure rules: executable and host matching, reserved environment names, URL checks |

### Design

The listeners are synchronous and read only the entry fields they need. They return a reason string, which the first-non-empty `bail` dispatch hands to the manager or the skill registry. The package registers no service, so a Consumer other than these two events has nothing to call.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [`dsh-mcp-manager`](../../mcp/mcp-manager/README.md) — the `mcp-manager/admit` event and how a refusal appears.
- [`dsh-skill`](../../skill/skill/README.md) — the `skills/admit` event and the catalog.
- [enterprise group map](../README.md) — the sibling enterprise packages.

<a id="known-limitations-and-deferred-work"></a>
## Known Limitations and Deferred Work

These limits define where the package is not the right tool. They are current package constraints, not a task backlog.

- **The command text is what is checked** — an allowlisted executable can still run arbitrary code if the operator allowlists a program that does so, such as an interpreter. Allowlist launchers for known servers, not interpreters.
- **No resolution of host names** — a host entry matches the name in the URL; a name that resolves to a private address is not detected.
- **Skill content is not scanned** — only the provider that listed a skill is checked, not what the skill says.
- **Local MCP servers added after load** — a listener cannot stop a server that mounted before the plugin loaded; keep the load order above.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers — click to expand</summary>

None.

</details>
