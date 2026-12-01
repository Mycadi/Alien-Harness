# Reverse Engineering Metadata

| Field | Value |
| --- | --- |
| Analysis Date | `2026-11-30T06:19:00Z` (UTC, from `date -u +%Y-%m-%dT%H:%M:%SZ`) |
| Analyzer | AI-DLC |
| Workspace path | `D:\code\deepseek-harness` |
| Repository version | `0.2.3-alpha.3` (root `package.json`) |
| Total files analyzed | **22,529** source/config/documentation files |

## Count methodology

Total files analyzed = `find . -type f -not -path "*/node_modules/*" -not -path "*/.git/*" \( -name "*.ts" -o -name "*.tsx" -o -name "*.mts" -o -name "*.cts" -o -name "*.js" -o -name "*.mjs" -o -name "*.cjs" -o -name "*.json" -o -name "*.yml" -o -name "*.yaml" -o -name "*.md" -o -name "*.py" \) | wc -l`, executed from the workspace root. This excludes `node_modules/` and `.git/` and counts code, config, and docs files. Supporting figures from the same run: **24,550** total files of any type (excluding `node_modules/` and `.git/`), **3,077** TypeScript files under `packages/*/src/`, and **91** `scripts/verify-*.ts` gate scripts. Counts are a point-in-time snapshot: sibling reverse-engineering agents were writing their artifacts into `aidlc-docs/` concurrently, so a re-run may differ by a few files.

## Scope

READ-ONLY reverse engineering; no repository file was modified except the four deliverables written by this analyzer into `aidlc-docs/inception/reverse-engineering/`. The four files authored here are `code-structure.md`, `api-documentation.md`, `code-quality-assessment.md`, and `reverse-engineering-timestamp.md`. Facts were verified against source with Bash `grep`/`find`, Glob, and Read (the Grep tool is unavailable in this environment); the `codegraph` index is not present in this workspace.

## Artifacts Generated

The inception reverse-engineering set lives in `D:\code\deepseek-harness\aidlc-docs\inception\reverse-engineering\`.

- [x] `business-overview.md` — produced separately by a sibling agent.
- [x] `architecture.md` — produced separately by a sibling agent.
- [x] `code-structure.md` — produced by this analyzer.
- [x] `api-documentation.md` — produced by this analyzer.
- [x] `component-inventory.md` — produced separately by a sibling agent.
- [x] `technology-stack.md` — produced separately by a sibling agent.
- [x] `dependencies.md` — produced separately by a sibling agent.
- [x] `code-quality-assessment.md` — produced by this analyzer.
- [x] `source-agnes-enterprise-inventory.md` — produced separately by a sibling agent (the `@agnes/*` enterprise-feature source inventory; noted here as a companion artifact, not written by this analyzer).
- [x] `reverse-engineering-timestamp.md` — this file, produced by this analyzer.

All nine artifacts above are present in the output directory as of the analysis date. The six companion artifacts (business overview, architecture, component inventory, technology stack, dependencies, and the agnes source inventory) were written by concurrently running agents and were not edited by this analyzer.
