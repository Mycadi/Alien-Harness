# Agnes requirements document gap analysis

Source: `Agnes_Harness_开发需求.md`. Decision rule from the user: build what is recommended, verify what is unconfirmed, skip what is not recommended or not needed.

## Built, then removed

The three packages below were built and passed their gates, then deleted at the user's request because the desktop Plugins page did not list them. `dsh-memory-file` returned to its Wave 6 API (no `read` / `writeByUser`).

| Requirement | Package | Notes |
|---|---|---|
| FR-4.1 untrusted tag | `packages/guard/untrusted-content` | Opt-in; tags external tool output before the model reads it. |
| FR-6 cost tracking and budget pause | `packages/guard/cost-budget` | Session projection over `assistant/message` usage; `/cost`; approval pause at `limit`. Prices are config; unpriced models count tokens at cost 0. |
| FR-8 reflection and experience | `packages/context/memory-experience` | Needs `dsh-memory-file` mode `ask` or `auto`. Evidence must be quoted from user or tool text of the current session. Adds `MemoryService.read` and `writeByUser` to memory-file. |

## Verified, not built

| Requirement | Finding | Reason not built |
|---|---|---|
| FR-5 plugin version traceability | Absent | User instruction: not recommended. |
| FR-7.3 diffing two model calls | Partial (request logs exist, no diff view) | Same. |
| FR-7.4 exact past request view | Partial (messages reconstructable, not the exact request) | Same. |
| FR-8.5 failure to ask-human guard | Absent | Same. |

## Skipped

- FR-3 System 1 routing: not recommended.
- FR-1, 2, 4.2, 4.3, 7.1, 7.2, 7.5, 9: already covered by DSH or not code.
