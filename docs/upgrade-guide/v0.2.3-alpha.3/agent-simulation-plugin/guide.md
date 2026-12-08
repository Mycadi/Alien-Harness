---
kind: upgrade-guide
description: "The llm plugin's agentSimulation Config field and the General Settings Agent simulation row are gone; the experimental agent-simulation bundle replaces them with a per-Session identity."
---

# Agent simulation moves into an experimental plugin

English | [中文](guide.zh.md)

## Change

In 0.2.3-alpha.2, the `llm` plugin carried a volatile `agentSimulation` Config field (`none`, `workbuddy`, `trae`, `kiro`, `claude-code`, `codex`, or `opencode`) that replaced the harness `User-Agent` for every request of the process, and Settings, General, Interaction and shortcuts, Agent simulation edited it. Both are gone. `attributionHeaders(identity?, sessionId?)` now takes an optional Session id and consults a reader registered through the new `setSessionAttributionOverride(source)`; with no reader registered, every call keeps the harness identity exactly as before.

The replacement is the experimental `@deepseek-ai/dsh-agent-simulation-bundle`, which is off until it is switched on in **Plugins**. It selects an identity per Session rather than per process, appends the choice to the Session log as `agent-simulation/selected`, and offers the selector in the composer tool row. Its own plugin settings surface holds `defaultAgent`, the identity a Session created later starts with.

Affected: a `cordis.yml` entry, profile patch, or overlay that sets `llm`'s `agentSimulation`, and anyone who selected an identity in General Settings.

## Migration

1. Remove `agentSimulation` from every `llm` row, for example a profile's `$DSH_HOME/profiles/<profile>/cordis.patch.yml` or a custom `cordis.yml`. A row that keeps the key now fails to load, because the Config schema no longer declares it.
2. To keep a process-wide default identity, enable **Agent simulation** in **Plugins** and set the bundle's `defaultAgent` in its plugin details, or add the plugin row to a patch:

   ```yaml
   - insert:
       - id: agent-simulation
         name: '@deepseek-ai/dsh-agent-simulation'
         config: { defaultAgent: kiro }
   ```

3. To keep a per-Session choice, select the identity in the composer selector after the permission selector. An existing Session starts with the default and keeps whatever it records afterwards.
4. Confirm with `dsh --profile <profile> --dump-config` that no `llm` row carries `agentSimulation`, then start a Session and check the composer tool row for the identity selector when the bundle is on.
