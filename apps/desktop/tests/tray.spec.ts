import type { MenuItemConstructorOptions } from 'electron'
import { afterEach, expect, it, vi } from 'vitest'
import { resolveDesktopLocale } from '../src/locale.ts'
import { DesktopTray } from '../src/tray.ts'

const native = await vi.hoisted(async () => {
  const { EventEmitter } = await import('node:events')
  const trays: FakeTray[] = []
  class FakeTray extends EventEmitter {
    readonly setToolTip = vi.fn()
    readonly setContextMenu = vi.fn()
    readonly setImage = vi.fn()
    readonly destroy = vi.fn()
    bounds = { x: 100, y: 1050, width: 16, height: 16 }
    getBounds() { return this.bounds }
    constructor(readonly image: unknown) { super(); trays.push(this) }
  }
  const menus: MenuItemConstructorOptions[][] = []
  const base = {
    path: 'C:/app/resources/tray.ico',
    isEmpty: vi.fn(() => false),
    resize: vi.fn((size: { width: number; height: number }) => ({ ...base, size })),
    toBitmap: vi.fn(() => Buffer.alloc(16 * 16 * 4)),
    getSize: vi.fn(() => ({ width: 16, height: 16 })),
  }
  return {
    trays, FakeTray, menus, base,
    createFromPath: vi.fn(() => base),
    createFromBitmap: vi.fn((bitmap: Buffer, options: { width: number; height: number }) => ({ bitmap, options })),
    buildFromTemplate: vi.fn((template: MenuItemConstructorOptions[]) => { menus.push(template); return { template } }),
  }
})
vi.mock('electron', () => ({
  Tray: native.FakeTray,
  nativeImage: { createFromPath: native.createFromPath, createFromBitmap: native.createFromBitmap },
  Menu: { buildFromTemplate: native.buildFromTemplate },
}))

afterEach(() => { native.trays.length = 0; native.menus.length = 0; vi.clearAllMocks(); vi.useRealTimers() })

function setup(locale = 'en', hover?: { enter: () => void; leave: () => void }) {
  let current = resolveDesktopLocale(locale)
  const open = vi.fn()
  const quit = vi.fn()
  const tray = new DesktopTray({ iconPath: 'C:/app/resources/tray.ico', locale: () => current, open, quit, ...(hover === undefined ? {} : { hover }) })
  return { tray, open, quit, native: native.trays[0]!, setLocale: (next: string) => { current = resolveDesktopLocale(next) } }
}

function labels(menu: MenuItemConstructorOptions[]): (string | undefined)[] {
  return menu.map(item => item.type === 'separator' ? 'separator' : item.label)
}

it('shows the application icon with its name as the tooltip and an Open / Quit menu', () => {
  const f = setup()
  expect(native.createFromPath).toHaveBeenCalledWith('C:/app/resources/tray.ico')
  expect(f.native.image).toBe(native.base)
  expect(f.native.setToolTip).toHaveBeenCalledWith('Alien Harness')
  expect(labels(native.menus[0]!)).toEqual(['Open Alien Harness', 'separator', 'Quit Alien Harness'])
  expect(f.native.setContextMenu).toHaveBeenCalledWith({ template: native.menus[0] })
})

it('sends a click to the click action when one is supplied', () => {
  const click = vi.fn()
  const open = vi.fn()
  new DesktopTray({ iconPath: 'C:/app/resources/tray.ico', locale: () => resolveDesktopLocale('en'), open, quit: vi.fn(), click })
  native.trays[0]!.emit('click')
  expect(click).toHaveBeenCalledOnce()
  expect(open).not.toHaveBeenCalled()
})

it('opens the window on a single click and routes menu entries to the open and quit actions', () => {
  const f = setup()
  f.native.emit('click')
  expect(f.open).toHaveBeenCalledOnce()
  const menu = native.menus[0]!
  ;(menu[0] as { click: () => void }).click()
  ;(menu[2] as { click: () => void }).click()
  expect(f.open).toHaveBeenCalledTimes(2)
  expect(f.quit).toHaveBeenCalledOnce()
})

it('relabels the menu in the current locale and ignores relabel after disposal', () => {
  const f = setup()
  f.setLocale('zh')
  f.tray.relabel()
  expect(labels(native.menus[1]!)).toEqual(['打开 Alien Harness', 'separator', '退出 Alien Harness'])
  f.tray.dispose()
  f.tray.dispose()
  expect(f.native.destroy).toHaveBeenCalledOnce()
  f.tray.relabel()
  expect(native.menus).toHaveLength(2)
})

it('reports pointer entry and exit and exposes the icon bounds', () => {
  const hover = { enter: vi.fn(), leave: vi.fn() }
  const f = setup('en', hover)
  f.native.emit('mouse-enter')
  f.native.emit('mouse-leave')
  expect(hover.enter).toHaveBeenCalledOnce()
  expect(hover.leave).toHaveBeenCalledOnce()
  expect(f.tray.getBounds()).toEqual({ x: 100, y: 1050, width: 16, height: 16 })
  f.tray.dispose()
  expect(f.tray.getBounds()).toBeUndefined()
})

it.each([
  ['an unreadable icon', () => { native.base.isEmpty.mockReturnValueOnce(true) }],
  ['an unexpected bitmap size', () => { native.base.toBitmap.mockReturnValueOnce(Buffer.alloc(4)) }],
  ['a failing bitmap read', () => { native.base.toBitmap.mockImplementationOnce(() => { throw new Error('bitmap unavailable') }) }],
])('keeps the plain icon and never flashes with %s', (_name, prepare) => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  prepare()
  const f = setup()
  f.tray.setAttention(true)
  expect(vi.getTimerCount()).toBe(0)
  expect(f.native.setImage).not.toHaveBeenCalled()
})

it('flashes the icon dot on and off, with no tooltip, until attention stops', () => {
  vi.useFakeTimers()
  const f = setup()
  f.tray.setAttention(true)
  f.tray.setAttention(true)
  expect(vi.getTimerCount()).toBe(1)
  expect(f.native.setImage).toHaveBeenCalledTimes(1)
  const marked: unknown = f.native.setImage.mock.calls[0]![0]
  expect(marked).not.toBe(native.base)
  expect(f.native.setToolTip).toHaveBeenLastCalledWith('')
  vi.advanceTimersByTime(600)
  expect(f.native.setImage).toHaveBeenLastCalledWith(native.base)
  vi.advanceTimersByTime(600)
  expect(f.native.setImage).toHaveBeenLastCalledWith(marked)
  f.tray.relabel()
  expect(f.native.setToolTip).toHaveBeenLastCalledWith('')
  f.tray.setAttention(false)
  expect(f.native.setToolTip).toHaveBeenLastCalledWith('Alien Harness')
  expect(vi.getTimerCount()).toBe(0)
  expect(f.native.setImage).toHaveBeenLastCalledWith(native.base)
  f.tray.setAttention(false)
  f.tray.setAttention(true)
  f.tray.dispose()
  expect(vi.getTimerCount()).toBe(0)
  const calls = f.native.setImage.mock.calls.length
  f.tray.setAttention(false)
  expect(f.native.setImage).toHaveBeenCalledTimes(calls)
})
