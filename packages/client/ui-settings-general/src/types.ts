/** Type-only Electron update declarations shared by the settings UI and Desktop compatibility checks. */

/** Classified failure copy selected by the Web locale without exposing raw updater diagnostics. */
export type DesktopUpdateFailureKind =
  | 'configuration'
  | 'check'
  | 'check-network'
  | 'download'
  | 'download-network'
  | 'download-space'
  | 'download-permission'
  | 'download-busy'
  | 'install'
  | 'install-network'
  | 'stop-failed'
  | 'tasks-changed'
  | 'tasks-unavailable'
  | 'fullscreen-timeout'

/** Public semantic preload fields consumed by the settings row. */
export interface DesktopUpdatePresentation {
  readonly phase: 'idle' | 'checking' | 'available' | 'downloading' | 'verifying' | 'installing' | 'ready' | 'error'
  readonly version?: string
  readonly percent?: number
  readonly failure?: DesktopUpdateFailureKind
  readonly configurationError?: DesktopChannelState['error']
}

/** Optional carrier API; it cannot select artifacts or authorize installation. */
export interface DesktopUpdateBridge {
  readonly channels?: DesktopChannelBridge
  status(): Promise<DesktopUpdatePresentation>
  open(): Promise<void>
  subscribe(listener: (state: DesktopUpdatePresentation) => void): () => void
}

/** Shared carrier status for the account row and collapsed sidebar badge. */
export interface DesktopUpdateView {
  readonly presentation?: DesktopUpdatePresentation
  readonly failed: boolean
  readonly opening: boolean
}

/** Shell-owned channel choices exposed through the isolated preload. */
export type DesktopUpdateChannel = 'nightly' | 'stable'

/** Current runtime selection and application status; failure never implies a successful switch. */
export interface DesktopChannelState {
  readonly channel: DesktopUpdateChannel | null
  readonly unlocked: boolean
  readonly changing: boolean
  readonly error?: 'read' | 'format' | 'channel' | 'cleanup'
}

/** Outcome of one UI action; failures are not global updater state. */
export type DesktopChannelChangeResult =
  | { readonly kind: 'applied' | 'unchanged'; readonly state: DesktopChannelState }
  | { readonly kind: 'failed'; readonly state: DesktopChannelState; readonly reason: 'save' | 'format' | 'permission' | 'apply' | 'uncertain' }

/**
 * Interaction states the tray reminder distinguishes by color.
 * `waiting-input` needs a free-text answer, `needs-approval` waits for an explicit decision.
 */
export type DesktopInteractionAlertState = 'completed' | 'waiting-input' | 'needs-approval' | 'failed'

/** One Session awaiting a jump from the tray popup. */
export interface DesktopInteractionAlertRow {
  /** Session identity the shell opens on click. */
  readonly id: string
  /** Top-level Session title shown as the row's first line. */
  readonly title: string
  readonly state: DesktopInteractionAlertState
}

/** Shell-owned reminder preference and the rows it applies to. */
export interface DesktopInteractionAlertsState {
  readonly enabled: boolean
  readonly rows: readonly DesktopInteractionAlertRow[]
}

/** Windows-only tray reminder exposed through the isolated preload. */
export interface DesktopInteractionAlertsBridge {
  /** @returns Current preference and the latest rows the product published. */
  get(): Promise<DesktopInteractionAlertsState>
  /**
   * @param enabled - Explicit user choice to persist in the shell configuration.
   * @returns Resulting preference and the rows it applies to.
   */
  set(enabled: boolean): Promise<DesktopInteractionAlertsState>
  /**
   * Replace the rows the tray reminder covers; the shell dedupes and bounds them.
   * @param rows - Product-derived attention rows, most urgent first.
   */
  publish(rows: readonly DesktopInteractionAlertRow[]): void
  /**
   * @param listener - Receives preference changes made from any Desktop window.
   * @returns Removes this window's subscription.
   */
  subscribe(listener: (state: DesktopInteractionAlertsState) => void): () => void
  /**
   * @param listener - Receives a Session id chosen in the tray popup.
   * @returns Removes this window's subscription.
   */
  onOpenSession(listener: (sessionId: string) => void): () => void
}

/** UI choices persist in the shell configuration, independently of Host settings. */
export interface DesktopChannelBridge {
  /** @returns Current shell selection and application status, without reading disk again. */
  get(): Promise<DesktopChannelState>
  /**
   * @param channel - Explicit user choice to persist and apply.
   * @returns The resulting selection or failure; it does not authorize installation.
   */
  set(channel: DesktopUpdateChannel): Promise<DesktopChannelChangeResult>
  /**
   * @param listener - Receives changes made from any Desktop window.
   * @returns Removes this window's subscription.
   */
  subscribe(listener: (state: DesktopChannelState) => void): () => void
}
