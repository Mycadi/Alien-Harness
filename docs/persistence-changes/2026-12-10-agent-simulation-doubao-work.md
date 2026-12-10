---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-10-agent-simulation-doubao-work

English | [中文](2026-12-10-agent-simulation-doubao-work.zh.md)

## Summary

Adds doubao-work to the agent-simulation/selected agent union.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-10-agent-simulation-doubao-work
baseline: false
changes:
  - root: "event:agent-simulation/selected"
    previous: "2026-12-08-agent-simulation-selected"
    after: "0caec63ba317f67a094b954fbc6a095e54e88ab3bb281c4e6f501ae229acfc6e"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

Existing records keep their exact meaning: every previously recorded agent string is still accepted and folded to the same identity. A reader without the agent-simulation plugin never produces the event and preserves an unknown ignorable record untouched. A reader that has the plugin but predates this alternative refuses the unknown value during projection validation instead of misreading it as another identity; the record itself stays intact in the log, and a reader that knows doubao-work reads it unchanged.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/experimental/agent-simulation/tests/agent-simulation.spec.ts: 20 tests passed.

<a id="dev-note"></a>
## Dev Note

None.
