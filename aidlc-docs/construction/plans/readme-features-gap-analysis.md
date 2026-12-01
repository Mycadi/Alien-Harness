# Wave 6 README features: gap analysis and plan

## Question

Which agnes README features were missing after Waves 1-5, and which can DSH host without a second runtime model?

## Findings

| Feature | Status before | Decision |
|---|---|---|
| Sys1 side-model judgment (unexpected stop, title drift) | absent | Build `dsh-judgment` (U13), both uses off by default |
| Memory files | absent | Build `dsh-memory-file` (U14), `mode: off` by default |
| Agent-built plugin candidate, review, publish | absent | Build `dsh-plugin-authoring` (U15), tools off by default |
| Hot upgrade (session-pinned plugin code) | absent | U16: evaluate only |

## Decisions

- Every new behavior is opt-in. A deployment that changes nothing sees no model-visible difference.
- Each package follows the model-visible equals logged rule: stop steers and memory notes carry a message source; judgment, memory commit, and candidate state changes are log-only events.
- Publication always requires a person through `ctx.approval`; tools never expose approve or reject.

## U16 hot upgrade

Agnes pins each session to a plugin generation snapshot and drains old generations after a host upgrade. DSH has no plugin-generation concept (its "generation" is the Session log format version). Adding one needs a generation model in the loader, a Session event recording the pinned generation, reconciliation of unknown outcomes, and expected-output updates in both SDKs. This is a runtime change to a documented extension point, so it is not built without the user's decision.
