/**
 * Tamper-evident seals over stored session event logs. After each `session/flush` the service extends a SHA-256 hash
 * chain over the session's durable events and records the chain head in its own storage domain. `verify` recomputes
 * the chain from the stored log and compares it with the seal, so an edited, removed, reordered, or truncated event
 * in the sealed prefix is reported.
 * @module @deepseek-ai/dsh-session-integrity
 */

import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import type { SessionHandle } from '@deepseek-ai/dsh-session-persistence'
import type { Domain } from '@deepseek-ai/dsh-storage-domain'
import { EMPTY_CHAIN, extendChain, sameDigest, type ChainState } from './chain.ts'
import { SessionIntegrityError } from './error.ts'
import { sealDomain } from './schema.ts'

export { CHAIN_ALGORITHM, canonicalJson, extendChain, linkDigest, sameDigest } from './chain.ts'
export type { ChainState } from './chain.ts'
export { SessionIntegrityError } from './error.ts'
export type { SessionIntegrityErrorCode } from './error.ts'
export { sealDomain, sealSchema } from './schema.ts'
export type { Seal } from './schema.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Hash-chain seals over stored session event logs. */
    sessionIntegrity: SessionIntegrity
  }
}

/** Configuration of the session integrity seals. */
export interface Config {
  /** Seal each session on every `session/flush`. When false, seals are written only by explicit `seal` calls. */
  sealOnFlush: boolean
  /** Events read from storage per page while sealing or verifying. */
  pageSize: number
}

/** The chain position after a `seal` call. */
export interface SealResult {
  /** Events the seal covers; 0 for a session with no event. */
  eventCount: number
  /** Link of the last covered event; `null` for a session with no event. */
  headDigest: string | null
  /** Events newly covered by this call. */
  added: number
}

/** The outcome of a `verify` call that found the sealed prefix intact. */
export interface VerifyResult {
  /** Events the seal covers and the stored log still matches. */
  sealedEvents: number
  /** Stored events after the seal, which no seal vouches for yet. */
  unsealedEvents: number
}

/**
 * Failure for a log that ends before its seal does.
 * @param id - session whose log is short.
 * @param sealed - events the seal covers.
 * @returns the error to throw.
 */
function truncated(id: SessionId, sealed: number): SessionIntegrityError {
  return new SessionIntegrityError(
    `session ${id} holds fewer events than the ${String(sealed)} its seal covers`,
    'SESSION_INTEGRITY_TRUNCATED',
  )
}

/**
 * Hash-chain seals over stored session event logs (`ctx.sessionIntegrity`). The seal lives in a separate storage
 * domain from the session log, so it detects changes made to the log alone; someone who can rewrite both the log and
 * the seal can also forge a matching chain.
 */
export class SessionIntegrity extends Service {
  static inject = ['storageDomain', 'sessionPersistence']

  static Config: z<Config> = z.object({
    sealOnFlush: z.boolean().default(true),
    pageSize: z.number().step(1).min(1).max(5000).default(500),
  })

  private domain!: Domain<typeof sealDomain>
  private readonly tails = new Map<string, Promise<void>>()

  /**
   * @param ctx - owning plugin Context.
   * @param config - when to seal and how many events to read per page.
   */
  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'sessionIntegrity')
  }

  protected async [Service.init](): Promise<void> {
    const domain = await this.ctx.storageDomain.open(sealDomain)
    this.domain = domain
    this.ctx.effect(() => async () => {
      await Promise.all(this.tails.values())
      await domain.close()
    }, 'session integrity seals')
    if (!this.config.sealOnFlush) return
    this.ctx.on('session/flush', async (session) => {
      try {
        await this.ctx.sessionPersistence.flush()
        await this.seal(session.id)
      } catch (error) {
        this.ctx.logger.warn(`Could not seal session ${session.id}; its previous seal stays in force`, error)
      }
    })
  }

  /**
   * Extend the session's seal over the events stored since the last seal. The covered prefix is read only as far as
   * its last event, so a call costs the number of new events; use {@link SessionIntegrity.verify} to re-check content.
   * @param id - stored session to seal.
   * @returns the chain position after the call.
   * @throws SessionIntegrityError `SESSION_INTEGRITY_TRUNCATED` when the log has fewer events than the seal covers,
   *   `SESSION_INTEGRITY_SEQUENCE` when stored events are not contiguous.
   * @throws SessionPersistenceNotFoundError when no stored session has the id.
   */
  seal(id: SessionId): Promise<SealResult> {
    return this.serial(id, async () => {
      const table = this.domain.table('seals')
      const stored = table.get(id)
      const handle = await this.ctx.sessionPersistence.open(id, 'read')
      try {
        let state: ChainState = stored ?? EMPTY_CHAIN
        if (stored !== undefined && (await handle.read(stored.eventCount - 1, 1)).events.length === 0) {
          throw truncated(id, stored.eventCount)
        }
        for await (const page of this.pages(handle, state.eventCount)) state = extendChain(id, state, page)
        if (state.headDigest === null || state.eventCount === stored?.eventCount) {
          return { eventCount: state.eventCount, headDigest: state.headDigest, added: 0 }
        }
        await table.put(id, { eventCount: state.eventCount, headDigest: state.headDigest, sealedAt: Date.now() })
        return { eventCount: state.eventCount, headDigest: state.headDigest, added: state.eventCount - (stored?.eventCount ?? 0) }
      } finally {
        await handle.close()
      }
    })
  }

  /**
   * Recompute the chain over the whole stored log and compare it with the seal.
   * @param id - stored session to check.
   * @returns how many events the seal vouches for and how many follow it; a session with no seal has all events unsealed.
   * @throws SessionIntegrityError `SESSION_INTEGRITY_MISMATCH` when an event inside the sealed prefix differs from
   *   what was sealed, `SESSION_INTEGRITY_TRUNCATED` when the log has fewer events than the seal covers,
   *   `SESSION_INTEGRITY_SEQUENCE` when stored events are not contiguous.
   * @throws SessionPersistenceNotFoundError when no stored session has the id.
   */
  verify(id: SessionId): Promise<VerifyResult> {
    return this.serial(id, async () => {
      const stored = this.domain.table('seals').get(id)
      const handle = await this.ctx.sessionPersistence.open(id, 'read')
      try {
        let state: ChainState = EMPTY_CHAIN
        for await (const page of this.pages(handle, 0)) {
          for (const event of page) {
            state = extendChain(id, state, [event])
            if (state.eventCount === stored?.eventCount && !sameDigest(state.headDigest as string, stored.headDigest)) {
              throw new SessionIntegrityError(
                `session ${id} no longer matches its seal over the first ${String(stored.eventCount)} events`,
                'SESSION_INTEGRITY_MISMATCH',
              )
            }
          }
        }
        const sealedEvents = stored?.eventCount ?? 0
        if (state.eventCount < sealedEvents) throw truncated(id, sealedEvents)
        return { sealedEvents, unsealedEvents: state.eventCount - sealedEvents }
      } finally {
        await handle.close()
      }
    })
  }

  /**
   * Read the stored events from `offset` to the end, one page at a time.
   * @param handle - open read handle.
   * @param offset - first event `seq` to read.
   * @returns the pages in order.
   */
  private async *pages(handle: SessionHandle, offset: number): AsyncGenerator<readonly SessionEvent[]> {
    for (let next = offset; ; ) {
      const { events } = await handle.read(next, this.config.pageSize)
      if (events.length === 0) return
      yield events
      next += events.length
    }
  }

  /**
   * Run one change after the previous change of the same session, so seal and verify calls never interleave.
   * @param id - session the change belongs to.
   * @param change - the work.
   * @returns the work's own result or failure.
   */
  private serial<T>(id: SessionId, change: () => Promise<T>): Promise<T> {
    const run = (this.tails.get(id) ?? Promise.resolve()).then(change)
    const tail = run.then(() => undefined, () => undefined)
    this.tails.set(id, tail)
    void tail.then(() => { if (this.tails.get(id) === tail) this.tails.delete(id) })
    return run
  }
}

export default SessionIntegrity
