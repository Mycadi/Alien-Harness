# Code Generation Plan: U2 json-boundary

Unit: `packages/util/json-boundary` (`@deepseek-ai/dsh-json-boundary`). Requirement FR-2.

## Gap analysis against agnes `protocol-validation`
- `json-data.ts` (`inspectJsonData`): DSH `util/values` already validates lossless JSON (`isJsonValue`, `snapshotJsonValue`) and is stricter on prototypes. It has no byte or depth limit and reports no reason. **Port the bounded, reason-reporting inspector** on top of `hasPlainPrototype`.
- `safe-image.ts`, `model-images.ts`, `attachments.ts`, `stored-attachments.ts`: DSH `attachment/attachment-local` already enforces byte, pixel and per-side limits with `sharp`. **Skipped.**
- `validate.ts`, `check-plan.ts`: bound to TypeBox; DSH validates with schemastery. **Skipped.**

Differences from agnes: limits are required arguments (no `DEFAULT_*` tunable), reasons are a closed union of codes, `-0` is rejected as lossy, and the walk stops at the byte limit before copying.

## Steps
- [x] 1. `package.json`, `tsconfig.json` (reference `util/values`).
- [x] 2. `src/inspect.ts`: `inspectJsonData`, `JsonDataLimits`, `JsonDataInspection`, `JsonDataRejection`.
- [x] 3. `src/index.ts` re-exports with `@module` JSDoc.
- [x] 4. `tests/inspect.spec.ts` reaching per-file 100% coverage.
- [x] 5. `README.md`, `README.zh.md`, `README.i18n.yaml`.
- [x] 6. Register in `tsconfig.host.json`, `packages/util/README*` rows, `product-package-policy`, `NO_MODEL_EXPERIENCE_SECTION`, `PACKAGE_LIBRARIES`; regenerate path/catalog/graph docs.
- [x] 7. Run typecheck, lint, coverage for the package, doc-sync, hygiene.
