/** Shell-owned tray hover popup: a quick jump to Sessions that need the user, styled like a chat-app tray notice. */
import { BrowserWindow, ipcMain, screen, type IpcMainEvent, type IpcMainInvokeEvent, type Rectangle } from 'electron'
import type { DesktopInteractionAlertState, DesktopInteractionAlertsState } from '@deepseek-ai/dsh-client-ui-settings-general/types'
import type { DesktopLocale, DesktopMessages } from './locale.ts'

/** Channels available only to the isolated alerts-popup document. */
export const ALERTS_POPUP_IPC = {
  status: 'dsh-alerts-popup:status',
  changed: 'dsh-alerts-popup:changed',
  open: 'dsh-alerts-popup:open',
  dismiss: 'dsh-alerts-popup:dismiss',
  hover: 'dsh-alerts-popup:hover',
  resize: 'dsh-alerts-popup:resize',
} as const

/** Widest popup; longer content is clipped by the document. */
export const ALERTS_POPUP_MAX_WIDTH = 328
/** Narrowest popup, also the width before the document reports its own. */
export const ALERTS_POPUP_MIN_WIDTH = 160
/** Longest Session title shown, in characters; a longer title ends with an ellipsis. */
export const ALERTS_POPUP_TITLE_LIMIT = 10
/** Header height in CSS pixels, matching `alerts-popup.css`. */
export const ALERTS_POPUP_HEADER_HEIGHT = 44
/** One Session row's height in CSS pixels, matching `alerts-popup.css`. */
export const ALERTS_POPUP_ROW_HEIGHT = 52
/** Space kept below the last row so its rounded hover fill is not clipped. */
export const ALERTS_POPUP_PADDING = 8
/** Distance from the tray icon to the popup edge. */
export const ALERTS_POPUP_GAP = 6
/** Grace period for the pointer to travel from the tray icon onto the popup. */
export const ALERTS_POPUP_HIDE_DELAY_MS = 250

/** Shell-selected label for each interaction state; the dot color comes from the same state. */
const STATE_MESSAGES: Readonly<Record<DesktopInteractionAlertState, keyof DesktopMessages>> = {
  completed: 'alertsStateCompleted',
  'waiting-input': 'alertsStateWaitingInput',
  'needs-approval': 'alertsStateNeedsApproval',
  failed: 'alertsStateFailed',
}

/** One row as the isolated document displays it; every string is shell-owned copy or a product title. */
export interface AlertsPopupRow {
  readonly id: string
  readonly title: string
  readonly state: DesktopInteractionAlertState
  readonly label: string
}

/** Content supplied by the main process for this popup revision. */
export interface AlertsPopupView {
  /** Identifies the displayed rows; a click from an older revision is rejected. */
  readonly revision: number
  readonly locale: string
  readonly title: string
  readonly dismissLabel: string
  readonly rows: readonly AlertsPopupRow[]
}

/** The document can only open a row it was shown or dismiss the current set. */
export interface AlertsPopupApi {
  status(): Promise<AlertsPopupView | null>
  open(id: string): Promise<void>
  dismiss(): Promise<void>
  hover(inside: boolean): void
  /** Report the content width in CSS pixels so the window can match it. */
  resize(width: number): void
  subscribe(listener: (view: AlertsPopupView | null) => void): () => void
}

/** Hosts supplied by the Electron shell, replaceable in tests. */
export interface DesktopAlertsPopupOptions {
  /** Bundled isolated preload. */
  readonly preload: string
  readonly locale: () => DesktopLocale
  /** Screen rectangle of the tray icon, or undefined while the icon has no bounds. */
  readonly anchor: () => Rectangle | undefined
  /** Focus the main window and show this Session. */
  readonly openSession: (sessionId: string) => void
  /** Stop the current flashing set; the popup closes on the same action. */
  readonly dismiss: () => void
}

/** Document served by main.ts's protocol.handle shell route, next to its renderer assets. */
export const ALERTS_POPUP_PAGE = 'dsh-app://shell/alerts-popup.html'
const page = ALERTS_POPUP_PAGE

/**
 * @param rowCount - Rows the popup will display.
 * @param width - Content width reported by the document.
 * @returns Window size covering the header, every row, and the bottom padding.
 */
export function alertsPopupSize(rowCount: number, width: number): { width: number; height: number } {
  return { width, height: ALERTS_POPUP_HEADER_HEIGHT + rowCount * ALERTS_POPUP_ROW_HEIGHT + ALERTS_POPUP_PADDING }
}

/**
 * @param title - Session title.
 * @returns The title, or its first {@link ALERTS_POPUP_TITLE_LIMIT} characters followed by "..." when longer.
 */
export function alertsPopupTitle(title: string): string {
  const characters = Array.from(title)
  return characters.length > ALERTS_POPUP_TITLE_LIMIT ? `${characters.slice(0, ALERTS_POPUP_TITLE_LIMIT).join('')}...` : title
}

/**
 * Place the popup above the tray icon, centered on it and inside the display.
 * @param anchor - Tray icon bounds in screen coordinates.
 * @param size - Popup window size.
 * @param workArea - Display area excluding the taskbar.
 * @returns Position that keeps every row visible; a popup without room above opens below the icon.
 */
export function alertsPopupBounds(anchor: Rectangle, size: { width: number; height: number }, workArea: Rectangle): Rectangle {
  const maxX = Math.max(workArea.x, workArea.x + workArea.width - size.width)
  const x = Math.round(Math.min(Math.max(anchor.x + (anchor.width - size.width) / 2, workArea.x), maxX))
  const above = anchor.y - size.height - ALERTS_POPUP_GAP
  const below = anchor.y + anchor.height + ALERTS_POPUP_GAP
  const y = Math.max(workArea.y, Math.min(above >= workArea.y ? above : below, workArea.y + workArea.height - size.height))
  return { x, y, width: size.width, height: size.height }
}

/** One lazily created popup window whose content follows the controller's presentable rows. */
export class DesktopAlertsPopup {
  private window: BrowserWindow | undefined
  private state: DesktopInteractionAlertsState | undefined
  private view: AlertsPopupView | undefined
  private revision = 0
  private shown = false
  private hideTimer: ReturnType<typeof setTimeout> | undefined
  private disposed = false
  private width = ALERTS_POPUP_MIN_WIDTH
  /** Screen rectangle last given to the window. */
  private bounds: Rectangle | undefined
  private readonly onResize = (event: IpcMainEvent, width: unknown): void => {
    if (!this.owns(event) || typeof width !== 'number' || !Number.isFinite(width)) return
    const next = Math.min(ALERTS_POPUP_MAX_WIDTH, Math.max(ALERTS_POPUP_MIN_WIDTH, Math.ceil(width)))
    if (next === this.width) return
    this.width = next
    const window = this.window
    if (window !== undefined && this.shown && this.view !== undefined) this.applyBounds(window, this.view.rows.length)
  }
  private readonly onHover = (event: IpcMainEvent, inside: unknown): void => {
    if (!this.owns(event) || typeof inside !== 'boolean') return
    if (inside) this.cancelHide()
    else this.scheduleHide()
  }

  /** @param options - Preload, locale, tray anchor, and the open and dismiss actions. */
  constructor(private readonly options: DesktopAlertsPopupOptions) {
    ipcMain.handle(ALERTS_POPUP_IPC.status, (event) => { this.owned(event); return this.view ?? null })
    ipcMain.handle(ALERTS_POPUP_IPC.open, (event, id: unknown) => {
      this.owned(event)
      if (typeof id !== 'string' || this.view?.rows.some(row => row.id === id) !== true) {
        throw new Error('desktop alerts: invalid popup row')
      }
      this.hide()
      this.options.openSession(id)
    })
    ipcMain.handle(ALERTS_POPUP_IPC.dismiss, (event) => {
      this.owned(event)
      this.hide()
      this.options.dismiss()
    })
    ipcMain.on(ALERTS_POPUP_IPC.hover, this.onHover)
    ipcMain.on(ALERTS_POPUP_IPC.resize, this.onResize)
  }

  /**
   * Replace the rows the popup lists. Disabled or empty state clears the document without opening the window.
   * @param state - Preference and rows reported by the controller.
   */
  setState(state: DesktopInteractionAlertsState | undefined): void {
    if (this.disposed) return
    if (state === undefined || !state.enabled || state.rows.length === 0) {
      this.state = undefined
      this.view = undefined
      this.hide()
      return
    }
    this.state = state
    this.publish(state)
  }

  /** Rebuild shell copy in the current locale while the rows stay the same. */
  relabel(): void {
    if (this.disposed || this.state === undefined) return
    this.publish(this.state)
  }

  /** Open over the tray icon; the window never takes focus from the product. */
  show(): void {
    this.cancelHide()
    if (this.disposed || this.view === undefined) return
    const window = this.ensureWindow()
    if (window === undefined || !this.applyBounds(window, this.view.rows.length)) return
    this.shown = true
    window.showInactive()
  }

  /** Hide after the pointer had time to move from the tray icon onto the popup. */
  scheduleHide(): void {
    if (this.disposed || !this.shown) return
    this.cancelHide()
    this.hideTimer = setTimeout(() => {
      this.hideTimer = undefined
      // Swapping the tray image while flashing reports leaves although the pointer is still on the icon or the popup.
      if (this.pointerOverPopupOrAnchor()) this.scheduleHide()
      else this.hide()
    }, ALERTS_POPUP_HIDE_DELAY_MS)
  }

  /** Hide immediately; the rows stay available for the next hover. */
  hide(): void {
    this.cancelHide()
    this.shown = false
    const window = this.window
    if (window !== undefined && !window.isDestroyed()) window.hide()
  }

  /** Destroy the window and detach its private IPC handlers. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.cancelHide()
    const window = this.window
    this.window = undefined
    this.shown = false
    this.view = undefined
    this.state = undefined
    if (window !== undefined && !window.isDestroyed()) window.destroy()
    ipcMain.removeHandler(ALERTS_POPUP_IPC.status)
    ipcMain.removeHandler(ALERTS_POPUP_IPC.open)
    ipcMain.removeHandler(ALERTS_POPUP_IPC.dismiss)
    ipcMain.removeListener(ALERTS_POPUP_IPC.hover, this.onHover)
    ipcMain.removeListener(ALERTS_POPUP_IPC.resize, this.onResize)
  }

  private publish(state: DesktopInteractionAlertsState): void {
    const { id: locale, messages } = this.options.locale()
    const view: AlertsPopupView = {
      revision: ++this.revision,
      locale,
      title: messages.aboutProduct,
      dismissLabel: messages.alertsDismiss,
      rows: state.rows.map(row => ({
        id: row.id,
        title: row.title === '' ? messages.alertsUntitled : alertsPopupTitle(row.title),
        state: row.state,
        label: messages[STATE_MESSAGES[row.state]],
      })),
    }
    this.view = view
    // Create the document ahead of the first hover so it has content when the window appears.
    const window = this.ensureWindow()
    if (window !== undefined) window.webContents.send(ALERTS_POPUP_IPC.changed, view)
    if (window !== undefined && this.shown) this.applyBounds(window, view.rows.length)
  }

  private applyBounds(window: BrowserWindow, rowCount: number): boolean {
    const anchor = this.options.anchor()
    if (anchor === undefined) return false
    this.bounds = alertsPopupBounds(anchor, alertsPopupSize(rowCount, this.width), screen.getDisplayMatching(anchor).workArea)
    window.setBounds(this.bounds)
    return true
  }

  private ensureWindow(): BrowserWindow | undefined {
    if (this.window !== undefined && !this.window.isDestroyed()) return this.window
    try {
      const window = new BrowserWindow({
        ...alertsPopupSize(0, this.width),
        show: false,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        focusable: false,
        hasShadow: false,
        webPreferences: {
          preload: this.options.preload, contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true,
        },
      })
      window.setAlwaysOnTop(true, 'pop-up-menu')
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      window.webContents.on('will-navigate', (event, url) => { if (url !== page) event.preventDefault() })
      window.webContents.on('will-redirect', (event) => { event.preventDefault() })
      window.on('closed', () => {
        if (this.window !== window) return
        this.window = undefined
        this.shown = false
        this.cancelHide()
      })
      void window.loadURL(page).catch((error: unknown) => {
        console.warn('desktop alerts: popup unavailable', error)
        if (!window.isDestroyed()) window.destroy()
      })
      this.window = window
      return window
    } catch (error) {
      console.warn('desktop alerts: popup unavailable', error)
      return undefined
    }
  }

  private pointerOverPopupOrAnchor(): boolean {
    const point = screen.getCursorScreenPoint()
    const within = (box: Rectangle | undefined): boolean =>
      box !== undefined && point.x >= box.x && point.x < box.x + box.width && point.y >= box.y && point.y < box.y + box.height
    return within(this.options.anchor()) || within(this.bounds)
  }

  private cancelHide(): void {
    if (this.hideTimer !== undefined) clearTimeout(this.hideTimer)
    this.hideTimer = undefined
  }

  private owns(event: IpcMainInvokeEvent | IpcMainEvent): boolean {
    const window = this.window
    return window !== undefined && !window.isDestroyed() && event.sender === window.webContents
      && event.senderFrame === window.webContents.mainFrame && event.senderFrame.url === page
  }

  private owned(event: IpcMainInvokeEvent | IpcMainEvent): void {
    if (!this.owns(event)) throw new Error('desktop alerts: rejected unowned popup renderer')
  }
}
