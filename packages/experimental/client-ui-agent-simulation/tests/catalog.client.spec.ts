/** The shared agent catalog follows the Connection generation, fences late settlements, and stops on disposal. */

import { Context } from '@deepseek-ai/cordis'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { AgentSimulationCatalog } from '@deepseek-ai/dsh-agent-simulation/client'
import { afterEach, expect, it, vi } from 'vitest'
import { AgentSimulationCatalogDirectory } from '../src/client/catalog.ts'

const CATALOG: AgentSimulationCatalog = {
  options: [{ value: 'none', name: 'None' }, { value: 'kiro', name: 'Kiro' }],
  defaultAgent: 'none',
}

interface Deferred { promise: Promise<unknown>; settle: (value: unknown) => void }

function deferred(): Deferred {
  let settle: (value: unknown) => void = () => {}
  const promise = new Promise<unknown>((resolve) => { settle = resolve })
  return { promise, settle }
}

const mounted: AgentSimulationCatalogDirectory[] = []
afterEach(() => { for (const directory of mounted) directory.dispose(); mounted.length = 0 })

/** A context whose connection generation and `agentSimulation.catalog` Remote the test drives. */
function fixture(answer: () => Promise<unknown>) {
  const ctx = new Context()
  const generation = createSnapshotStore<{ id: number; host: { home: string } } | undefined>({ id: 1, host: { home: '/h' } })
  ctx.provide('connection', { generation } as never)
  const catalog = vi.fn(answer)
  const listeners: ((ns: string) => void)[] = []
  const $on = vi.fn((_event: string, listener: (ns: string) => void) => {
    listeners.push(listener)
    return () => { listeners.splice(listeners.indexOf(listener), 1) }
  })
  ctx.provide('remote', { agentSimulation: { catalog }, $on } as never)
  const directory = new AgentSimulationCatalogDirectory(ctx)
  mounted.push(directory)
  const settingsUpdated = (ns: string): void => { for (const listener of [...listeners]) listener(ns) }
  return { ctx, generation, catalog, directory, settingsUpdated, listeners }
}

const ok = (value: AgentSimulationCatalog) => ({ ok: true, value })

it('publishes the catalog of the generation that opened it', async () => {
  const { directory, catalog } = fixture(async () => ok(CATALOG))
  expect(await directory.load()).toEqual(CATALOG)
  expect(catalog).toHaveBeenCalledOnce()
  expect(directory.store.getSnapshot().value).toEqual(CATALOG)
})

it('reads again and clears the value when the Host generation is replaced', async () => {
  const { directory, generation, catalog } = fixture(async () => ok(CATALOG))
  await directory.load()
  generation.set({ id: 2, host: { home: '/h' } })
  expect(directory.store.getSnapshot().value).toBeNull()
  expect(catalog).toHaveBeenCalledTimes(2)
  await directory.load()
  expect(directory.store.getSnapshot().value).toEqual(CATALOG)
})

it('withholds a settlement from a generation that has been replaced', async () => {
  const stale = deferred(), fresh = deferred()
  let read = 0
  const { directory, generation } = fixture(() => (++read === 1 ? stale.promise : fresh.promise))
  generation.set({ id: 2, host: { home: '/h' } })
  fresh.settle(ok({ ...CATALOG, defaultAgent: 'kiro' }))
  await directory.load()
  stale.settle(ok(CATALOG))
  await Promise.resolve()
  expect(directory.store.getSnapshot().value).toEqual({ ...CATALOG, defaultAgent: 'kiro' })
})

it('reports a Host refusal and keeps no value', async () => {
  const { directory } = fixture(async () => ({ ok: false, error: { code: 'gateway/internal', message: 'refused' } }))
  await expect(directory.load()).rejects.toThrow('gateway/internal: refused')
  expect(directory.store.getSnapshot().value).toBeNull()
})

it('withholds a late answer once the directory is disposed', async () => {
  const late = deferred()
  const { directory } = fixture(() => late.promise)
  const reading = directory.load()
  directory.dispose()
  late.settle(ok(CATALOG))
  await expect(reading).rejects.toThrow('agent-simulation catalog directory is disposed')
  expect(directory.store.getSnapshot().value).toBeNull()
})

it('refuses an imperative read while no Host generation is active', async () => {
  const { directory, generation } = fixture(async () => ok(CATALOG))
  generation.set(undefined)
  await expect(directory.load()).rejects.toThrow('agent-simulation catalog has no active Host connection')
})

it('reads again when its own settings entry changes and ignores other entries', async () => {
  const { directory, catalog, settingsUpdated } = fixture(async () => ok(CATALOG))
  await directory.load()
  settingsUpdated('some-other-plugin')
  expect(catalog).toHaveBeenCalledOnce()
  settingsUpdated('agent-simulation')
  expect(catalog).toHaveBeenCalledTimes(2)
  await directory.load()
})

it('stops following settings updates once disposed', async () => {
  const { directory, listeners } = fixture(async () => ok(CATALOG))
  await directory.load()
  expect(listeners).toHaveLength(1)
  directory.dispose()
  expect(listeners).toHaveLength(0)
})
