/** Both surfaces register once, share one catalog, and follow Client plugin disposal. */

import { Context } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { stubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import type { StoredEntry } from '@deepseek-ai/dsh-client-ui-slots/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { AgentSimulationCatalog } from '@deepseek-ai/dsh-agent-simulation/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { expect, it, vi } from 'vitest'
import { AgentSimulationSelect, type AgentSimulationSelectInjected } from '../src/client/AgentSimulationSelect.tsx'
import { AgentSimulationSettings, type AgentSimulationSettingsInjected } from '../src/client/AgentSimulationSettings.tsx'
import { apply, inject, selectionOf } from '../src/client/index.ts'
import { apply as hostApply } from '../src/index.ts'

const CATALOG: AgentSimulationCatalog = {
  options: [{ value: 'none', name: 'None' }, { value: 'kiro', name: 'Kiro' }],
  defaultAgent: 'none',
}
const sessionId = 's1' as SessionId

/** A context carrying the two slot declarations, the Remote namespace, and one live Session binding. */
function fixture(command: (line: string) => Promise<unknown>) {
  const ctx = new Context()
  const generation = createSnapshotStore<{ id: number; host: { home: string } } | undefined>({ id: 1, host: { home: '/h' } })
  ctx.provide('connection', { generation } as never)
  const catalog = vi.fn(async () => ({ ok: true, value: CATALOG }))
  const unmount = vi.fn(async () => {})
  // The plugin mounts its own namespace, so the stub answers `$mount` by serving it on the same service.
  const remote: Record<string, unknown> = {}
  const mount = vi.fn(async () => {
    remote.agentSimulation = { catalog }
    ctx.provide('remote.agentSimulation', { catalog } as never)
    return unmount
  })
  remote.$mount = mount
  remote.$on = () => () => {}
  ctx.provide('remote', remote as never)
  const form = stubConfigForm<{ defaultAgent?: string }>()
  const served = new Set<string>()
  const whileServed = vi.fn((_namespaces: readonly string[], register: (served: ReadonlySet<string>) => () => void) => {
    const off = register(served)
    return () => { off() }
  })
  ctx.provide('configForms', { get: () => form.scope, whileServed } as never)
  ctx.provide('sessions', { binding: (id: SessionId) => (id === sessionId ? { session: { command } } : undefined) } as never)
  ctx.provide('locale', new LocaleRuntime(ctx))
  return { ctx, catalog, form, whileServed, mount, unmount }
}

/** Declare the two slot families this plugin registers into. */
function declareSlots(ctx: Context): void {
  ctx.slots.register({ name: 'root', children: {
    'conversation.input.left': { kind: 'list', scope: 'session' },
    'plugins.bundle.config': { kind: 'keyed', scope: 'root' },
  } } as never, () => null)
}

/** The stored registration of one component on a slot, or nothing when it is not registered. */
function entry(ctx: Context, slot: string, component: unknown): StoredEntry | undefined {
  return ctx.slots.entries(slot as Parameters<typeof ctx.slots.entries>[0]).find(candidate => candidate.component === component)
}

/** The selector's business face for one Session, read through its registered `inject`. */
function selectorFace(ctx: Context, id: SessionId = sessionId): AgentSimulationSelectInjected {
  const face: Record<string, unknown> = entry(ctx, 'conversation.input.left', AgentSimulationSelect)!.inject!(id as never)
  return face as Record<string, unknown> & AgentSimulationSelectInjected
}

/** The bundle section's business face, read through its registered `inject`. */
function settingsFace(ctx: Context): AgentSimulationSettingsInjected {
  const face: Record<string, unknown> = entry(ctx, 'plugins.bundle.config', AgentSimulationSettings)!.inject!()
  return face as Record<string, unknown> & AgentSimulationSettingsInjected
}

it('registers the composer selector and the bundle section on the plugin namespaces', async () => {
  hostApply()
  const { ctx } = fixture(async () => ({ ok: true, value: { matched: true } }))
  await ctx.plugin(SlotRegistry)
  declareSlots(ctx)
  const fiber = await ctx.plugin({ inject: [...inject], apply })
  expect(entry(ctx, 'conversation.input.left', AgentSimulationSelect))
    .toMatchObject({ options: { id: 'agent-simulation', order: 0 }, locale: 'agent-simulation' })
  expect(entry(ctx, 'plugins.bundle.config', AgentSimulationSettings))
    .toMatchObject({ options: { key: '@deepseek-ai/dsh-agent-simulation-bundle' }, locale: 'agent-simulation' })
  await fiber.dispose()
  expect(entry(ctx, 'conversation.input.left', AgentSimulationSelect)).toBeUndefined()
  expect(entry(ctx, 'plugins.bundle.config', AgentSimulationSettings)).toBeUndefined()
})

it('gives both surfaces the one process catalog directory', async () => {
  const { ctx, catalog } = fixture(async () => ({ ok: true, value: { matched: true } }))
  await ctx.plugin(SlotRegistry)
  declareSlots(ctx)
  const fiber = await ctx.plugin({ inject: [...inject], apply })
  const selector = selectorFace(ctx)
  const settings = settingsFace(ctx)
  await vi.waitFor(() => { expect(selector.hooks.agentSimulationCatalog.getSnapshot().value).toEqual(CATALOG) })
  await settings.load()
  // The section reads the same directory, so the process catalog is read once per generation.
  expect(catalog).toHaveBeenCalledOnce()
  await fiber.dispose()
})

it('submits the selection as the session command and reports every refusal', async () => {
  const answers: unknown[] = [
    { ok: true, value: { matched: true } },
    { ok: false, error: { code: 'gateway/internal', message: 'refused' } },
    { ok: true, value: { matched: false } },
  ]
  const command = vi.fn(async () => answers.shift())
  const { ctx } = fixture(command)
  await ctx.plugin(SlotRegistry)
  declareSlots(ctx)
  const fiber = await ctx.plugin({ inject: [...inject], apply })
  const selector = selectorFace(ctx)
  expect(await selector.select('kiro')).toBe(true)
  expect(command).toHaveBeenCalledExactlyOnceWith('/agent-simulation kiro')
  await expect(selector.select('kiro')).rejects.toThrow('agent simulation switch failed: gateway/internal: refused')
  await expect(selector.select('kiro')).rejects.toThrow('the host offers no /agent-simulation command')
  await fiber.dispose()
})

it('refuses a selection for a Session this client has not materialized', async () => {
  const { ctx } = fixture(async () => ({ ok: true, value: { matched: true } }))
  await ctx.plugin(SlotRegistry)
  declareSlots(ctx)
  const fiber = await ctx.plugin({ inject: [...inject], apply })
  const selector = selectorFace(ctx, 'other' as SessionId)
  await expect(selector.select('kiro')).rejects.toThrow('this session is not materialized yet')
  await fiber.dispose()
})

it('reads the current identity from the Session projection and answers nothing without it', () => {
  expect(selectionOf(undefined)).toBeUndefined()
  const faceOf = vi.fn(() => ({ getSnapshot: () => ({ currentValue: 'kiro', recorded: true }) }))
  expect(selectionOf({ projections: { faceOf } } as never)).toEqual({ currentValue: 'kiro', recorded: true })
  expect(faceOf).toHaveBeenCalledExactlyOnceWith('agentSimulation')
  expect(selectionOf({ projections: { faceOf: () => ({ getSnapshot: () => undefined }) } } as never)).toBeUndefined()
})
