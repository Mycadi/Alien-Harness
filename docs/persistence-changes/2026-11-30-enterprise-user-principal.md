---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-11-30-enterprise-user-principal

English | [中文](2026-11-30-enterprise-user-principal.zh.md)

## Summary

Adds the enterprise user principal to the user-rpc message source, and adds the memory and dsh-judgment message sources plus the log-only judgment/request, memory/commit, and plugin-authoring/candidate events.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-11-30-enterprise-user-principal
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-11-24-todo-reminder-source"
    after: "a40100ea728d3b89dfb1cd57745d8075173e3d1e63f2e45e9ad797af832904ef"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-11-24-todo-reminder-source"
    after: "eb3dfe57596b48ca43535f79b7d62a7e0164100e3d9bd611000e7ba8a69d80cd"
    decision: same-version
  - root: "event:judgment/request"
    previous: null
    after: "1db023186e9ea076ce53b8140aa17c9dc560fa4b2e07248106097306db1504f3"
    decision: same-version
  - root: "event:memory/commit"
    previous: null
    after: "e84927ab890a82d18e61ac6e5bec3f0b3f0827f2a4661f7f17fca3c3b3f5b30f"
    decision: same-version
  - root: "event:plugin-authoring/candidate"
    previous: null
    after: "9a6d1f3b8e3de1f08690867df6e6c62394346e46a02e4089a0e40b695ad47d99"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-11-24-todo-reminder-source"
    after: "281d8f72c0c89a5c09de4ae31414a674417ecd6c85ceba015068f1059edcba1a"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-11-24-todo-reminder-source"
    after: "056c59a2572552b91dd03bd2a79553a97026c8fb2c782c8a22a9834d17b5224d"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

The user principal is written only for a prompt that a Peer authenticated as an enterprise user submits; owner prompts still omit it, and no package here yet supplies a user authenticator, so existing logs and writer paths are unchanged. The memory and dsh-judgment sources are written only when the opt-in memory-file mode is on or the judgment stop use steers a turn; both are off by default. The three new events are log-only and never enter the model surface or derived history. Readers treat message sources as an extensible union keyed by kind and branch on it only behind kind checks, so an older reader that does not know a new kind leaves the source unused and replays the message text; an unknown log-only event is skipped as an ignorable record.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/enterprise packages/session/judgment packages/context/memory-file packages/boot/plugin-authoring: the suites pass with 100% coverage, including the principal-reading Remote access policy, the stop steer message source, the memory note source, and each log-only event write.

<a id="dev-note"></a>
## Dev Note

None.
