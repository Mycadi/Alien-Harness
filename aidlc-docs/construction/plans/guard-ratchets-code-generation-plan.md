# Code Generation Plan: U11 guard ratchets

Requirement FR-11. Repo-level scripts, no package.

## Gap analysis against agnes `tools/guards`
- Secret scan (`secrets.test.ts`): DSH had none. **Ported** as `scripts/secret-scan.ts` + `scripts/verify-secrets.ts`, with a stricter allowlist (exact path, rule, match count, reason; stale or changed entries fail) instead of line numbers. Only vendor-structured rules are kept; the agnes home-path and env-assignment rules are skipped as too noisy for this repo. Wired into `sharedHygieneGates` as `secrets`.
- Protected-branch budget comparison (`protected-allowances.ts`): DSH baselines (`empty-catch`, `no-unknown-casts`, `cordis-root`, `css-selectors`, `doc-budgets`) are checked only against the working tree. **Ported** as `scripts/baseline-ratchet.ts` + `scripts/verify-baseline-ratchet.ts`. Inventories compare by total (a moved file renames its key), ceilings compare per key. Missing base fails closed. Opt-in `pnpm run verify-baseline-ratchet --base <ref>`, not in `run-gates`: this checkout has no remote, so a default gate would fail locally.
- Append-only ledger fence (`ledger-events-writes.test.ts`): bound to the agnes ledger SQL schema. **Deferred to U9** where the DSH session log integrity design decides which statements are forbidden.
- Single-decision-site fence: no matching agnes guard found (`host-business`, `scan-paging`, `function-size` are agnes-structure-specific). **Skipped.**
- File/function size ceilings, UI and CSS guards: agnes-specific or already covered by DSH gates. **Skipped.**

## Steps
- [x] 1. `scripts/secret-scan.ts`, `scripts/verify-secrets.ts`, `scripts/secret-scan.allowlist.json` (2 reviewed fixtures).
- [x] 2. `scripts/baseline-ratchet.ts`, `scripts/verify-baseline-ratchet.ts`.
- [x] 3. `scripts/guard-ratchets.spec.ts` (12 tests, including a temporary git repository for fail-closed, growth and untracked-file cases).
- [x] 4. `package.json` scripts, `secrets` hygiene gate, `run-gates.spec.ts` expected list.
- [x] 5. Fix the one real hit in U1 (`secret-shapes.spec.ts` built a PEM header literally); oxlint, tsc, run-gates spec.
