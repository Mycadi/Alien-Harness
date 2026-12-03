import { expect, it, vi } from 'vitest'
import { DesktopInteractionAlerts, INTERACTION_ALERT_ROW_LIMIT } from '../src/interaction-alerts.ts'
import type { DesktopSettingsField } from '../src/settings-file.ts'

function setup(stored: DesktopSettingsField<boolean> = { kind: 'absent' }) {
  const save = vi.fn(async (_enabled: boolean) => {})
  const changes: { enabled: boolean; rows: readonly { id: string; title: string; state: string }[] }[] = []
  const report = vi.fn()
  const alerts = new DesktopInteractionAlerts({
    settings: { readInteractionAlerts: async () => stored, saveInteractionAlerts: save },
    change: (state) => { changes.push({ ...state }) },
    report,
  })
  return { alerts, save, changes, report }
}

const rows = [
  { id: 'a', title: 'demo', state: 'waiting-input' as const },
  { id: 'b', title: 'build', state: 'needs-approval' as const },
]

it('stays off for absent, invalid, or unreadable preferences without rewriting storage', async () => {
  for (const stored of [{ kind: 'absent' }, { kind: 'invalid' }, { kind: 'missing' }] as DesktopSettingsField<boolean>[]) {
    const f = setup(stored)
    await f.alerts.load()
    expect(f.alerts.state).toEqual({ enabled: false, rows: [] })
    expect(f.save).not.toHaveBeenCalled()
  }
  const failing = new DesktopInteractionAlerts({
    settings: { readInteractionAlerts: async () => { throw new Error('read failed') }, saveInteractionAlerts: async () => {} },
    change: () => {},
    report: vi.fn(),
  })
  await expect(failing.load()).resolves.toBeUndefined()
  expect(failing.state.enabled).toBe(false)
})

it('turns on from a stored preference and reports it once', async () => {
  const f = setup({ kind: 'valid', value: true })
  await f.alerts.load()
  expect(f.alerts.state).toEqual({ enabled: true, rows: [] })
  expect(f.changes).toEqual([{ enabled: true, rows: [] }])
  expect(f.alerts.attention).toBe(false)
  expect(f.alerts.presentable).toBe(false)
})

it('persists an explicit preference, applying it immediately and reverting a failed save', async () => {
  const f = setup()
  await f.alerts.load()
  await expect(f.alerts.setEnabled(true)).resolves.toEqual({ enabled: true, rows: [] })
  expect(f.save).toHaveBeenCalledWith(true)
  f.save.mockRejectedValueOnce(new Error('write failed'))
  await expect(f.alerts.setEnabled(false)).rejects.toThrow('write failed')
  expect(f.alerts.state.enabled).toBe(true)
  expect(f.report).toHaveBeenCalledOnce()
  // Repeating the current value is a no-op.
  await f.alerts.setEnabled(true)
  expect(f.save).toHaveBeenCalledTimes(2)
})

it('keeps a choice made while the stored preference was still loading, and restores the loaded value after a failed save', async () => {
  const read = Promise.withResolvers<DesktopSettingsField<boolean>>()
  const save = vi.fn(async (_enabled: boolean) => {})
  const alerts = new DesktopInteractionAlerts({
    settings: { readInteractionAlerts: () => read.promise, saveInteractionAlerts: save }, change: () => {},
  })
  const loading = alerts.load()
  await alerts.setEnabled(true)
  read.resolve({ kind: 'absent' })
  await loading
  expect(alerts.state.enabled).toBe(true)

  const failing = new DesktopInteractionAlerts({
    settings: { readInteractionAlerts: async () => ({ kind: 'valid', value: true }), saveInteractionAlerts: async () => { throw new Error('write failed') } },
    change: () => {},
  })
  const pending = failing.setEnabled(true)
  await expect(pending).rejects.toThrow('write failed')
  await failing.load()
  expect(failing.state.enabled).toBe(true)
})

it('ignores a save result that arrives after disposal', async () => {
  const save = Promise.withResolvers<undefined>()
  const change = vi.fn()
  const alerts = new DesktopInteractionAlerts({
    settings: { readInteractionAlerts: async () => ({ kind: 'absent' }), saveInteractionAlerts: () => save.promise }, change,
  })
  const pending = alerts.setEnabled(true)
  const rejected = expect(pending).rejects.toThrow('write failed')
  alerts.dispose()
  change.mockClear()
  save.reject(new Error('write failed'))
  await rejected
  expect(change).not.toHaveBeenCalled()
})

it('flashes only enabled rows, stops after dismissal, and re-arms on a changed set', async () => {
  const f = setup({ kind: 'valid', value: true })
  await f.alerts.load()
  f.alerts.publish(rows)
  expect(f.alerts.attention).toBe(true)
  expect(f.alerts.presentable).toBe(true)
  f.alerts.dismiss()
  expect(f.alerts.attention).toBe(false)
  expect(f.alerts.presentable).toBe(true)
  f.alerts.publish([rows[0]!, { ...rows[1]!, state: 'completed' }])
  expect(f.alerts.attention).toBe(true)
  await f.alerts.setEnabled(false)
  expect(f.alerts.attention).toBe(false)
  expect(f.alerts.presentable).toBe(false)
  expect(f.changes.at(-1)).toEqual({ enabled: false, rows: [rows[0], { ...rows[1], state: 'completed' }] })
})

it('flashes again when the same Sessions need attention after the dismissed set went away', async () => {
  const f = setup()
  await f.alerts.setEnabled(true)
  f.alerts.publish(rows)
  f.alerts.dismiss()
  f.alerts.publish(rows)
  expect(f.alerts.attention).toBe(false)
  f.alerts.publish([])
  f.alerts.publish(rows)
  expect(f.alerts.attention).toBe(true)
})

it('clears a previous dismissal when the user turns alerts back on', async () => {
  const f = setup({ kind: 'valid', value: true })
  await f.alerts.load()
  f.alerts.publish(rows)
  f.alerts.dismiss()
  await f.alerts.setEnabled(false)
  await f.alerts.setEnabled(true)
  expect(f.alerts.attention).toBe(true)
})

it('bounds published rows to the shell limit', () => {
  const f = setup()
  const many = Array.from({ length: INTERACTION_ALERT_ROW_LIMIT + 3 },
    (_, index) => ({ id: String(index), title: `s${String(index)}`, state: 'completed' as const }))
  f.alerts.publish(many)
  expect(f.alerts.state.rows).toHaveLength(INTERACTION_ALERT_ROW_LIMIT)
})

it('stops notifying after disposal', async () => {
  const f = setup({ kind: 'valid', value: true })
  await f.alerts.load()
  f.alerts.dispose()
  const before = f.changes.length
  f.alerts.publish(rows)
  expect(f.changes).toHaveLength(before)
})
