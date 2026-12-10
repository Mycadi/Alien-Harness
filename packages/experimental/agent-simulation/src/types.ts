/**
 * Pure types of the agent-simulation domain: the ONE home of the
 * `agentSimulation` projection-key declaration plus its payload types, free of
 * this package's host-side value imports (cordis, schemastery). Two namespace
 * projections serve it — the package root re-export for host consumers,
 * `./client` (the browser half-entry's re-export) for client aggregates — with
 * zero content duplication.
 *
 * @module @deepseek-ai/dsh-agent-simulation/types
 */

import type { SessionId } from '@deepseek-ai/dsh-session/types'

/**
 * Coding agents whose provider-request identity a user may select in place of
 * the harness's own. `none` keeps the harness identity.
 */
export const SIMULATED_AGENTS = ['none', 'workbuddy', 'doubao-work', 'trae', 'kiro', 'claude-code', 'codex', 'opencode'] as const

/** Selected simulated agent id; `none` sends the harness's own identity. */
export type SimulatedAgent = typeof SIMULATED_AGENTS[number]

/** One selectable agent as a client renders it. */
export interface SimulatedAgentOption {
  /** Stable option value: one of {@link SIMULATED_AGENTS}. */
  value: SimulatedAgent
  /** The display label. */
  name: string
}

/**
 * Process-level agent catalog. It changes with live configuration and is
 * deliberately separate from Session history.
 */
export interface AgentSimulationCatalog {
  /** Every selectable agent, in declaration order. */
  options: SimulatedAgentOption[]
  /** Identity a Session that recorded no selection presents. */
  defaultAgent: SimulatedAgent
}

/** Whole `agentSimulation` Session projection: current durable selection only. */
export interface AgentSimulationSelection {
  /** The effective current value: one of {@link SIMULATED_AGENTS}. */
  currentValue: SimulatedAgent
  /** Whether the Session recorded a selection; false while it still follows the configured default. */
  recorded: boolean
}

/**
 * Request of the `agentSimulation.set` Remote: switch one live Session to
 * another agent identity. The call's `session` resource is the Session named
 * here, so the Gateway decides access before any identity is written.
 */
export interface AgentSimulationSetRequest {
  /** Live Session whose identity the switch writes. */
  readonly sessionId: SessionId
  /** Agent id to switch to; an unknown id refuses the call without writing. */
  readonly agent: string
}

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    /**
     * The session's current simulated agent identity, folded from
     * `agent-simulation/selected` over the configured default. Key absence
     * means no agent-simulation plugin is composed — clients hide the control.
     */
    agentSimulation: AgentSimulationSelection
  }
}
