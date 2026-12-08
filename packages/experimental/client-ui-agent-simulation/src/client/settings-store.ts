/**
 * Default-identity controller. The descriptor comes from the shared config form of the host plugin's own entry, and
 * the choices from the agent catalog; writes target only `defaultAgent` and fold their answer back into the form.
 */

import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import {
  createSnapshotStore, type SnapshotStore,
} from '@deepseek-ai/dsh-client-store'
import type { AgentSimulationCatalog } from '@deepseek-ai/dsh-agent-simulation/client'
import type { AgentSimulationCatalogDirectory } from './catalog.ts'

/** The host plugin's settings namespace on the wire. */
export const AGENT_SIMULATION_SETTINGS_NS = 'agent-simulation'

/** One selectable default identity. */
export interface AgentSimulationDefaultOption {
  /** Agent id written to the plugin's settings. */
  id: string
  /** Host-supplied label. */
  label: string
}

/** Default-identity snapshot. */
export interface AgentSimulationSettingsState {
  status: 'idle' | 'loading' | 'ready' | 'saving' | 'unavailable' | 'error'
  error: string | null
  writable: boolean
  currentValue: string
  options: readonly AgentSimulationDefaultOption[]
}

/**
 * Resolve the default choices from the plugin's own catalog.
 * @param form - live configuration form of the host plugin's entry.
 * @param catalog - configured agents and the effective default.
 * @returns current choice and labels for the advertised options.
 */
export function agentSimulationDefaultOf(
  form: ConfigForm<{ defaultAgent?: string }>,
  catalog: AgentSimulationCatalog,
): { currentValue: string; options: AgentSimulationDefaultOption[] } {
  const currentValue = form.getSnapshot().value?.defaultAgent ?? catalog.defaultAgent
  const options = catalog.options.map(option => ({ id: option.value, label: option.name }))
  if (!options.some(option => option.id === currentValue)) {
    throw new Error('agent-simulation catalog does not advertise its current default')
  }
  return { currentValue, options }
}

/** Controller deriving the bundle section from the plugin's form and writing the default through it. */
export class AgentSimulationSettingsController {
  /** Section snapshot consumed through a bound selector hook. */
  readonly store: SnapshotStore<AgentSimulationSettingsState> = createSnapshotStore({
    status: 'idle',
    error: null,
    writable: false,
    currentValue: '',
    options: [],
  })

  private following: (() => void) | undefined
  private followingCatalog: (() => void) | undefined
  private saving = false
  private disposed = false

  /**
   * @param form - the host plugin entry's shared form (descriptor and write queue source).
   * @param catalog - configured agent choices and their effective default.
   */
  constructor(
    private readonly form: ConfigForm<{ defaultAgent?: string }>,
    private readonly catalog: Pick<AgentSimulationCatalogDirectory, 'store' | 'load'>,
  ) {}

  /**
   * Begin following the form (idempotent) and reflect its current answer.
   * @returns settlement once the snapshot reflects the form and catalog.
   */
  async load(): Promise<void> {
    if (this.disposed) return
    this.following ??= this.form.subscribe(() => { this.derive() })
    this.followingCatalog ??= this.catalog.store.subscribe(() => { this.derive() })
    this.store.update((state) => {
      state.status = 'loading'
      state.error = null
    })
    try { await this.catalog.load() } catch (error) { this.fail(error); return }
    this.derive()
  }

  /**
   * Persist one agent as the default for Sessions created later. A selection made while one is already saving is
   * ignored — the section's control is disabled during the save, so this only drops programmatic double-submits.
   * @param agent - advertised agent id.
   * @returns nothing; {@link store} carries success or failure.
   */
  async select(agent: string): Promise<void> {
    const state = this.store.getSnapshot()
    if (!state.writable || this.saving) return
    this.saving = true
    this.store.update((draft) => {
      draft.status = 'saving'
      draft.error = null
    })
    let accepted: boolean
    try {
      accepted = await this.form.set('defaultAgent', agent)
    } catch (error) {
      this.saving = false
      this.fail(error)
      return
    }
    // Cleared before the derive below, whose form publication reaches this
    // section's own subscription and is skipped while a save is pending.
    this.saving = false
    if (this.disposed) return
    if (!accepted) {
      this.fail(new Error('the host refused the default identity'))
      return
    }
    this.derive()
  }

  /** Stop following the form; later publishes leave the snapshot alone. */
  dispose(): void {
    this.disposed = true
    this.following?.()
    this.following = undefined
    this.followingCatalog?.()
    this.followingCatalog = undefined
  }

  private derive(): void {
    if (this.disposed || this.saving) return
    const snapshot = this.form.getSnapshot()
    if (snapshot.status === 'unavailable') {
      this.store.update((state) => {
        state.status = 'unavailable'
        state.writable = false
        state.currentValue = ''
        state.options = []
      })
      return
    }
    if (snapshot.status !== 'ready') return
    try {
      const catalog = this.catalog.store.getSnapshot().value
      if (catalog === null) return
      const resolved = agentSimulationDefaultOf(this.form, catalog)
      this.store.update((state) => {
        state.status = 'ready'
        state.error = null
        state.writable = snapshot.writable
        state.currentValue = resolved.currentValue
        state.options = resolved.options
      })
    } catch (error) {
      this.fail(error)
    }
  }

  private fail(error: unknown): void {
    this.store.update((state) => {
      state.status = 'error'
      state.error = error instanceof Error ? error.message : String(error)
    })
  }
}
