# Code Generation Plan: U8 package-signing

Unit: `packages/enterprise/package-signing` plus a hook in `packages/boot/plugin-manager`. Requirement FR-8.

## Gap analysis against agnes `package-provenance`
- DSH's plugin manager installs bundles with pnpm and had no point where an operator could refuse installed content.
- **Ported**: Ed25519-signed catalog of approved name, version and tree digest; `enforce` and `record` policies; an append-only JSONL decision log; digest that refuses links and special files.
- **Replaced**: agnes's install hook becomes the new serial event `plugin-manager/admit-install`, dispatched by `installBundle` after the compatibility check; a refusal throws and the existing rollback restores `package.json`, the lockfile and `node_modules`.
- **Skipped**: registry attestation (npm provenance, Sigstore), which needs network trust roots outside the operator's catalog.
- **Renamed**: the repository bans the word the agnes package uses, so the package is `package-signing`.

## Steps
- [x] 1. `plugin-manager`: `PluginInstallAdmission` type, `plugin-manager/admit-install` event (`@mode serial`), dispatch in `installBundle`, test for both outcomes, README paragraph.
- [x] 2. `error.ts`, `digest.ts`, `catalog.ts`, `audit.ts`, `index.ts` (Config, load-time validation, listener).
- [x] 3. Tests over temporary directories and real key pairs; 100% per-file coverage (29 tests).
- [x] 4. READMEs (en + zh + i18n), locale files in 8 languages, enterprise and packages group rows.
- [x] 5. Registration: `tsconfig.host.json`, path map, product policy, model-experience list, `gen-cordis-catalog` type page for `PluginInstallAdmission`, generated docs.
- [x] 6. vitest coverage, `pnpm run typecheck`, oxlint, `doc-sync` (only the known symlink EPERM spec fails).

## Notes
- First draft failed `verify-concrete-terms` on the banned word; renamed and regenerated everything.
- The `install` test helper takes `string | null` because `undefined` triggers the default parameter.
- Catalog is re-read on every install so replacing it needs no restart; keys come only from configuration.
