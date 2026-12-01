import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import SessionPersistence, { SessionPersistenceNotFoundError } from '@deepseek-ai/dsh-session-persistence'
import Storage from '@deepseek-ai/dsh-storage'
import * as Domains from '@deepseek-ai/dsh-storage-domain'
import * as JsonStorage from '@deepseek-ai/dsh-storage-json'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as integrity from '../src/index.ts'
import { SessionIntegrityError, canonicalJson, sameDigest } from '../src/index.ts'

const sid = (name: string): SessionId => brandString<SessionId>(name)

function event(seq: number, text: string, extra: Record<string, unknown> = {}): SessionEvent {
  return { seq, time: 1000 + seq, type: 'user/message', data: { text }, ...extra } as never
}

const events = (count: number, from = 0): SessionEvent[] => Array.from({ length: count }, (_, index) => event(from + index, `m${String(from + index)}`))

/** In-memory log store that serves read handles the way the persistence seam does. */
class FakePersistence extends SessionPersistence {
  readonly logs = new Map<string, SessionEvent[]>()
  opened = 0
  closed = 0
  flushError: Error | undefined
  flushes = 0

  create(): never { throw new Error('unused') }
  stat(): never { throw new Error('unused') }
  list(): never { throw new Error('unused') }

  open(id: SessionId): Promise<never> {
    const log = this.logs.get(id)
    if (log === undefined) return Promise.reject(new SessionPersistenceNotFoundError(id))
    this.opened += 1
    return Promise.resolve({
      read: (offset = 0, length = Infinity) => Promise.resolve({ eventState: 'owned', events: log.slice(offset, offset + length) }),
      close: () => { this.closed += 1; return Promise.resolve() },
    } as never)
  }

  flush(): Promise<void> {
    this.flushes += 1
    return this.flushError === undefined ? Promise.resolve() : Promise.reject(this.flushError)
  }
}

const roots: string[] = []
const contexts: Context[] = []
afterEach(async () => {
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'session-integrity-'))
  roots.push(root)
  const logs = new Map<string, SessionEvent[]>()
  const open = async (overrides: Partial<integrity.Config> = {}) => {
    const ctx = new Context()
    contexts.push(ctx)
    await ctx.plugin(Storage)
    await ctx.plugin(JsonStorage, { root })
    await ctx.plugin(Domains, { backend: 'json' })
    const persistence = new FakePersistence(ctx)
    for (const [id, log] of logs) persistence.logs.set(id, log)
    await ctx.plugin(integrity.SessionIntegrity, { sealOnFlush: true, pageSize: 500, ...overrides })
    return { ctx, persistence, service: ctx.sessionIntegrity }
  }
  return { logs, open }
}

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(SessionIntegrityError)
    return (error as SessionIntegrityError).code
  }
  throw new Error('expected a failure')
}

describe('chain primitives', () => {
  it('canonicalizes key order, nesting, and absent members', () => {
    expect(canonicalJson({ b: 1, a: [{ d: undefined, c: null }, 'x'] })).toBe('{"a":[{"c":null},"x"],"b":1}')
    expect(canonicalJson('x')).toBe('"x"')
  })

  it('compares digests by value and length', () => {
    expect(sameDigest('abc', 'abc')).toBe(true)
    expect(sameDigest('abc', 'abd')).toBe(false)
    expect(sameDigest('abc', 'abcd')).toBe(false)
  })

  it('gives the same link to an event and its stored copy', () => {
    const stored = JSON.parse(JSON.stringify(event(0, 'a', { ignorable: undefined }))) as SessionEvent
    expect(integrity.linkDigest(sid('s'), null, event(0, 'a', { ignorable: undefined }))).toBe(integrity.linkDigest(sid('s'), null, stored))
  })

  it('binds a link to its session and predecessor', () => {
    const base = integrity.linkDigest(sid('s'), null, event(0, 'a'))
    expect(integrity.linkDigest(sid('t'), null, event(0, 'a'))).not.toBe(base)
    expect(integrity.linkDigest(sid('s'), base, event(0, 'a'))).not.toBe(base)
    expect(base).toMatch(/^[0-9a-f]{64}$/)
  })

  it('refuses events that do not continue the chain', () => {
    expect(() => integrity.extendChain(sid('s'), { eventCount: 2, headDigest: 'x' }, [event(5, 'a')])).toThrow(SessionIntegrityError)
  })
})

describe('configuration', () => {
  it('defaults to sealing on flush with 500-event pages', () => {
    expect(integrity.SessionIntegrity.Config({} as integrity.Config)).toEqual({ sealOnFlush: true, pageSize: 500 })
  })
})

describe('seal', () => {
  it('gives an empty session no seal', async () => {
    const f = await fixture()
    f.logs.set('s', [])
    const { service } = await f.open()
    expect(await service.seal(sid('s'))).toEqual({ eventCount: 0, headDigest: null, added: 0 })
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 0, unsealedEvents: 0 })
  })

  it('extends the seal over new events only', async () => {
    const f = await fixture()
    const log = events(5)
    f.logs.set('s', log)
    const { service } = await f.open({ pageSize: 2 })
    const first = await service.seal(sid('s'))
    expect(first).toMatchObject({ eventCount: 5, added: 5 })
    expect(first.headDigest).toMatch(/^[0-9a-f]{64}$/)
    expect(await service.seal(sid('s'))).toEqual({ ...first, added: 0 })
    log.push(...events(3, 5))
    const second = await service.seal(sid('s'))
    expect(second).toMatchObject({ eventCount: 8, added: 3 })
    expect(second.headDigest).not.toBe(first.headDigest)
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 8, unsealedEvents: 0 })
  })

  it('refuses a log shorter than its seal', async () => {
    const f = await fixture()
    const log = events(4)
    f.logs.set('s', log)
    const { service } = await f.open()
    await service.seal(sid('s'))
    log.length = 2
    expect(await code(service.seal(sid('s')))).toBe('SESSION_INTEGRITY_TRUNCATED')
  })

  it('refuses a log with a gap', async () => {
    const f = await fixture()
    f.logs.set('s', [event(0, 'a'), event(2, 'c')])
    const { service } = await f.open()
    expect(await code(service.seal(sid('s')))).toBe('SESSION_INTEGRITY_SEQUENCE')
  })

  it('rejects an unknown session and closes every handle it opened', async () => {
    const f = await fixture()
    f.logs.set('s', events(1))
    const { service, persistence } = await f.open()
    await expect(service.seal(sid('missing'))).rejects.toBeInstanceOf(SessionPersistenceNotFoundError)
    await service.seal(sid('s'))
    await service.verify(sid('s'))
    expect(persistence.opened).toBeGreaterThan(0)
    expect(persistence.closed).toBe(persistence.opened)
  })

  it('serializes calls for one session and survives a failed call', async () => {
    const f = await fixture()
    const log = events(2)
    f.logs.set('s', log)
    const { service } = await f.open()
    const [first, second] = await Promise.all([service.seal(sid('s')), service.seal(sid('s'))])
    expect([first.added, second.added]).toEqual([2, 0])
    log.length = 1
    await expect(service.seal(sid('s'))).rejects.toBeInstanceOf(SessionIntegrityError)
    log.push(event(1, 'm1'), event(2, 'm2'))
    expect((await service.seal(sid('s'))).added).toBe(1)
  })
})

describe('verify', () => {
  it('reports every event of an unsealed session as unsealed', async () => {
    const f = await fixture()
    f.logs.set('s', events(3))
    const { service } = await f.open()
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 0, unsealedEvents: 3 })
  })

  it('counts events written after the seal as unsealed', async () => {
    const f = await fixture()
    const log = events(3)
    f.logs.set('s', log)
    const { service } = await f.open({ pageSize: 2 })
    await service.seal(sid('s'))
    log.push(...events(2, 3))
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 3, unsealedEvents: 2 })
  })

  it('detects an edited event in the sealed prefix and ignores one after it', async () => {
    const f = await fixture()
    const log = events(4)
    f.logs.set('s', log)
    const { service } = await f.open()
    await service.seal(sid('s'))
    log.push(event(4, 'late'))
    log[4] = event(4, 'edited after the seal')
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 4, unsealedEvents: 1 })
    log[2] = event(2, 'edited')
    expect(await code(service.verify(sid('s')))).toBe('SESSION_INTEGRITY_MISMATCH')
  })

  it('detects a log cut below the seal, with or without a remaining tail', async () => {
    const f = await fixture()
    const log = events(4)
    f.logs.set('s', log)
    const { service } = await f.open()
    await service.seal(sid('s'))
    log.length = 3
    expect(await code(service.verify(sid('s')))).toBe('SESSION_INTEGRITY_TRUNCATED')
    log.length = 0
    expect(await code(service.verify(sid('s')))).toBe('SESSION_INTEGRITY_TRUNCATED')
  })

  it('detects an out-of-order log', async () => {
    const f = await fixture()
    const log = events(3)
    f.logs.set('s', log)
    const { service } = await f.open()
    await service.seal(sid('s'))
    log.reverse()
    expect(await code(service.verify(sid('s')))).toBe('SESSION_INTEGRITY_SEQUENCE')
  })

  it('keeps the seal across a restart', async () => {
    const f = await fixture()
    const log = events(3)
    f.logs.set('s', log)
    const first = await f.open()
    await first.service.seal(sid('s'))
    await first.ctx.fiber.dispose()
    contexts.splice(contexts.indexOf(first.ctx), 1)
    const second = await f.open()
    expect(await second.service.verify(sid('s'))).toEqual({ sealedEvents: 3, unsealedEvents: 0 })
    log[0] = event(0, 'edited while stopped')
    expect(await code(second.service.verify(sid('s')))).toBe('SESSION_INTEGRITY_MISMATCH')
  })
})

describe('session/flush', () => {
  const flush = (ctx: Context, id: string) => ctx.parallel('session/flush', { id } as never)

  it('flushes persistence, then seals the session', async () => {
    const f = await fixture()
    f.logs.set('s', events(2))
    const { ctx, service, persistence } = await f.open()
    await flush(ctx, 's')
    expect(persistence.flushes).toBe(1)
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 2, unsealedEvents: 0 })
  })

  it('warns and keeps the previous seal when sealing fails', async () => {
    const f = await fixture()
    const log = events(2)
    f.logs.set('s', log)
    const { ctx, service } = await f.open()
    await flush(ctx, 's')
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => {})
    log.length = 1
    await flush(ctx, 's')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('previous seal stays in force') as string, expect.any(SessionIntegrityError))
    log.push(event(1, 'other'))
    expect(await code(service.verify(sid('s')))).toBe('SESSION_INTEGRITY_MISMATCH')
  })

  it('warns when persistence cannot flush, without sealing', async () => {
    const f = await fixture()
    f.logs.set('s', events(2))
    const { ctx, service, persistence } = await f.open()
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => {})
    persistence.flushError = new Error('disk')
    await flush(ctx, 's')
    expect(warn).toHaveBeenCalledOnce()
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 0, unsealedEvents: 2 })
  })

  it('seals only on request when sealOnFlush is false', async () => {
    const f = await fixture()
    f.logs.set('s', events(2))
    const { ctx, service, persistence } = await f.open({ sealOnFlush: false })
    await flush(ctx, 's')
    expect(persistence.flushes).toBe(0)
    expect(await service.verify(sid('s'))).toEqual({ sealedEvents: 0, unsealedEvents: 2 })
  })
})
