/** The default-identity section follows the plugin's own form, writes only `defaultAgent`, and stops on disposal. */

import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { stubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import type { AgentSimulationCatalog } from '@deepseek-ai/dsh-agent-simulation/client'
import { expect, it, vi } from 'vitest'
import { AgentSimulationSettingsController, agentSimulationDefaultOf } from '../src/client/settings-store.ts'

const CATALOG: AgentSimulationCatalog = {
  options: [{ value: 'none', name: 'None' }, { value: 'kiro', name: 'Kiro' }],
  defaultAgent: 'none',
}

/** A catalog directory stand-in holding one complete catalog. */
function catalogOf(value: AgentSimulationCatalog | null = CATALOG) {
  const store = createSnapshotStore({ value })
  return { store, load: vi.fn(async () => { if (value === null) throw new Error('no catalog'); return value }) }
}

function ready(form: ReturnType<typeof stubConfigForm<{ defaultAgent?: string }>>, defaultAgent?: string) {
  form.publish({ status: 'ready', writable: true, value: defaultAgent === undefined ? {} : { defaultAgent } })
}

it('derives the current choice and labels from the plugin form and catalog', () => {
  const form = stubConfigForm<{ defaultAgent?: string }>()
  ready(form, 'kiro')
  expect(agentSimulationDefaultOf(form.scope, CATALOG)).toEqual({
    currentValue: 'kiro',
    options: [{ id: 'none', label: 'None' }, { id: 'kiro', label: 'Kiro' }],
  })
  ready(form)
  expect(agentSimulationDefaultOf(form.scope, CATALOG).currentValue).toBe('none')
})

it('refuses a catalog that does not advertise the form value', () => {
  const form = stubConfigForm<{ defaultAgent?: string }>()
  ready(form, 'opencode')
  expect(() => agentSimulationDefaultOf(form.scope, CATALOG)).toThrow('does not advertise its current default')
})

it('publishes the ready snapshot once the form and catalog agree', async () => {
  const form = stubConfigForm<{ defaultAgent?: string }>(), catalog = catalogOf()
  const controller = new AgentSimulationSettingsController(form.scope, catalog)
  ready(form, 'kiro')
  await controller.load()
  expect(controller.store.getSnapshot()).toEqual({
    status: 'ready', error: null, writable: true, currentValue: 'kiro',
    options: [{ id: 'none', label: 'None' }, { id: 'kiro', label: 'Kiro' }],
  })
  controller.dispose()
})

it('reports an unavailable section while the Host does not serve the entry', async () => {
  const form = stubConfigForm<{ defaultAgent?: string }>(), catalog = catalogOf()
  const controller = new AgentSimulationSettingsController(form.scope, catalog)
  form.publish({ status: 'unavailable' })
  await controller.load()
  expect(controller.store.getSnapshot()).toMatchObject({ status: 'unavailable', writable: false, options: [] })
  controller.dispose()
})

it('writes only defaultAgent and reflects the Host acceptance', async () => {
  const form = stubConfigForm<{ defaultAgent?: string }>(), catalog = catalogOf()
  const controller = new AgentSimulationSettingsController(form.scope, catalog)
  ready(form)
  await controller.load()
  form.set.mockImplementation(() => { form.publish({ value: { defaultAgent: 'kiro' } }); return Promise.resolve(true) })
  await controller.select('kiro')
  expect(form.set).toHaveBeenCalledExactlyOnceWith('defaultAgent', 'kiro')
  expect(controller.store.getSnapshot()).toMatchObject({ status: 'ready', currentValue: 'kiro' })
  controller.dispose()
})

it('reports a refused write and a failed catalog read', async () => {
  const form = stubConfigForm<{ defaultAgent?: string }>(), catalog = catalogOf()
  const controller = new AgentSimulationSettingsController(form.scope, catalog)
  ready(form)
  await controller.load()
  form.set.mockResolvedValueOnce(false)
  await controller.select('kiro')
  expect(controller.store.getSnapshot()).toMatchObject({ status: 'error', error: 'the host refused the default identity' })
  controller.dispose()

  const broken = catalogOf(null)
  const failing = new AgentSimulationSettingsController(stubConfigForm<{ defaultAgent?: string }>().scope, broken)
  await failing.load()
  expect(failing.store.getSnapshot()).toMatchObject({ status: 'error', error: 'no catalog' })
  failing.dispose()
})

it('ignores a selection while the Host refuses writes or one is already saving', async () => {
  const form = stubConfigForm<{ defaultAgent?: string }>(), catalog = catalogOf()
  const controller = new AgentSimulationSettingsController(form.scope, catalog)
  ready(form)
  await controller.load()
  form.publish({ writable: false })
  await controller.select('kiro')
  expect(form.set).not.toHaveBeenCalled()

  form.publish({ writable: true })
  let accept: ((accepted: boolean) => void) | undefined
  form.set.mockImplementationOnce(() => new Promise<boolean>((resolve) => { accept = resolve }))
  const first = controller.select('kiro')
  await controller.select('none')
  expect(form.set).toHaveBeenCalledTimes(1)
  accept?.(true)
  await first
  controller.dispose()
})

it('stops following the form once disposed', async () => {
  const form = stubConfigForm<{ defaultAgent?: string }>(), catalog = catalogOf()
  const controller = new AgentSimulationSettingsController(form.scope, catalog)
  ready(form)
  await controller.load()
  const before = controller.store.getSnapshot()
  controller.dispose()
  expect(form.listenerCount()).toBe(0)
  ready(form, 'kiro')
  expect(controller.store.getSnapshot()).toBe(before)
  await controller.load()
  expect(controller.store.getSnapshot()).toBe(before)
})
