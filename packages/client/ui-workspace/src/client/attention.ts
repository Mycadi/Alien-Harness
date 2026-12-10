/**
 * Desktop tray reminder source: derives which top-level Sessions need the user from the Session status
 * table and the Session list, and hands them to the Windows shell. The shell owns the preference,
 * the flashing, and the popup; this module only reports facts.
 */
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'

/** Interaction states the shell colors differently; mirrors the shell's bridge contract. */
export type AttentionState = 'completed' | 'waiting-input' | 'needs-approval' | 'failed'

/** One Session the tray should mention. */
export interface AttentionRow<Id extends string = string> {
  readonly id: Id
  readonly title: string
  readonly state: AttentionState
}

/** The status facts this module reads; a subset of the Session status table row. */
export interface AttentionStatus {
  readonly pendingInteraction: { readonly kind: string } | undefined
  readonly completionUnread: boolean
  readonly completionFailed: boolean
}

/** The Session list facts this module reads; a subset of the Session list row. */
export interface AttentionSession<Id extends string = string> {
  readonly displayTitle: string
  readonly parentId?: Id
  /** Durable origin; `subagent` marks a delegated child Session. */
  readonly origin?: 'side' | 'subagent'
  readonly updatedAt: number
  /** Local reference-source counts; `mainView` marks the Session the main view currently shows. */
  readonly retainedBy?: { readonly mainView?: number }
}

/** The Session list facts this module reads. */
export interface AttentionSessionList<Id extends string = string> {
  readonly byId: Readonly<Record<Id, AttentionSession<Id>>>
}

/** Desktop shell surface for the reminder, present only in Windows Desktop. */
export interface AttentionBridge {
  publish(rows: readonly AttentionRow[]): void
  onOpenSession(listener: (sessionId: string) => void): () => void
}

/** Rows the tray popup can list; the shell enforces the same bound. */
export const ATTENTION_ROW_LIMIT = 8
/** Longest title sent to the shell, below its validation limit so a long title never discards the whole set. */
export const ATTENTION_TITLE_LIMIT = 200
/** Parent hops followed from a subagent to its top-level Session. */
const PARENT_HOP_LIMIT = 16

/** Higher means more urgent; equal states order by recency. */
const PRIORITY: Readonly<Record<AttentionState, number>> = { 'needs-approval': 3, 'waiting-input': 2, failed: 1, completed: 0 }

function stateOf(status: AttentionStatus): AttentionState | undefined {
  const pending = status.pendingInteraction
  if (pending !== undefined) return pending.kind === 'approval' ? 'needs-approval' : 'waiting-input'
  if (!status.completionUnread) return undefined
  return status.completionFailed ? 'failed' : 'completed'
}

function topLevel<Id extends string>(id: Id, byId: Readonly<Record<Id, AttentionSession<Id>>>): Id | undefined {
  let current = id
  for (let hop = 0; hop < PARENT_HOP_LIMIT; hop++) {
    const parent = byId[current]?.parentId
    if (parent === undefined || byId[parent] === undefined) return byId[current] === undefined ? undefined : current
    current = parent
  }
  return undefined
}

/**
 * Collapse Session status into the tray reminder rows.
 * Only a top-level Session's own request or completion is reported, because that is the Session the user opens;
 * a subagent's own work stays in the application. Requests already shown on the top-level Session still surface.
 * The Session the main view already shows is skipped: the user is looking at it, whether or not the window is in front.
 * @param status - Session status table.
 * @param sessions - Session list rows used for titles, parent links, origins, and main-view retention.
 * @returns At most {@link ATTENTION_ROW_LIMIT} rows, most urgent then most recent first; Sessions absent from the list are skipped.
 */
export function deriveAttentionRows<Id extends string>(
  status: ReadonlyMap<Id, AttentionStatus>,
  sessions: AttentionSessionList<Id>,
): readonly AttentionRow<Id>[] {
  const merged = new Map<Id, AttentionState>()
  for (const [id, entry] of status) {
    const state = stateOf(entry)
    if (state === undefined) continue
    if (sessions.byId[id]?.origin === 'subagent') continue
    const top = topLevel(id, sessions.byId)
    if (top === undefined || (sessions.byId[top].retainedBy?.mainView ?? 0) > 0) continue
    const previous = merged.get(top)
    if (previous === undefined || PRIORITY[state] > PRIORITY[previous]) merged.set(top, state)
  }
  return [...merged]
    .toSorted(([leftId, left], [rightId, right]) =>
      PRIORITY[right] - PRIORITY[left] || sessions.byId[rightId].updatedAt - sessions.byId[leftId].updatedAt)
    .slice(0, ATTENTION_ROW_LIMIT)
    .map(([id, state]) => ({ id, title: sessions.byId[id].displayTitle.slice(0, ATTENTION_TITLE_LIMIT), state }))
}

/** Sources and sinks for {@link publishDesktopAttention}. */
export interface DesktopAttentionOptions<Id extends string> {
  readonly bridge: AttentionBridge
  readonly status: HostObservable<ReadonlyMap<Id, AttentionStatus>>
  readonly sessions: HostObservable<AttentionSessionList<Id>>
  /** Show a Session the user chose in the tray popup. */
  readonly open: (sessionId: Id) => void
}

/**
 * Publish the reminder rows whenever they change and route popup choices to the Session view.
 * @param options - Shell bridge, status and list sources, and the Session opener.
 * @returns Stops publishing and removes every subscription.
 */
export function publishDesktopAttention<Id extends string>(options: DesktopAttentionOptions<Id>): () => void {
  let published: string | undefined
  const publish = (): void => {
    const rows = deriveAttentionRows(options.status.getSnapshot(), options.sessions.getSnapshot())
    const signature = JSON.stringify(rows)
    if (signature === published) return
    published = signature
    options.bridge.publish(rows)
  }
  const stops = [
    options.status.subscribe(publish),
    options.sessions.subscribe(publish),
    // The jump itself opens the Session, so the row it came from leaves the list without waiting for the next status change.
    options.bridge.onOpenSession((sessionId) => {
      options.open(sessionId as Id)
      publish()
    }),
  ]
  publish()
  return () => { for (const stop of stops) stop() }
}
