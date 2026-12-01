/**
 * The hash chain over a session's events. Each link is the SHA-256 of the canonical JSON of the session id, the
 * previous link, and one event, so changing, removing, reordering, or inserting an event changes every later link.
 * @module @deepseek-ai/dsh-session-integrity/chain
 */

import { createHash, timingSafeEqual } from 'node:crypto'
import type { SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import { SessionIntegrityError } from './error.ts'

/** Names the link layout, so a later layout never validates under this one. */
export const CHAIN_ALGORITHM = 'dsh-session-jcs-sha256-v1'

/** Position of a chain: how many events it covers and the link of the last one. */
export interface ChainState {
  /** Events covered; the next event must have this `seq`. */
  readonly eventCount: number
  /** Link of the last covered event as 64 lowercase hex characters; `null` while no event is covered. */
  readonly headDigest: string | null
}

/** A chain that covers no event. */
export const EMPTY_CHAIN: ChainState = { eventCount: 0, headDigest: null }

/**
 * Canonical JSON text of a JSON value: object keys sorted by UTF-16 code unit at every depth, no whitespace, and
 * object members whose value is `undefined` left out, which is how an event with an absent optional field and the
 * same event after a storage round trip serialize identically.
 * @param value - a JSON value.
 * @returns the canonical text.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(item => canonicalJson(item)).join(',')}]`
  const record = value as Record<string, unknown>
  const members = Object.keys(record).sort()
    .filter(key => record[key] !== undefined)
    .map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
  return `{${members.join(',')}}`
}

/**
 * Compare two digests without leaking where they differ.
 * @param left - first digest text.
 * @param right - second digest text.
 * @returns true when both are the same text.
 */
export function sameDigest(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * Link of one event.
 * @param sessionId - session the event belongs to; binds the link to that session.
 * @param previous - link of the event before, or `null` for the first event.
 * @param event - the event to chain.
 * @returns the link as 64 lowercase hex characters.
 */
export function linkDigest(sessionId: SessionId, previous: string | null, event: SessionEvent): string {
  return createHash('sha256').update(canonicalJson({ algorithm: CHAIN_ALGORITHM, sessionId, previous, event })).digest('hex')
}

/**
 * Extend a chain over the next events.
 * @param sessionId - session the events belong to.
 * @param state - the chain so far.
 * @param events - consecutive events, the first with `seq` equal to `state.eventCount`.
 * @returns the chain after the last event.
 * @throws SessionIntegrityError `SESSION_INTEGRITY_SEQUENCE` when an event's `seq` is not the next one.
 */
export function extendChain(sessionId: SessionId, state: ChainState, events: readonly SessionEvent[]): ChainState {
  let { eventCount, headDigest } = state
  for (const event of events) {
    if (event.seq !== eventCount) {
      throw new SessionIntegrityError(
        `session ${sessionId} has event seq ${String(event.seq)} where ${String(eventCount)} was expected`,
        'SESSION_INTEGRITY_SEQUENCE',
      )
    }
    headDigest = linkDigest(sessionId, headDigest, event)
    eventCount += 1
  }
  return { eventCount, headDigest }
}
