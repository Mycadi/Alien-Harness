# Wave 5 Build and Test — U12 leaf extensions

## Units

- **U12 leaf extensions** — gap analysis only, no code delta. All six agnes extensions (`approval-policy`, `privacy`, `hooks-runner`, `fs-checkpoint`, `artifacts-local` GC anchor proof, `history-index` owner refusal) are already covered by owned DSH surfaces, with one recorded deferral (the egress receipt chain, which has no DSH upload path to gate). Plan: `construction/plans/leaf-extensions-gap-analysis.md`.

## Build instructions

- None; no source changed in this wave.

## Unit test instructions

- None; no source changed in this wave. The packages cited in the analysis keep their existing suites.

## Integration test instructions

- None. The cross-principal history-refusal claim in the analysis maps to existing behavior of `session/list`, `session/search`, and `principals-remote-access`, covered by their own tests.

## Performance test instructions

- None.

## Summary of checks run

- Re-verified after the Wave 4 cleanup edits (locale titles only, no logic):
  - `pnpm exec vitest run packages/enterprise/package-signing` — 29/29 pass.
  - `pnpm run verify-translation-pairing` — 1511 pairs consistent.
- Everything else is unchanged from Wave 4 (see `wave-4-build-and-test.md`).

Not run: full `pnpm run build`, `pnpm run hygiene`, `pnpm run test` (whole suite). No source changed in this wave, so those gates' state is unchanged from Wave 4.
