---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-08-agent-simulation-selected

English | [中文](2026-12-08-agent-simulation-selected.zh.md)

## Summary

Adds the agent-simulation/selected Session event, and records the removal of session-log-deepseek/delivery-accepted left unacknowledged when every outbound data channel was deleted.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-08-agent-simulation-selected
baseline: false
changes:
  - root: "event:agent-simulation/selected"
    previous: null
    after: "9dfceb37ca1db2443016581dbfebbe8ba0eab432a91a832a5c3e949f9f6f3104"
    decision: same-version
  - root: "event:session-log-deepseek/delivery-accepted"
    previous: "2026-09-11-initial"
    after: null
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

agent-simulation/selected is a new optional event written only by the experimental agent-simulation plugin. A reader without the plugin never produces it and treats an unknown type as ignorable, so an older reader preserves the record and a newer reader replays it unchanged; its absence changes nothing. session-log-deepseek/delivery-accepted was removed together with the session-log-deepseek package when every outbound data channel was deleted: no producer writes it any more, every released format migration that names it keeps its own disposition entry, and the current format reads an unknown type as ignorable rather than failing.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/experimental/agent-simulation/tests/agent-simulation.spec.ts: 16 tests passed.

<a id="dev-note"></a>
## Dev Note

None.
