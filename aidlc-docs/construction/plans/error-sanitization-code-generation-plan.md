# Code Generation Plan: U1 error-sanitization

Unit: `packages/util/error-sanitization` (`@deepseek-ai/dsh-error-sanitization`). Requirement FR-1.
Approach (requirements Q1 = C): reimplement from the agnes design rather than copy files, so no Apache-2.0 file is carried into the MIT repo. The design is credited in the README.

## Steps
- [x] 1. `package.json`, `tsconfig.json` (modelled on `util/error`, no runtime dependencies).
- [x] 2. `src/redact.ts`: `redactText`, `redact`, `RedactRules`, `DEFAULT_REDACT_RULES` (secret references, vendor keys, paths, PII, custom rules).
- [x] 3. `src/secret-shapes.ts`: `looksLikeSecret`, `REDACTED_ERROR_MESSAGE`, `isPublicErrorReason`.
- [x] 4. `src/public-failure.ts`: `publicFailureFromUnknown` with a caller-supplied reason allowlist per code (replaces the agnes hard-coded preset reasons).
- [x] 5. `src/index.ts` re-exports with `@module` JSDoc.
- [x] 6. `tests/*.spec.ts` reaching per-file 100% coverage.
- [x] 7. `README.md`, `README.zh.md`, `README.i18n.yaml`.
- [x] 8. Register in `tsconfig.host.json`, `packages/util/README.md` row, `product-package-policy` entry.
- [x] 9. Run typecheck, lint, coverage for the package, doc-sync, hygiene.
