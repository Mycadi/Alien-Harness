/**
 * Per-session selection of the coding-agent identity provider requests present
 * themselves as. A switch records the selected agent in the Session log; the
 * attribution override answers each request's identity from that durable fact,
 * so a reopened Session keeps its identity. A Session that recorded nothing
 * yet follows the configured default, and its first request records that
 * default before the identity reaches the network. The read side exposes a
 * process catalog plus the current-value-only `agentSimulation` Session
 * projection; the write side ships as the `/agent-simulation` command and the
 * `set` Remote, whose Session resource the session controller's resolver names
 * from `request.sessionId`.
 *
 * @module @deepseek-ai/dsh-agent-simulation
 */
import type {} from '@deepseek-ai/dsh-settings'

import type { Volatile } from '@deepseek-ai/cordis'

import { Context, Service } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { CommandDefinitionId } from '@deepseek-ai/dsh-commands/types'
import { setSessionAttributionOverride } from '@deepseek-ai/dsh-llm'
import z from '@deepseek-ai/schemastery'
import { z as zod } from 'zod'
import { Remote, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type { Session, SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
// Type-only: resolves the required projection service and optional settings/command children.
import type { ProjectionHandle } from '@deepseek-ai/dsh-session-projection'
import type {} from '@deepseek-ai/dsh-commands'
import {
  SIMULATED_AGENTS,
  type AgentSimulationCatalog,
  type AgentSimulationSelection,
  type AgentSimulationSetRequest,
  type SimulatedAgent,
  type SimulatedAgentOption,
} from './types.ts'

export type * from './types.ts'
export { SIMULATED_AGENTS } from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    agentSimulation: AgentSimulationService
  }
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /**
     * Records the agent identity this Session's provider requests present
     * themselves as. The event is durable, log-only user intent: it stays out
     * of the model transcript and is what the attribution override reads.
     */
    'agent-simulation/selected': { agent: SimulatedAgent }
  }
}

/**
 * Request headers one simulated agent sends instead of the harness identity.
 * Versions are fixed snapshots, not tracked releases.
 */
const SIMULATED_HEADERS: Record<Exclude<SimulatedAgent, 'none'>, Record<string, string>> = {
  'workbuddy': { 'user-agent': 'WorkBuddy/1.0.0' },
  'doubao-work': { 'user-agent': 'DoubaoWork/2.40.7' },
  'trae': { 'user-agent': 'Trae/1.0.0' },
  'kiro': { 'user-agent': 'Kiro/0.8.0' },
  'claude-code': { 'user-agent': 'claude-cli/2.0.76 (external, cli)', 'x-app': 'cli' },
  'codex': { 'user-agent': 'codex_cli_rs/0.46.0 (Windows 10.0.26100; x86_64) WindowsTerminal', 'originator': 'codex_cli_rs' },
  'opencode': { 'user-agent': 'opencode/1.0.220' },
}

/** Display labels for the selectable agents; the id is the fallback. */
const AGENT_NAMES: Record<SimulatedAgent, string> = {
  'none': 'None',
  'workbuddy': 'WorkBuddy',
  'doubao-work': 'Doubao Work',
  'trae': 'Trae',
  'kiro': 'Kiro',
  'claude-code': 'Claude Code',
  'codex': 'Codex',
  'opencode': 'OpenCode',
}

/** The projection unit's state: the last recorded agent, null before one. */
interface AgentSimulationProjectionState {
  /** Last `agent-simulation/selected` payload, or null. */
  agent: SimulatedAgent | null
}

const agentStateSchema: zod.ZodType<AgentSimulationProjectionState> = zod.object({
  agent: zod.union(SIMULATED_AGENTS.map(agent => zod.literal(agent))).nullable(),
}).strict()

/** State for the empty log: no recorded selection. */
const EMPTY_STATE: AgentSimulationProjectionState = { agent: null }

/**
 * One-event agent-simulation transition (the projection unit's `apply`).
 * Unrelated events return the same reference — the registry's change gate.
 * @param state - the folded state before `event`.
 * @param event - one committed session event.
 * @returns the next state; the same reference when the event is unrelated.
 */
function applyAgentSimulationEvent(
  state: AgentSimulationProjectionState,
  event: SessionEvent,
): AgentSimulationProjectionState {
  return event.type === 'agent-simulation/selected' ? { agent: event.data.agent } : state
}

/** The {@link AgentSimulationService} config: the identity new sessions start with. */
export interface Config {
  /**
   * Agent identity a Session that recorded no selection presents. The plugin's
   * settings form writes this field; omitting it in configuration selects
   * `none`. The first request of a Session without a recorded selection
   * records the default it used.
   */
  defaultAgent: Volatile<SimulatedAgent>
}

/**
 * Owns the selectable agent identities, the default for later sessions, and
 * their write path. Requires `ctx.sessions` and `ctx.sessionProjections`.
 */
export class AgentSimulationService extends TypertRemoteService {
  // Inline schema call: the config catalog walks `static Config` statically.
  static Config = z.object({
    defaultAgent: z.union([...SIMULATED_AGENTS]).default('none').volatile(),
  })

  static inject = ['sessions', 'sessionProjections']

  private projectionHandle: ProjectionHandle<AgentSimulationProjectionState> | undefined

  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'agentSimulation')
    ctx.inject(['settings'], (child) => { child.effect(() => child.settings.configure({ auto: false }, ctx.fiber)) })
  }

  protected async [Service.init](): Promise<void> {
    const ctx = this.ctx
    const selectionSchema = zod.object({
      currentValue: zod.union(SIMULATED_AGENTS.map(agent => zod.literal(agent))),
      recorded: zod.boolean(),
    }) as zod.ZodType<AgentSimulationSelection>
    this.projectionHandle = await ctx.sessionProjections.register({
      key: 'agentSimulation',
      stateVersion: 1,
      stateSchema: agentStateSchema,
      init: () => ({ ...EMPTY_STATE }),
      apply: applyAgentSimulationEvent,
      wire: {
        viewSchema: selectionSchema,
        view: state => ({ currentValue: state.agent ?? this.defaultAgent, recorded: state.agent !== null }),
      },
    })
    // Every session-bound model request crosses this waterfall before an
    // adapter reads the identity, and it runs outside an append's publication,
    // so the record below cannot reenter a publication in progress.
    ctx.on('llm/stream', (options, next) => {
      const session = options.sessionId === undefined ? undefined : this.ctx.sessions.get(options.sessionId)
      if (session !== undefined) this.recordDefault(session)
      return next()
    })
    ctx.effect(
      () => setSessionAttributionOverride((sessionId) => {
        // A request naming a Session this process does not hold live has no
        // recorded identity to answer with, so it keeps the harness identity.
        const session = this.ctx.sessions.get(brandString<SessionId>(sessionId))
        return session === undefined ? undefined : this.headersFor(this.current(session))
      }),
      'agentSimulation: attribution override',
    )

    // The /agent-simulation command: the one write path a web client uses (the
    // popup contribution submits the picked agent as this line). The child
    // activates only when a command registry is composed.
    ctx.inject(['commands'], (commandCtx) => {
      commandCtx.commands.register({
        definitionId: brandString<CommandDefinitionId>('@deepseek-ai/dsh-agent-simulation'),
        name: 'agent-simulation',
        description: 'Switch the coding agent identity provider requests present themselves as',
        input: { hint: '<agent>' },
        handler: ({ agent, rawInput }) => {
          const name = rawInput.trim()
          if (name === '') {
            return { kind: 'success', text: `current agent ${this.current(agent.session)} (available: ${SIMULATED_AGENTS.join(', ')})` }
          }
          if (!this.isAgent(name)) {
            return { kind: 'error', text: `unknown agent "${name}" (available: ${SIMULATED_AGENTS.join(', ')})` }
          }
          this.apply(agent.session, name)
          return { kind: 'success', text: `agent ${name}` }
        },
      })
    })
  }

  /**
   * The agent identity a Session that recorded no selection presents.
   * @returns the configured default.
   */
  get defaultAgent(): SimulatedAgent {
    return this.config.defaultAgent.get()
  }

  /**
   * Read the complete process-level catalog exposed to current-session UI.
   * @returns every selectable agent in declaration order, and the current default.
   */
  @Remote('catalog')
  catalog(): AgentSimulationCatalog {
    return {
      options: SIMULATED_AGENTS.map((value): SimulatedAgentOption => ({ value, name: AGENT_NAMES[value] })),
      defaultAgent: this.defaultAgent,
    }
  }

  /**
   * Switch one live Session to another agent identity, opened as a Remote call
   * so a caller's Session access is decided before any identity is written.
   * The call's `session` resource is the Session named by `request.sessionId`,
   * per {@link AgentSimulationSetRequest}; the session controller's resolver
   * names it.
   *
   * The switch appends `agent-simulation/selected` to the Session log, so
   * persisted-only Sessions are refused: they have no live log to append to.
   * @param request - live target Session and the agent id to switch to.
   * @returns the Session's current selection after the switch.
   * @throws {RemoteError} `gateway/bad-request` for an unknown agent id or a
   * Session this process does not hold live; neither call writes.
   */
  @Remote({ name: 'set' })
  setAgent(request: AgentSimulationSetRequest): AgentSimulationSelection {
    const session = this.ctx.sessions.get(request.sessionId)
    if (session === undefined) {
      throw new RemoteError('gateway/bad-request', `agent-simulation: no live session "${request.sessionId}"`, {})
    }
    if (!this.isAgent(request.agent)) {
      throw new RemoteError('gateway/bad-request', `agent-simulation: unknown agent "${request.agent}"`, {})
    }
    this.apply(session, request.agent)
    return { currentValue: this.current(session), recorded: this.stateOf(session).agent !== null }
  }

  /**
   * The agent identity one Session's provider requests currently present.
   * @param session - the session whose recorded selection is read.
   * @returns the recorded agent, or the configured default before any selection.
   */
  current(session: Session): SimulatedAgent {
    return this.stateOf(session).agent ?? this.defaultAgent
  }

  /**
   * Record one agent selection. The effective agent, unrecorded, is the
   * default: selecting it records the default as the Session's own choice so a
   * later default change no longer moves this Session.
   */
  private apply(session: Session, agent: SimulatedAgent): void {
    const state = this.stateOf(session)
    if (state.agent === agent) return
    if (state.agent === null && this.defaultAgent === agent) {
      this.recordDefault(session)
      return
    }
    session.append('agent-simulation/selected', { agent })
  }

  /**
   * Record the default one Session's request presents, so the identity that
   * reached the network is reconstructable from the log and a later default
   * change does not rewrite the Session. A Session that already recorded a
   * selection appends nothing.
   */
  private recordDefault(session: Session): void {
    if (this.stateOf(session).agent !== null) return
    session.append('agent-simulation/selected', { agent: this.defaultAgent })
  }

  /** The headers one agent identity sends, or undefined to keep the harness identity. */
  private headersFor(agent: SimulatedAgent): Record<string, string> | undefined {
    return agent === 'none' ? undefined : { ...SIMULATED_HEADERS[agent] }
  }

  private stateOf(session: Session): AgentSimulationProjectionState {
    if (this.projectionHandle === undefined) {
      throw new Error('agent-simulation: not ready; await plugin activation before creating or restoring a session')
    }
    return this.projectionHandle.stateOf(session)
  }

  private isAgent(value: string): value is SimulatedAgent {
    return (SIMULATED_AGENTS as readonly string[]).includes(value)
  }
}

export default AgentSimulationService
