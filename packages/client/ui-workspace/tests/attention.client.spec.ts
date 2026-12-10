import { describe, expect, it, vi } from 'vitest'
import {
  ATTENTION_ROW_LIMIT, ATTENTION_TITLE_LIMIT, deriveAttentionRows, publishDesktopAttention,
  type AttentionBridge, type AttentionRow, type AttentionSessionList, type AttentionStatus,
} from '../src/client/attention.ts'

const idle: AttentionStatus = { pendingInteraction: undefined, completionUnread: false, completionFailed: false }
interface SessionRowFacts {
  readonly title?: string
  readonly parentId?: string
  readonly origin?: 'side' | 'subagent'
  readonly updatedAt?: number
  /** Whether the main view currently shows this Session. */
  readonly main?: boolean
}

const sessions = (rows: Record<string, SessionRowFacts>): AttentionSessionList => ({
  byId: Object.fromEntries(Object.entries(rows).map(([id, row]) => [id, {
    displayTitle: row.title ?? id, updatedAt: row.updatedAt ?? 0,
    ...(row.parentId === undefined ? {} : { parentId: row.parentId }),
    ...(row.origin === undefined ? {} : { origin: row.origin }),
    ...(row.main === true ? { retainedBy: { mainView: 1 } } : {}),
  }])),
})

describe('deriveAttentionRows', () => {
  it('names each interaction state and ignores Sessions that need nothing', () => {
    const rows = deriveAttentionRows(new Map<string, AttentionStatus>([
      ['approve', { ...idle, pendingInteraction: { kind: 'approval' } }],
      ['ask', { ...idle, pendingInteraction: { kind: 'question' } }],
      ['review', { ...idle, pendingInteraction: { kind: 'plan-review' } }],
      ['failed', { ...idle, completionUnread: true, completionFailed: true }],
      ['done', { ...idle, completionUnread: true }],
      ['quiet', idle],
    ]), sessions({ approve: {}, ask: {}, review: {}, failed: {}, done: {}, quiet: {} }))
    expect(rows.map(row => [row.id, row.state])).toEqual([
      ['approve', 'needs-approval'], ['ask', 'waiting-input'], ['review', 'waiting-input'], ['failed', 'failed'], ['done', 'completed'],
    ])
  })

  it('orders by urgency then recency and keeps the shell row bound', () => {
    const ids = Array.from({ length: ATTENTION_ROW_LIMIT + 2 }, (_, index) => `s${index}`)
    const status = new Map<string, AttentionStatus>(ids.map(id => [id, { ...idle, completionUnread: true }]))
    status.set('urgent', { ...idle, pendingInteraction: { kind: 'approval' } })
    const rows = deriveAttentionRows(status, sessions({
      urgent: { updatedAt: 1 }, ...Object.fromEntries(ids.map((id, index) => [id, { updatedAt: index }])),
    }))
    expect(rows).toHaveLength(ATTENTION_ROW_LIMIT)
    expect(rows.slice(0, 3).map(row => row.id)).toEqual(['urgent', `s${ids.length - 1}`, `s${ids.length - 2}`])
  })

  it('reports top-level Sessions own states and skips subagent rows and unknown Sessions', () => {
    const rows = deriveAttentionRows(new Map<string, AttentionStatus>([
      ['parent', { ...idle, pendingInteraction: { kind: 'approval' } }],
      ['child', { ...idle, completionUnread: true }],
      ['grandchild', { ...idle, completionUnread: true }],
      ['orphan', { ...idle, completionUnread: true }],
      ['ghost', { ...idle, completionUnread: true }],
      ['loop-a', { ...idle, completionUnread: true }],
    ]), sessions({
      parent: { title: 'Parent' },
      child: { parentId: 'parent', origin: 'subagent' },
      grandchild: { parentId: 'child', origin: 'subagent' },
      orphan: { parentId: 'missing', title: 'Orphan' },
      'loop-a': { parentId: 'loop-b' }, 'loop-b': { parentId: 'loop-a' },
    }))
    expect(rows).toEqual([
      { id: 'parent', title: 'Parent', state: 'needs-approval' },
      { id: 'orphan', title: 'Orphan', state: 'completed' },
    ])
  })

  it('leaves a delegated member completion to the application, not the tray', () => {
    const rows = deriveAttentionRows(new Map<string, AttentionStatus>([
      ['captain', idle],
      ['member-a', { ...idle, completionUnread: true }],
      ['member-b', { ...idle, completionUnread: true, completionFailed: true }],
      ['member-c', { ...idle, pendingInteraction: { kind: 'question' } }],
    ]), sessions({
      captain: { title: 'Captain', updatedAt: 1 },
      'member-a': { parentId: 'captain', origin: 'subagent' },
      'member-b': { parentId: 'captain', origin: 'subagent' },
      'member-c': { parentId: 'captain', origin: 'subagent' },
    }))
    expect(rows).toEqual([])
  })

  it('skips the Session the main view shows and reports the others regardless of window focus', () => {
    const rows = deriveAttentionRows(new Map<string, AttentionStatus>([
      ['open', { ...idle, pendingInteraction: { kind: 'approval' } }],
      ['open-child', { ...idle, completionUnread: true }],
      ['closed', { ...idle, completionUnread: true }],
    ]), sessions({ open: { title: 'Open', main: true }, 'open-child': { parentId: 'open', origin: 'subagent' }, closed: { title: 'Closed' } }))
    expect(rows).toEqual([{ id: 'closed', title: 'Closed', state: 'completed' }])
  })

  it('truncates a long title below the shell validation limit', () => {
    const [row] = deriveAttentionRows(new Map([['a', { ...idle, completionUnread: true }]]), sessions({ a: { title: 'x'.repeat(900) } })) as [AttentionRow]
    expect(row.title).toHaveLength(ATTENTION_TITLE_LIMIT)
  })
})

function subscribeTo(set: Set<() => void>, listener: () => void): () => void {
  set.add(listener)
  return () => { set.delete(listener) }
}

describe('publishDesktopAttention', () => {
  function setup() {
    let status = new Map<string, AttentionStatus>()
    let list = sessions({ a: { title: 'A' } })
    const listeners = { status: new Set<() => void>(), list: new Set<() => void>() }
    const stopOpen = vi.fn()
    let open: ((id: string) => void) | undefined
    const publish = vi.fn<AttentionBridge['publish']>()
    const bridge: AttentionBridge = {
      publish,
      onOpenSession: (listener) => { open = listener; return stopOpen },
    }
    const opened = vi.fn((id: string) => { list = sessions({ [id]: { title: 'A', main: true } }) })
    const stop = publishDesktopAttention({
      bridge, open: opened,
      status: { getSnapshot: () => status, subscribe: listener => subscribeTo(listeners.status, listener) },
      sessions: { getSnapshot: () => list, subscribe: listener => subscribeTo(listeners.list, listener) },
    })
    return {
      publish, stop, stopOpen, opened, listeners,
      choose: (id: string) => { open?.(id) },
      setStatus: (next: Map<string, AttentionStatus>) => { status = next; listeners.status.forEach((listener) => { listener() }) },
      setList: (next: AttentionSessionList) => { list = next; listeners.list.forEach((listener) => { listener() }) },
    }
  }

  it('publishes the initial set, then only when the rows change', () => {
    const f = setup()
    expect(f.publish).toHaveBeenCalledExactlyOnceWith([])
    f.setStatus(new Map([['a', { ...idle, completionUnread: true }]]))
    expect(f.publish).toHaveBeenLastCalledWith([{ id: 'a', title: 'A', state: 'completed' }])
    f.setStatus(new Map([['a', { ...idle, completionUnread: true }]]))
    f.setList(sessions({ a: { title: 'A', updatedAt: 9 } }))
    expect(f.publish).toHaveBeenCalledTimes(2)
    f.setList(sessions({ a: { title: 'Renamed' } }))
    expect(f.publish).toHaveBeenLastCalledWith([{ id: 'a', title: 'Renamed', state: 'completed' }])
  })

  it('drops the row of a chosen Session as soon as it opens, and detaches every subscription on stop', () => {
    const f = setup()
    f.setStatus(new Map([['a', { ...idle, completionUnread: true }]]))
    f.choose('a')
    expect(f.opened).toHaveBeenCalledWith('a')
    expect(f.publish).toHaveBeenLastCalledWith([])
    f.stop()
    expect(f.stopOpen).toHaveBeenCalledOnce()
    expect(f.listeners.status.size + f.listeners.list.size).toBe(0)
  })
})
