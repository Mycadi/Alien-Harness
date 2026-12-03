/**
 * Windows tray reminder: persisted preference, product-published attention rows, and dismissal.
 * The controller owns no native surface; it decides what the tray and popup should show.
 */
import type {
  DesktopInteractionAlertRow, DesktopInteractionAlertsState,
} from '@deepseek-ai/dsh-client-ui-settings-general/types'
import type { DesktopSettingsField } from './settings-file.ts'

/** Rows the shell keeps; the product publishes at most this many top-level Sessions. */
export const INTERACTION_ALERT_ROW_LIMIT = 8

/** Persisted preference storage, satisfied by {@link DesktopSettingsFile}. */
export interface DesktopInteractionAlertsSettings {
  readInteractionAlerts(): Promise<DesktopSettingsField<boolean>>
  saveInteractionAlerts(enabled: boolean): Promise<void>
}

/** Hosts supplied by the Electron shell, replaceable in tests. */
export interface DesktopInteractionAlertsOptions {
  readonly settings: DesktopInteractionAlertsSettings
  /** Receives each new state after it becomes visible; never called after disposal. */
  readonly change: (state: DesktopInteractionAlertsState) => void
  /** Receives persistence failures; the previous preference stays in effect. */
  readonly report?: (error: unknown) => void
}

/**
 * Rows needing tray attention until the user dismisses the current set.
 * A changed set re-arms attention; dismissing never disables the preference.
 */
export class DesktopInteractionAlerts {
  private enabled = false
  private rows: readonly DesktopInteractionAlertRow[] = []
  private dismissed = ''
  private chosen = false
  private live = true

  /** @param options - Preference storage, state observer, and failure observer. */
  constructor(private readonly options: DesktopInteractionAlertsOptions) {}

  /** @returns Current preference and rows; the reference is new on every change. */
  get state(): DesktopInteractionAlertsState {
    return { enabled: this.enabled, rows: this.rows }
  }

  /** Whether the tray icon should flash: enabled, rows present, and not dismissed. */
  get attention(): boolean {
    return this.enabled && this.rows.length > 0 && this.signature() !== this.dismissed
  }

  /** Whether hovering the tray should open the popup. */
  get presentable(): boolean {
    return this.enabled && this.rows.length > 0
  }

  /**
   * Read the persisted preference once. Absent, invalid, or unreadable settings keep the reminder
   * off until an explicit save; failure is reported without throwing. A choice made while the read
   * was pending stays in effect.
   */
  async load(): Promise<void> {
    let stored: DesktopSettingsField<boolean>
    try {
      stored = await this.options.settings.readInteractionAlerts()
    } catch (error) {
      this.options.report?.(error)
      return
    }
    if (!this.live || this.chosen) return
    const loaded = stored.kind === 'valid' ? stored.value : false
    if (loaded === this.enabled) return
    this.enabled = loaded
    this.dismissed = ''
    this.notify()
  }

  /**
   * Persist an explicit preference. The new value applies immediately; a failed save restores the
   * previous value, reports the failure, and rejects.
   * @param enabled - Explicit user choice.
   * @returns State after a committed save.
   */
  async setEnabled(enabled: boolean): Promise<DesktopInteractionAlertsState> {
    const previous = this.enabled
    if (enabled === previous) return this.state
    const wasChosen = this.chosen
    this.chosen = true
    this.enabled = enabled
    if (enabled) this.dismissed = ''
    this.notify()
    try {
      await this.options.settings.saveInteractionAlerts(enabled)
    } catch (error) {
      if (this.live) {
        this.enabled = previous
        this.chosen = wasChosen
        this.notify()
      }
      this.options.report?.(error)
      throw error
    }
    return this.state
  }

  /**
   * Replace the attention rows supplied by the product.
   * @param rows - Already validated, deduped, and bounded top-level Sessions.
   * @returns Current state after the change.
   */
  publish(rows: readonly DesktopInteractionAlertRow[]): DesktopInteractionAlertsState {
    this.rows = rows.slice(0, INTERACTION_ALERT_ROW_LIMIT)
    // A dismissal covers only the set that was showing; once that set changes or empties, the same
    // Sessions needing attention again are a new event.
    if (this.signature() !== this.dismissed) this.dismissed = ''
    this.notify()
    return this.state
  }

  /** Stop flashing the current rows; any later change to the rows, including emptying them, re-arms attention. */
  dismiss(): DesktopInteractionAlertsState {
    this.dismissed = this.signature()
    this.notify()
    return this.state
  }

  /** Stop observing; no callback runs afterwards. */
  dispose(): void { this.live = false }

  private signature(): string {
    return this.rows.map(row => `${row.id}\u0001${row.state}`).join('\u0000')
  }

  private notify(): void {
    if (this.live) this.options.change(this.state)
  }
}
