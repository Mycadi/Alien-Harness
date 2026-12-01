# Execution Plan

## Detailed Analysis
- **Project type**: Brownfield, cross-repo migration (source read-only).
- **Change impact**: New util packages, a new `packages/enterprise/` group, changes to `mcp/mcp-manager`, `boot/plugin-manager`, `telemetry/otel`, repo `scripts/` gates, session events, bilingual docs.
- **Risk**: High for U3, U6, U7, U8, U9 (security-relevant, durable formats). Medium for the rest.
- **Rollback**: Every unit is additive and loaded by explicit profile/bundle rows; no commits are made, so `git status` shows the full change set.

## Stage decisions
| Stage | Decision | Reason |
|---|---|---|
| Workspace Detection | Done | Brownfield |
| Reverse Engineering | Done, approved | 10 artifacts |
| Requirements Analysis | Done | Standard depth, answers delegated by user |
| User Stories | SKIP | Developer-facing framework change; no end-user personas, acceptance is gate-based (Success Criteria in requirements.md) |
| Workflow Planning | This file | |
| Application Design | EXECUTE (done) | New capability seams and packages |
| Units Generation | EXECUTE (done) | 12 units in 5 waves |
| Functional Design (per unit) | EXECUTE for U3, U6, U7, U8, U9; SKIP for U1, U2, U4, U5, U10, U11, U12 | New business rules and data models only in the first set |
| NFR Requirements and NFR Design | SKIP as separate stages | NFRs are fixed by repo rules (requirements.md NFR-1..9); recorded inside each unit's code plan |
| Infrastructure Design | SKIP | No cloud or deployment infrastructure |
| Code Generation | EXECUTE per unit | |
| Build and Test | EXECUTE after each wave | Blocked until Node >=24.22.3 and pnpm 11.28.5 are available |
| Operations | Placeholder | |

## Workflow visualization
```mermaid
flowchart TD
    W1["Wave 1 Foundations U1 U2 U11"]
    W2["Wave 2 Seams U3 U4 U5"]
    W3["Wave 3 Governance U6 U7 U8"]
    W4["Wave 4 Integrity U9 U10"]
    W5["Wave 5 Leaf plugins U12"]
    BT["Build and Test per wave"]
    W1 --> W2
    W2 --> W3
    W3 --> W4
    W4 --> W5
    W1 -.-> BT
    W2 -.-> BT
    W3 -.-> BT
    W4 -.-> BT
    W5 --> BT
```

Text alternative: Wave 1 (U1, U2, U11) precedes Wave 2 (U3, U4, U5), then Wave 3 (U6, U7, U8), Wave 4 (U9, U10), Wave 5 (U12). Build and Test runs after each wave.

## Success criteria
See `requirements/requirements.md`. Each unit's definition of done: code, tests at per-file 100% coverage, bilingual README, notices, profile/bundle wiring, gates green (once the toolchain exists).
