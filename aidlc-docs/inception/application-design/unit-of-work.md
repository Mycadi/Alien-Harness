# Units of Work

User Stories were skipped (see execution-plan.md), so there is no story map. Each unit is traced to requirements instead.

| Unit | Wave | Requirement | Deliverable | Functional Design | Risk |
|---|---|---|---|---|---|
| U1 error-sanitization | 1 | FR-1 | `packages/util/error-sanitization` | skip | Low |
| U2 json-boundary | 1 | FR-2 | `packages/util/json-boundary` | skip | Low |
| U11 guard ratchets | 1 | FR-11 | `scripts/verify-*.ts` plus tests, wired into `run-gates` | skip | Medium |
| U3 principals seam | 2 | FR-3 | `enterprise/principals`, `principals-local`, `principals-remote-access` and the group README | execute | High |
| U4 observability delta | 2 | FR-4 | Gap analysis, then `enterprise/observability-export` or a patch to `telemetry/otel` | skip | Medium |
| U5 deployment-policy | 2 | FR-5 | `enterprise/deployment-policy` | skip | Medium |
| U6 resource-governance | 3 | FR-6 | `enterprise/resource-governance` plus `mcp-manager` and skill hooks | execute | High |
| U7 governance-store | 3 | FR-7 | `enterprise/governance-store` | execute | High |
| U8 package-signing | 3 | FR-8 | `enterprise/package-signing` over `boot/plugin-manager` | execute | High |
| U9 session-integrity | 4 | FR-9 | `enterprise/session-integrity` | execute | High |
| U10 process-hardening | 4 | FR-10 | Gap analysis vs `subprocess`/`sandbox`, then delta | skip | Medium |
| U12 leaf extensions | 5 | FR-12 | One gap analysis per extension; port only what DSH lacks | skip | Medium |

## Dependencies
```mermaid
flowchart LR
    U1["U1 error-sanitization"]
    U2["U2 json-boundary"]
    U11["U11 guard ratchets"]
    U3["U3 principals"]
    U4["U4 observability"]
    U5["U5 deployment-policy"]
    U6["U6 resource-governance"]
    U7["U7 governance-store"]
    U8["U8 package-signing"]
    U9["U9 session-integrity"]
    U10["U10 process-hardening"]
    U12["U12 leaf extensions"]
    U2 --> U3
    U1 --> U6
    U2 --> U6
    U3 --> U6
    U6 --> U7
    U7 --> U8
    U5 --> U8
    U1 --> U9
    U1 --> U4
    U3 --> U12
    U7 --> U12
```

Text alternative: U1 and U2 feed U3, U4, U6, U9. U3 feeds U6 and U12. U6 feeds U7. U7 and U5 feed U8. U7 feeds U12. U10 and U11 are independent.

## Per-unit definition of done
Code, per-file 100% coverage, JSDoc on exports, bilingual README plus `README.i18n.yaml`, `packages/README.md` row where needed, product-package-policy classification, profile/bundle wiring, third-party notice entry for any verbatim file, audit entry, gates run once the toolchain exists.
