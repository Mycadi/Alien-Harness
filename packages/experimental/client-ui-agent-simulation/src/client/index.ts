/**
 * Agent-simulation surfaces, browser half: a composer control switching the current Session's identity through the
 * host `/agent-simulation` command, and the default identity for later Sessions on the plugin's own bundle page.
 * The `agentSimulation` projection key and the process catalog decide availability; both surfaces disappear when
 * the host plugin is not composed.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-api-remotes/client'
import type { SessionFace } from '@deepseek-ai/dsh-api-session-controller/client'
import agentSimulationRemote from '@deepseek-ai/dsh-agent-simulation/remote'
// Direct dependency: catalog settlements are fenced by the actual connection generation.
import type {} from '@deepseek-ai/dsh-client-connection/client'
// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: the conversation-owned input slots and the session projection hook.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
// Type-only: the bundle details slot this package seats its settings section on.
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
// Type-only: pulls ctx.remote and ctx.configForms into this program.
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import { AgentSimulationSelect, type AgentSimulationSelectInjected } from './AgentSimulationSelect.tsx'
import { AgentSimulationSettings, type AgentSimulationSettingsInjected } from './AgentSimulationSettings.tsx'
import { AgentSimulationCatalogDirectory } from './catalog.ts'
import { de, en, es, fr, ja, NS, pt, ru, zh } from './locales.ts'
import { AGENT_SIMULATION_SETTINGS_NS, AgentSimulationSettingsController } from './settings-store.ts'

export type { AgentSimulationCatalogState } from './catalog.ts'
export type { AgentSimulationSelectInjected, AgentSimulationSelectProps } from './AgentSimulationSelect.tsx'
export type { AgentSimulationSettingsInjected, AgentSimulationSettingsProps } from './AgentSimulationSettings.tsx'
export type { AgentSimulationDefaultOption, AgentSimulationSettingsState } from './settings-store.ts'

/** Package whose bundle details carry the default-identity section. */
const BUNDLE = '@deepseek-ai/dsh-agent-simulation-bundle'

/** Required services (cordis fiber inject). */
export const inject = ['remote', 'sessions', 'slots', 'locale', 'configForms']

/**
 * Mount this experimental namespace without adding it to stable API Remotes.
 * @param ctx - client root context.
 * @returns disposer withdrawing both surfaces before the Remote they read.
 */
export async function apply(ctx: Context): Promise<() => Promise<void>> {
  const disposeRemote = await ctx.remote.$mount(agentSimulationRemote)
  const ui = ctx.inject(['remote.agentSimulation', 'slots', 'locale', 'sessions', 'configForms'], registerUi)
  try { await ui } catch (error) { await ui.dispose(); await disposeRemote(); throw error }
  return async () => { await ui.dispose(); await disposeRemote() }
}

/**
 * Client plugin body: register the dictionaries, the composer selector, and the bundle settings section.
 * @param ctx - client context carrying the mounted `agentSimulation` Remote.
 */
function registerUi(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'agent-simulation: dictionaries')

  const catalog = new AgentSimulationCatalogDirectory(ctx)
  ctx.effect(() => () => { catalog.dispose() }, 'agent-simulation: process catalog directory')

  const submit = async (sessionId: SessionId, agent: string): Promise<boolean> => {
    const live = ctx.sessions.binding(sessionId)?.session
    if (live === undefined) throw new Error('this session is not materialized yet')
    const result = await live.command(`/agent-simulation ${agent}`)
    if (!result.ok) {
      throw new Error(`agent simulation switch failed: ${result.error.code}: ${result.error.message}`)
    }
    if (!result.value.matched) throw new Error('the host offers no /agent-simulation command')
    return true
  }

  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'agent-simulation',
    order: 0,
    locale: NS,
    inject: (sessionId: SessionId): AgentSimulationSelectInjected => ({
      hooks: { agentSimulationCatalog: catalog.store },
      select: agent => submit(sessionId, agent),
    }),
  }, AgentSimulationSelect))

  // The section exists only where the host serves this plugin's own entry, so a
  // composition without it shows no trace of the setting.
  const form = ctx.configForms.get<{ defaultAgent?: string }>(AGENT_SIMULATION_SETTINGS_NS)
  const controller = new AgentSimulationSettingsController(form, catalog)
  ctx.effect(() => () => { controller.dispose() }, 'agent-simulation: settings directory')
  ctx.effect(() => ctx.configForms.whileServed([AGENT_SIMULATION_SETTINGS_NS], () =>
    ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
      name: 'plugins.bundle.config', key: BUNDLE, locale: NS,
      inject: (): AgentSimulationSettingsInjected => ({
        hooks: { agentSimulation: controller.store },
        load: () => controller.load(),
        select: agent => controller.select(agent),
      }),
    }, AgentSimulationSettings))), 'agent-simulation: bundle settings section')
}

/**
 * Read one session's current agent-simulation projection value.
 * @param session - the Session face the composer rendered, or nothing when the client holds none.
 * @returns the recorded identity's projection, or undefined when the capability is absent.
 */
export function selectionOf(session: SessionFace | undefined): { currentValue: string; recorded: boolean } | undefined {
  return session?.projections.faceOf('agentSimulation').getSnapshot() as { currentValue: string; recorded: boolean } | undefined
}
