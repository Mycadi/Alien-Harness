// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { AgentSimulationCatalog } from '@deepseek-ai/dsh-agent-simulation/client'
import { AgentSimulationSelect, type AgentSimulationSelectProps } from '../src/client/AgentSimulationSelect.tsx'
import { AgentSimulationSettings, type AgentSimulationSettingsProps } from '../src/client/AgentSimulationSettings.tsx'
import type { AgentSimulationSettingsState } from '../src/client/settings-store.ts'
import { en, zh } from '../src/client/locales.ts'

afterEach(cleanup)

const t = makeTranslate(en) as AgentSimulationSelectProps['t']

const CATALOG: AgentSimulationCatalog = {
  options: [
    { value: 'none', name: 'None' },
    { value: 'kiro', name: 'Kiro' },
    { value: 'codex', name: 'Codex' },
  ],
  defaultAgent: 'none',
}

/** Bind one snapshot store as the renderer's selector hook. */
function bind<S>(store: ReturnType<typeof createSnapshotStore<S>>) {
  return (select: (state: S) => unknown) => select(store.getSnapshot())
}

function selector(options: {
  catalog?: AgentSimulationCatalog | null
  projection?: { currentValue: string; recorded: boolean } | undefined
  select?: (agent: string) => Promise<boolean>
} = {}) {
  const catalog = createSnapshotStore({ value: options.catalog === undefined ? CATALOG : options.catalog })
  const select = vi.fn(options.select ?? (async () => true))
  const props = {
    useAgentSimulationCatalog: bind(catalog),
    useProjection: (key: string) => (key === 'agentSimulation' ? options.projection : undefined),
    select,
    t,
  } as unknown as AgentSimulationSelectProps
  return { props, select, catalog }
}

describe('AgentSimulationSelect', () => {
  it('renders nothing while the Host serves no projection or no catalog', () => {
    const absent = render(<AgentSimulationSelect {...selector().props} />)
    expect(absent.container.textContent).toBe('')
    absent.unmount()
    const noProjection = render(<AgentSimulationSelect {...selector({ projection: undefined }).props} />)
    expect(noProjection.container.textContent).toBe('')
    noProjection.unmount()
    const noCatalog = render(<AgentSimulationSelect {...selector({ catalog: null, projection: { currentValue: 'none', recorded: true } }).props} />)
    expect(noCatalog.container.textContent).toBe('')
  })

  it('names the current identity and submits another one through the command writer', async () => {
    const { props, select } = selector({ projection: { currentValue: 'kiro', recorded: true } })
    const view = render(<AgentSimulationSelect {...props} />)
    expect(screen.getByRole('button', { name: 'Agent simulation, current: Kiro' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button'))
    for (const label of ['None', 'Kiro', 'Codex']) expect(view.getByRole('menuitem', { name: label })).toBeTruthy()
    fireEvent.click(view.getByRole('menuitem', { name: 'Codex' }))
    await act(async () => { await Promise.resolve() })
    expect(select).toHaveBeenCalledExactlyOnceWith('codex')
  })

  it('submits nothing when the active identity is chosen again', async () => {
    const { props, select } = selector({ projection: { currentValue: 'kiro', recorded: true } })
    const view = render(<AgentSimulationSelect {...props} />)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(view.getByRole('menuitem', { name: 'Kiro' }))
    await act(async () => { await Promise.resolve() })
    expect(select).not.toHaveBeenCalled()
  })

  it('keeps the chosen identity marked while the write is in flight', async () => {
    let settle: (() => void) | undefined
    const { props } = selector({
      projection: { currentValue: 'kiro', recorded: true },
      select: () => new Promise<boolean>((resolve) => { settle = () => { resolve(true) } }),
    })
    const view = render(<AgentSimulationSelect {...props} />)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(view.getByRole('menuitem', { name: 'Codex' }))
    const trigger = screen.getByRole('button', { name: 'Agent simulation, current: Codex' })
    expect(trigger.hasAttribute('disabled')).toBe(true)
    await act(async () => { settle?.(); await Promise.resolve() })
    expect(screen.getByRole('button', { name: 'Agent simulation, current: Kiro' })).toBeTruthy()
  })
})

function settings(state: Partial<AgentSimulationSettingsState>, select = vi.fn(async () => {})) {
  const store = createSnapshotStore<AgentSimulationSettingsState>({
    status: 'ready', error: null, writable: true, currentValue: 'none', options: [], ...state,
  })
  const load = vi.fn(async () => {})
  const props = {
    useAgentSimulation: bind(store), load, select, t,
  } as unknown as AgentSimulationSettingsProps
  return { props, load, select, store }
}

const OPTIONS = [{ id: 'none', label: 'None' }, { id: 'kiro', label: 'Kiro' }]

describe('AgentSimulationSelect unrecorded Session', () => {
  it('follows the catalog default and records it when the user picks it', async () => {
    const { props, select, catalog } = selector({ projection: { currentValue: 'none', recorded: false } })
    catalog.set({ value: { ...CATALOG, defaultAgent: 'codex' } })
    const view = render(<AgentSimulationSelect {...props} />)
    expect(screen.getByRole('button', { name: 'Agent simulation, current: Codex' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(view.getByRole('menuitem', { name: 'Codex' }))
    await act(async () => { await Promise.resolve() })
    expect(select).toHaveBeenCalledExactlyOnceWith('codex')
  })
})

describe('AgentSimulationSettings', () => {
  it('loads once, names the saved default, and persists another choice', async () => {
    const { props, load, select } = settings({ options: OPTIONS, currentValue: 'none' })
    render(<AgentSimulationSettings {...props} />)
    expect(load).toHaveBeenCalledOnce()
    expect(screen.getByText('Agent simulation')).toBeTruthy()
    expect(screen.getByText('Choose the default agent identity for new sessions')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /None/ }))
    fireEvent.click(screen.getByText('Kiro'))
    await act(async () => { await Promise.resolve() })
    expect(select).toHaveBeenCalledExactlyOnceWith('kiro')
  })

  it('renders nothing while the Host does not serve the plugin entry', () => {
    expect(render(<AgentSimulationSettings {...settings({ status: 'unavailable' }).props} />).container.textContent).toBe('')
  })

  it('reports a refused save and keeps the selector closed', async () => {
    const { props } = settings({ status: 'error', error: 'the host refused the default identity', options: OPTIONS })
    render(<AgentSimulationSettings {...props} />)
    expect(screen.getByRole('alert').textContent).toBe('the host refused the default identity')
  })

  it('disables the selector while a write is pending or the Host refuses writes', () => {
    for (const state of [{ status: 'saving' as const }, { writable: false }, { options: [] }]) {
      const view = render(<AgentSimulationSettings {...settings(state).props} />)
      expect(view.getByRole('button').hasAttribute('disabled')).toBe(true)
      view.unmount()
    }
  })

  it('shows the loading label before the catalog arrives', () => {
    render(<AgentSimulationSettings {...settings({ status: 'loading' }).props} />)
    expect(screen.getByRole('button').textContent).toBe('Loading')
  })
})

describe('locales', () => {
  it('keeps every dictionary on the Chinese key set', () => {
    expect(Object.keys(en)).toEqual(Object.keys(zh))
  })
})
