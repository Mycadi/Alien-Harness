import { afterEach, expect, it, vi } from 'vitest'
import {
  ALERTS_POPUP_HIDE_DELAY_MS, ALERTS_POPUP_IPC, ALERTS_POPUP_MAX_WIDTH, ALERTS_POPUP_MIN_WIDTH, ALERTS_POPUP_PAGE, DesktopAlertsPopup,
  alertsPopupBounds, alertsPopupSize, alertsPopupTitle,
  type AlertsPopupView,
} from '../src/interaction-alerts-popup.ts'
import { resolveDesktopLocale, type DesktopLocale } from '../src/locale.ts'

const fixture = await vi.hoisted(async () => {
  const { EventEmitter } = await import('node:events')
  const handlers = new Map<string, (...args: unknown[]) => unknown>()
  const listeners = new Map<string, (...args: unknown[]) => void>()
  const windows: FakeWindow[] = []
  const load = { failure: false, construct: false }
  class FakeWindow extends EventEmitter {
    destroyed = false
    readonly webContents = Object.assign(new EventEmitter(), {
      send: vi.fn(),
      mainFrame: { url: 'dsh-app://shell/alerts-popup.html' },
      setWindowOpenHandler: vi.fn<(handler: () => { action: 'deny' }) => void>(),
      loadURL: vi.fn(async (_url: string) => { if (load.failure) throw new Error('load failed') }),
    })
    readonly setAlwaysOnTop = vi.fn()
    readonly setBounds = vi.fn()
    readonly showInactive = vi.fn()
    readonly hide = vi.fn()
    constructor(readonly options: { webPreferences: { preload: string } }) {
      super()
      if (load.construct) throw new Error('window unavailable')
      windows.push(this)
    }
    loadURL(url: string) { return this.webContents.loadURL(url) }
    isDestroyed() { return this.destroyed }
    destroy() { this.destroyed = true; this.emit('closed') }
  }
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 }
  const cursor = { x: 0, y: 0 }
  return { handlers, listeners, windows, load, FakeWindow, workArea, cursor }
})
vi.mock('electron', () => ({
  BrowserWindow: fixture.FakeWindow,
  screen: { getDisplayMatching: () => ({ workArea: fixture.workArea }), getCursorScreenPoint: () => fixture.cursor },
  ipcMain: {
    handle: (name: string, fn: (...args: unknown[]) => unknown) => fixture.handlers.set(name, fn),
    removeHandler: (name: string) => fixture.handlers.delete(name),
    on: (name: string, fn: (...args: unknown[]) => void) => fixture.listeners.set(name, fn),
    removeListener: (name: string) => fixture.listeners.delete(name),
  },
}))

const anchor = { x: 1800, y: 1050, width: 16, height: 16 }
const rows = [
  { id: 's1', title: 'Fix build', state: 'waiting-input' as const },
  { id: 's2', title: '', state: 'failed' as const },
]
let popup: DesktopAlertsPopup | undefined
afterEach(() => {
  popup?.dispose()
  popup = undefined
  vi.useRealTimers()
  fixture.windows.length = 0
  fixture.handlers.clear()
  fixture.listeners.clear()
  fixture.load.failure = false
  fixture.load.construct = false
  vi.restoreAllMocks()
})

function setup(locale: DesktopLocale | (() => DesktopLocale) = resolveDesktopLocale('en'), at: typeof anchor | null = anchor) {
  const openSession = vi.fn()
  const dismiss = vi.fn()
  let current = at
  popup = new DesktopAlertsPopup({
    preload: 'preload-alerts-popup.cjs', openSession, dismiss, anchor: () => current ?? undefined,
    locale: typeof locale === 'function' ? locale : () => locale,
  })
  const event = () => {
    const window = fixture.windows.at(-1)!
    return { sender: window.webContents, senderFrame: window.webContents.mainFrame }
  }
  const invoke = (channel: string, ...args: unknown[]) => fixture.handlers.get(channel)!(event(), ...args)
  const hover = (inside: unknown): void => { fixture.listeners.get(ALERTS_POPUP_IPC.hover)!(event(), inside) }
  const resize = (width: unknown): void => { fixture.listeners.get(ALERTS_POPUP_IPC.resize)!(event(), width) }
  return { openSession, dismiss, invoke, hover, resize, moveAnchor: (next: typeof anchor | null) => { current = next } }
}

it('sizes the window to its rows and keeps it inside the display, centered above the tray icon when possible', () => {
  expect(alertsPopupSize(2, 200)).toEqual({ width: 200, height: 44 + 2 * 52 + 8 })
  const size = alertsPopupSize(2, 200)
  const work = { x: 0, y: 0, width: 1920, height: 1040 }
  expect(alertsPopupBounds({ x: 1000, y: 1010, width: 16, height: 16 }, size, work))
    .toEqual({ x: 1008 - 100, y: 1010 - size.height - 6, width: 200, height: size.height })
  expect(alertsPopupBounds({ x: 1915, y: 1010, width: 16, height: 16 }, size, work).x).toBe(1920 - 200)
  expect(alertsPopupBounds({ x: 0, y: 1010, width: 16, height: 16 }, size, work).x).toBe(0)
  expect(alertsPopupBounds({ x: 100, y: 10, width: 16, height: 16 }, size, work).y).toBe(32)
  expect(alertsPopupBounds({ x: 100, y: 1030, width: 16, height: 16 }, alertsPopupSize(30, 200), work).y).toBe(0)
  expect(alertsPopupBounds({ x: 0, y: 1010, width: 16, height: 16 }, { width: 3000, height: 50 }, work).x).toBe(0)
})

it('shows at most ten characters of a title and ends a longer one with an ellipsis', () => {
  expect(alertsPopupTitle('1234567890')).toBe('1234567890')
  expect(alertsPopupTitle('12345678901')).toBe('1234567890...')
  expect(alertsPopupTitle('询问联网查询能力的会话标题')).toBe('询问联网查询能力的会...')
  expect(alertsPopupTitle('😀'.repeat(11))).toBe(`${'😀'.repeat(10)}...`)
})

it('matches the window width to the document content within the allowed range', () => {
  const f = setup()
  popup!.setState({ enabled: true, rows })
  const window = fixture.windows[0]!
  popup!.show()
  expect(window.setBounds).toHaveBeenLastCalledWith(expect.objectContaining({ width: ALERTS_POPUP_MIN_WIDTH }))
  f.resize(201.2)
  expect(window.setBounds).toHaveBeenLastCalledWith(expect.objectContaining({ width: 202 }))
  f.resize(9999)
  expect(window.setBounds).toHaveBeenLastCalledWith(expect.objectContaining({ width: ALERTS_POPUP_MAX_WIDTH }))
  f.resize(1)
  expect(window.setBounds).toHaveBeenLastCalledWith(expect.objectContaining({ width: ALERTS_POPUP_MIN_WIDTH }))
  const calls = window.setBounds.mock.calls.length
  f.resize(ALERTS_POPUP_MIN_WIDTH)
  f.resize('wide')
  f.resize(Number.NaN)
  expect(window.setBounds).toHaveBeenCalledTimes(calls)
})

it('keeps a reported width for the next open and ignores one reported while hidden or by another frame', () => {
  const f = setup()
  popup!.setState({ enabled: true, rows })
  const window = fixture.windows[0]!
  f.resize(250)
  expect(window.setBounds).not.toHaveBeenCalled()
  popup!.show()
  expect(window.setBounds).toHaveBeenLastCalledWith(expect.objectContaining({ width: 250 }))
  const foreign = { sender: new fixture.FakeWindow({ webPreferences: { preload: '' } }).webContents, senderFrame: window.webContents.mainFrame }
  fixture.listeners.get(ALERTS_POPUP_IPC.resize)!(foreign, 300)
  expect(window.setBounds).toHaveBeenCalledTimes(1)
  popup!.setState(undefined)
  f.resize(300)
  expect(window.setBounds).toHaveBeenCalledTimes(1)
})

it('publishes shell-localized rows and opens only after the pointer reaches the tray icon', () => {
  const f = setup()
  popup!.setState({ enabled: true, rows })
  const window = fixture.windows[0]!
  expect(window.options.webPreferences.preload).toBe('preload-alerts-popup.cjs')
  expect(window.webContents.loadURL).toHaveBeenCalledWith(ALERTS_POPUP_PAGE)
  expect(window.showInactive).not.toHaveBeenCalled()
  const view = f.invoke(ALERTS_POPUP_IPC.status) as AlertsPopupView
  expect(view).toMatchObject({ title: 'Alien Harness', dismissLabel: 'Stop flashing', locale: 'en' })
  expect(view.rows).toEqual([
    { id: 's1', title: 'Fix build', state: 'waiting-input', label: 'Waiting for input' },
    { id: 's2', title: 'Untitled session', state: 'failed', label: 'Failed' },
  ])
  expect(f.invoke(ALERTS_POPUP_IPC.status)).toBe(view)
  expect(window.webContents.send).toHaveBeenLastCalledWith(ALERTS_POPUP_IPC.changed, view)
  popup!.show()
  expect(window.setBounds).toHaveBeenLastCalledWith(expect.objectContaining({
    width: ALERTS_POPUP_MIN_WIDTH, height: alertsPopupSize(2, ALERTS_POPUP_MIN_WIDTH).height,
  }))
  expect(window.showInactive).toHaveBeenCalledOnce()
  expect(window.setAlwaysOnTop).toHaveBeenCalledWith(true, 'pop-up-menu')
})

it('relabels in the current locale with a newer revision', () => {
  let locale = resolveDesktopLocale('en')
  const f = setup(() => locale)
  popup!.relabel()
  expect(fixture.windows).toHaveLength(0)
  popup!.setState({ enabled: true, rows })
  const first = f.invoke(ALERTS_POPUP_IPC.status) as AlertsPopupView
  locale = resolveDesktopLocale('zh-CN')
  popup!.relabel()
  const next = f.invoke(ALERTS_POPUP_IPC.status) as AlertsPopupView
  expect(next.revision).toBeGreaterThan(first.revision)
  expect(next).toMatchObject({ dismissLabel: '取消闪动', locale: 'zh-CN' })
  expect(next.rows[0]!.label).toBe('等待输入')
})

it('hides after a grace period unless the pointer reaches the popup', () => {
  vi.useFakeTimers()
  const f = setup()
  popup!.setState({ enabled: true, rows })
  const window = fixture.windows[0]!
  popup!.scheduleHide()
  expect(vi.getTimerCount()).toBe(0)
  popup!.show()
  popup!.scheduleHide()
  f.hover(true)
  vi.advanceTimersByTime(ALERTS_POPUP_HIDE_DELAY_MS)
  expect(window.hide).not.toHaveBeenCalled()
  f.hover(false)
  f.hover('yes')
  vi.advanceTimersByTime(ALERTS_POPUP_HIDE_DELAY_MS - 1)
  expect(window.hide).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(window.hide).toHaveBeenCalledOnce()
  popup!.show()
  popup!.scheduleHide()
  popup!.show()
  vi.advanceTimersByTime(ALERTS_POPUP_HIDE_DELAY_MS)
  expect(window.hide).toHaveBeenCalledOnce()
})

it('keeps the popup while the pointer is still on the tray icon or on the popup after a spurious leave', () => {
  vi.useFakeTimers()
  const f = setup()
  popup!.setState({ enabled: true, rows })
  const window = fixture.windows[0]!
  popup!.show()
  fixture.cursor.x = anchor.x + 4
  fixture.cursor.y = anchor.y + 4
  popup!.scheduleHide()
  vi.advanceTimersByTime(ALERTS_POPUP_HIDE_DELAY_MS * 3)
  expect(window.hide).not.toHaveBeenCalled()
  const box = window.setBounds.mock.lastCall![0] as { x: number; y: number; width: number; height: number }
  fixture.cursor.x = box.x + box.width / 2
  fixture.cursor.y = box.y + box.height / 2
  vi.advanceTimersByTime(ALERTS_POPUP_HIDE_DELAY_MS * 3)
  expect(window.hide).not.toHaveBeenCalled()
  fixture.cursor.x = box.x - 40
  vi.advanceTimersByTime(ALERTS_POPUP_HIDE_DELAY_MS)
  expect(window.hide).toHaveBeenCalledOnce()
  popup!.show()
  f.moveAnchor(null)
  popup!.scheduleHide()
  vi.advanceTimersByTime(ALERTS_POPUP_HIDE_DELAY_MS)
  expect(window.hide).toHaveBeenCalledTimes(2)
})

it('opens a displayed Session, dismisses the current set, and rejects anything else', () => {
  const f = setup()
  popup!.setState({ enabled: true, rows })
  popup!.show()
  const window = fixture.windows[0]!
  for (const id of ['other', 7, undefined]) expect(() => f.invoke(ALERTS_POPUP_IPC.open, id)).toThrow(/invalid popup row/)
  expect(f.openSession).not.toHaveBeenCalled()
  f.invoke(ALERTS_POPUP_IPC.open, 's2')
  expect(f.openSession).toHaveBeenCalledWith('s2')
  expect(window.hide).toHaveBeenCalledOnce()
  f.invoke(ALERTS_POPUP_IPC.dismiss)
  expect(f.dismiss).toHaveBeenCalledOnce()
  expect(window.hide).toHaveBeenCalledTimes(2)
})

it('ignores IPC from any frame that is not the popup document', () => {
  const f = setup()
  popup!.setState({ enabled: true, rows })
  const window = fixture.windows[0]!
  const foreign = { sender: new fixture.FakeWindow({ webPreferences: { preload: '' } }).webContents, senderFrame: window.webContents.mainFrame }
  const subframe = { sender: window.webContents, senderFrame: { ...window.webContents.mainFrame } }
  const moved = { sender: window.webContents, senderFrame: { url: 'https://example.com' } }
  for (const event of [foreign, subframe, moved]) {
    for (const channel of [ALERTS_POPUP_IPC.status, ALERTS_POPUP_IPC.open, ALERTS_POPUP_IPC.dismiss]) {
      expect(() => fixture.handlers.get(channel)!(event, 's1')).toThrow(/unowned/)
    }
    fixture.listeners.get(ALERTS_POPUP_IPC.hover)!(event, true)
  }
  expect(f.dismiss).not.toHaveBeenCalled()
  expect(f.openSession).not.toHaveBeenCalled()
})

it('clears the popup when the reminder is off or has no rows', () => {
  const f = setup()
  popup!.setState({ enabled: true, rows })
  popup!.show()
  const window = fixture.windows[0]!
  popup!.setState({ enabled: true, rows: [] })
  expect(f.invoke(ALERTS_POPUP_IPC.status)).toBeNull()
  expect(window.hide).toHaveBeenCalledOnce()
  popup!.show()
  expect(window.showInactive).toHaveBeenCalledOnce()
  popup!.setState({ enabled: false, rows })
  popup!.setState(undefined)
  popup!.relabel()
  expect(f.invoke(ALERTS_POPUP_IPC.status)).toBeNull()
})

it('does not open without tray bounds and repositions while shown', () => {
  const missing = setup(undefined, null)
  popup!.setState({ enabled: true, rows })
  popup!.show()
  expect(fixture.windows[0]!.showInactive).not.toHaveBeenCalled()
  expect(missing.invoke(ALERTS_POPUP_IPC.status)).not.toBeNull()
  popup!.dispose()
  fixture.windows.length = 0

  setup()
  popup!.setState({ enabled: true, rows })
  popup!.show()
  const window = fixture.windows[0]!
  popup!.setState({ enabled: true, rows: rows.slice(0, 1) })
  expect(window.setBounds).toHaveBeenLastCalledWith(expect.objectContaining({ height: alertsPopupSize(1, ALERTS_POPUP_MIN_WIDTH).height }))
})

it('recreates a closed window and survives a failed window or document load', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  fixture.load.construct = true
  setup()
  popup!.setState({ enabled: true, rows })
  popup!.show()
  expect(warn).toHaveBeenCalledWith('desktop alerts: popup unavailable', expect.any(Error))
  expect(fixture.windows).toHaveLength(0)
  fixture.load.construct = false

  fixture.load.failure = true
  popup!.setState({ enabled: true, rows })
  const failed = fixture.windows[0]!
  await vi.waitFor(() => { expect(failed.destroyed).toBe(true) })
  fixture.load.failure = false
  popup!.show()
  const replacement = fixture.windows[1]!
  expect(replacement.showInactive).toHaveBeenCalledOnce()
  replacement.emit('closed')
  failed.emit('closed')
  popup!.setState({ enabled: true, rows })
  expect(fixture.windows).toHaveLength(3)
})

it('tolerates hiding and disposal before any window exists, and a document that closes before its load fails', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  setup()
  popup!.hide()
  popup!.dispose()
  expect(fixture.windows).toHaveLength(0)

  setup()
  fixture.load.failure = true
  popup!.setState({ enabled: true, rows })
  fixture.windows[0]!.emit('closed')
  fixture.windows[0]!.destroyed = true
  await vi.waitFor(() => { expect(fixture.windows[0]!.webContents.loadURL).toHaveBeenCalledOnce() })
  await Promise.resolve()
  expect(fixture.windows[0]!.destroyed).toBe(true)
})

it('denies navigation, redirects, and new windows, and releases its handlers on disposal', () => {
  setup()
  popup!.setState({ enabled: true, rows })
  const contents = fixture.windows[0]!.webContents
  const event = { preventDefault: vi.fn() }
  contents.emit('will-navigate', event, 'https://example.com')
  contents.emit('will-navigate', event, ALERTS_POPUP_PAGE)
  expect(event.preventDefault).toHaveBeenCalledOnce()
  contents.emit('will-redirect', event)
  expect(event.preventDefault).toHaveBeenCalledTimes(2)
  expect(contents.setWindowOpenHandler.mock.calls[0]![0]()).toEqual({ action: 'deny' })
  const window = fixture.windows[0]!
  popup!.dispose()
  popup!.dispose()
  expect(window.destroyed).toBe(true)
  expect(fixture.handlers.size).toBe(0)
  expect(fixture.listeners.size).toBe(0)
  popup!.setState({ enabled: true, rows })
  popup!.relabel()
  popup!.show()
  popup!.scheduleHide()
  expect(fixture.windows).toHaveLength(1)
})
