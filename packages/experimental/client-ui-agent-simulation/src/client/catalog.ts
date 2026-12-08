/** Identity-stable process agent catalog shared by both agent-simulation surfaces. */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { AgentSimulationCatalog } from '@deepseek-ai/dsh-agent-simulation/client'
// Type-only: pulls the `agentSimulation` Remote namespace and the forwarded-event key face into this program.
import type {} from '@deepseek-ai/dsh-agent-simulation/remote'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-settings/types'
import { AGENT_SIMULATION_SETTINGS_NS } from './settings-store.ts'

/** Observable complete catalog for the current Host generation. */
export interface AgentSimulationCatalogState {
  /** Last complete catalog for this generation, or null before one succeeds. */
  value: AgentSimulationCatalog | null
}

/**
 * One latest-result-wins catalog reader for the whole browser process. The
 * catalog changes with live configuration, so a connection-generation change
 * and a Host settings update of this plugin's own entry are its invalidations:
 * the agent catalog publishes no change event of its own.
 */
export class AgentSimulationCatalogDirectory {
  /** Complete snapshot consumed by both the composer selector and the bundle setting. */
  readonly store: SnapshotStore<AgentSimulationCatalogState> = createSnapshotStore({
    value: null,
  })

  private readonly connection: ConnectionHandle
  private readonly stopGeneration: () => void
  private readonly stopSettings: () => void
  private generationId: number | undefined
  private initialized = false
  private epoch = 0
  private pending: Promise<void> | undefined
  private failure = new Error('agent-simulation catalog has no complete value')
  private disposed = false

  /**
   * Subscribe to the connection generation and to this plugin's own settings
   * entry before the first read, closing the install/read race.
   * @param ctx - root Client context carrying Remote and Connection.
   */
  constructor(private readonly ctx: ClientContext) {
    this.connection = ctx.get('connection') as ConnectionHandle
    this.stopGeneration = this.connection.generation.subscribe(() => {
      this.syncGeneration()
    })
    this.stopSettings = ctx.remote.$on('settings/document-updated', (ns) => {
      if (ns === AGENT_SIMULATION_SETTINGS_NS) this.refresh()
    })
    this.syncGeneration()
  }

  /**
   * Resolve a complete current-generation catalog for an imperative read.
   * An active refresh settles before a retained value can be reused.
   * @returns The active Host generation's complete agent catalog.
   */
  async load(): Promise<AgentSimulationCatalog> {
    if (this.pending === undefined && this.store.getSnapshot().value === null) this.refresh()
    while (!this.disposed) {
      const generationId = this.connection.generation.getSnapshot()?.id
      if (generationId === undefined) {
        throw new Error('agent-simulation catalog has no active Host connection')
      }
      if (generationId !== this.generationId) this.syncGeneration()
      const pending = this.pending
      if (pending !== undefined) {
        await pending
        continue
      }
      const state = this.store.getSnapshot()
      if (state.value !== null) return state.value
      throw this.failure
    }
    throw new Error('agent-simulation catalog directory is disposed')
  }

  /** Force a fresh complete read for the active connection generation. */
  refresh(): void {
    if (this.disposed) return
    const generationId = this.connection.generation.getSnapshot()?.id
    if (generationId === undefined) return
    if (generationId !== this.generationId) {
      this.syncGeneration()
      return
    }
    this.startRead(generationId)
  }

  /** Stop subscriptions and revoke every late settlement's write access. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    ++this.epoch
    this.pending = undefined
    this.stopGeneration()
    this.stopSettings()
  }

  /** Observe generation loss/replacement and hard-clear the old Host value. */
  private syncGeneration(): void {
    if (this.disposed) return
    const generationId = this.connection.generation.getSnapshot()?.id
    if (this.initialized && generationId === this.generationId) return
    this.initialized = true
    this.generationId = generationId
    ++this.epoch
    this.pending = undefined
    this.failure = new Error('agent-simulation catalog has no complete value')
    this.store.set({ value: null })
    if (generationId !== undefined) this.startRead(generationId)
  }

  /** Start one independent read; the newest epoch in the same generation wins. */
  private startRead(generationId: number): void {
    const epoch = ++this.epoch
    this.failure = new Error('agent-simulation catalog has no complete value')
    const operation = this.ctx.remote.agentSimulation.catalog()
      .then((result) => {
        if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
        if (!this.accepts(epoch, generationId)) return
        this.store.set({ value: result.value })
      })
      .catch((error: unknown) => {
        if (!this.accepts(epoch, generationId)) return
        this.failure = error instanceof Error ? error : new Error(String(error))
        this.store.set({ value: null })
      })
      .finally(() => {
        if (this.pending === operation) this.pending = undefined
      })
    this.pending = operation
  }

  /** Fence by disposal, refresh epoch, and the actual Connection generation. */
  private accepts(epoch: number, generationId: number): boolean {
    return !this.disposed
      && epoch === this.epoch
      && generationId === this.generationId
      && this.connection.generation.getSnapshot()?.id === generationId
  }
}
