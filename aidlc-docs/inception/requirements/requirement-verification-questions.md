# Requirements Clarification Questions

The user delegated all decisions to the AI recommendations ("按你推荐的做就行了", 2026-11-30). Each `[Answer]:` below was filled with the recommended letter on that authority. The user may override any answer; changed answers trigger a re-plan of the affected units.

## Question 1
How should agnes-harness code be brought into deepseek-harness?

A) Clean-room reimplementation on DSH seams: reuse schemas, contracts, algorithms and test cases; do not copy daemon/Host/Core runtime code

B) Verbatim copy of packages with import rewrites (`@agnes/*` to `@deepseek-ai/dsh-*`)

C) Hybrid: verbatim for zero-coupling files only (for example error-sanitization), reimplementation for everything else

D) Other (please describe after [Answer]: tag below)

**💡 Recommended Answer**: C — The quality assessment found only items 1 to 4 and 11 are free of `@agnes/system-node`, daemon and Host coupling; everything else needs re-implementation, and DSH's gates (Cordis effects, per-file 100% coverage, bilingual docs) reject a raw copy anyway.

[Answer]: C

## Question 2
Which capabilities are in scope?

A) The ranked shortlist of 12 items from `source-agnes-quality-assessment.md` section 3, in dependency order

B) Only waves 1 and 2 (foundations plus seam contracts)

C) Everything in the enterprise inventory, including items on the do-not-migrate list

D) Other (please describe after [Answer]: tag below)

**💡 Recommended Answer**: A — Covers every feature judged well built and not already present in DSH; the do-not-migrate list (superagent, loop-jev, judgment, web-admin code, daemon/Host/Core kernels) is circular, a stub, or would replace DSH's own kernel.

[Answer]: A

## Question 3
The agnes RBAC contract (`authz.json`, `PrincipalsSeam`) ships only an allow-all provider. What should be built?

A) A real principals/authz seam: Service Definition, a local file-backed policy provider, and a Consumer bridge to `api/remote-access`

B) Port the schema only and leave the provider to the user's own enterprise harness

C) Skip

D) Other (please describe after [Answer]: tag below)

**💡 Recommended Answer**: A — You plan to build an enterprise harness on this base; a working seam with a local provider gives a tested extension point, while an IdP-backed provider (SSO/OIDC) remains your own work.

[Answer]: A

## Question 4
Where do new packages live?

A) New package group `packages/enterprise/` for governance seams; `error-sanitization` and JSON-boundary validation go into the existing `util/` group

B) Spread across existing groups (`credentials/`, `guard/`, `telemetry/`, `api/`, `mcp/`, `boot/`)

C) Other (please describe after [Answer]: tag below)

**💡 Recommended Answer**: A — `packages/README.md` allows a new group with its own README and table row; a dedicated group keeps your secondary-development surface in one place and avoids editing unrelated groups.

[Answer]: A

## Question 5
What quality bar applies to migrated code?

A) Full repository gates: strict TypeScript, JSDoc on every export, per-file 100% coverage, bilingual README (en/zh) with i18n yaml, product-package-policy classification, snapshot updates where model- or user-visible

B) Compile and unit tests only

C) Other (please describe after [Answer]: tag below)

**💡 Recommended Answer**: A — `AGENTS.md` makes these requirements for every package; skipping them would fail CI and leave you a harder merge later.

[Answer]: A

## Question 6
How should work be executed and delivered?

A) Autonomous per unit in dependency order; stop and report at the end of each wave; no git commits or pushes without an explicit request

B) Stop for approval after every stage of every unit

C) Other (please describe after [Answer]: tag below)

**💡 Recommended Answer**: A — You asked me to split tasks and develop on my own; wave boundaries are natural review points and commits stay under your control.

[Answer]: A

## Question 7
The local toolchain does not match the repo (Node v22.14.0 vs required ^24.22.3 or >=26.13.1; pnpm 9.15.9 vs 11.28.5; no `node_modules`). How should verification work?

A) You install Node 24.22.3+ and pnpm 11.28.5 (for example via corepack); I write code now and run all gates once the toolchain is ready

B) I download an isolated Node 24 and pnpm into a folder outside the repo and run gates with it

C) Write code only, never run gates

D) Other (please describe after [Answer]: tag below)

**💡 Recommended Answer**: A — Installing runtimes changes your machine, so it is your call; until then code stays unverified, and I will say so in every report.

[Answer]: A
