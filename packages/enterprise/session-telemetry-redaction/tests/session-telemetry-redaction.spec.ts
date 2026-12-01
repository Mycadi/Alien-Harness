import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import SessionStore, { type SessionId } from '@deepseek-ai/dsh-session'
import {
  SessionTelemetryCoordinator,
  type SessionTelemetryRecord,
  type SessionTelemetrySink,
} from '@deepseek-ai/dsh-session-telemetry'
import { afterEach, describe, expect, it } from 'vitest'
import * as redaction from '../src/index.ts'

const KEY = 'sk-fixture1234567890abcd'

const roots: Context[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose())) })

function config(overrides: Partial<redaction.Config> = {}): redaction.Config {
  return { mode: 'content', secrets: true, pii: true, paths: {}, custom: [], maxStringLength: 64, ...overrides }
}

async function setup(overrides: Partial<redaction.Config> = {}) {
  const ctx = new Context()
  roots.push(ctx)
  await ctx.plugin(redaction, config(overrides))
  return ctx
}

const record = (body: unknown, attributes: SessionTelemetryRecord['attributes'] = {}): SessionTelemetryRecord => ({
  channel: 'ledger',
  time: 1,
  severity: 'info',
  attributes,
  body,
})

const run = (ctx: Context, input: SessionTelemetryRecord): SessionTelemetryRecord =>
  ctx.waterfall('session-telemetry/record', input, () => input)

describe('session-telemetry-redaction', () => {
  it('defaults to metadata mode with secret and personal-data redaction on', () => {
    const parsed = redaction.Config({} as redaction.Config)
    expect(parsed).toMatchObject({ mode: 'metadata', secrets: true, pii: true, paths: {}, custom: [], maxStringLength: 4096 })
  })

  it('withholds every body in metadata mode and keeps identity attributes', async () => {
    const ctx = await setup({ mode: 'metadata' })
    const out = run(ctx, record({ text: KEY }, { 'event.type': 'user/message', 'event.seq': 3 }))
    expect(out.body).toBe(redaction.WITHHELD_BODY)
    expect(out.attributes).toEqual({ 'event.type': 'user/message', 'event.seq': 3 })
  })

  it('redacts string attributes in both modes', async () => {
    for (const mode of ['metadata', 'content'] as const) {
      const ctx = await setup({ mode, paths: { workspaceRoot: '/srv/work' } })
      const out = run(ctx, record(null, { 'session.cwd': '/srv/work/app', 'event.seq': 1 }))
      expect(out.attributes).toEqual({ 'session.cwd': '<workspace>/app', 'event.seq': 1 })
    }
  })

  it('redacts secrets, personal data, paths, and custom patterns in nested bodies', async () => {
    const ctx = await setup({
      paths: { home: '/home/dev' },
      custom: [{ pattern: 'ticket-[0-9]+', replace: '[ticket]' }],
    })
    const input = record({
      list: [`key ${KEY}`, { mail: 'a@example.com', file: '/home/dev/notes.txt' }],
      note: 'see ticket-42',
      count: 3,
      flag: true,
      nothing: null,
    })
    const out = run(ctx, input)
    expect(out.body).toEqual({
      list: ['key [REDACTED:sk]', { mail: '[REDACTED:email]', file: '~/notes.txt' }],
      note: 'see [ticket]',
      count: 3,
      flag: true,
      nothing: null,
    })
    expect(JSON.stringify(input.body)).toContain(KEY)
  })

  it('keeps raw values when the groups are switched off', async () => {
    const ctx = await setup({ secrets: false, pii: false })
    expect(run(ctx, record(`${KEY} a@example.com`)).body).toBe(`${KEY} a@example.com`)
  })

  it('bounds long strings after redaction and never splits a surrogate pair', async () => {
    const ctx = await setup({ maxStringLength: 16 })
    expect(run(ctx, record('x'.repeat(40))).body).toBe(`${'x'.repeat(16)}…[truncated 24 chars]`)
    expect(run(ctx, record('x'.repeat(15) + '😀tail')).body).toBe(`${'x'.repeat(15)}…[truncated 6 chars]`)
    expect(run(ctx, record('short')).body).toBe('short')
  })

  it('does not leak a secret that straddles the length limit', async () => {
    const ctx = await setup({ maxStringLength: 16 })
    const out = run(ctx, record(`${'x'.repeat(10)}${KEY}`))
    expect(out.body).not.toContain('sk-')
  })

  it('preserves the source event, channel, time, and severity', async () => {
    const ctx = await setup()
    const input: SessionTelemetryRecord = {
      ...record('hi'),
      channel: 'ops',
      severity: 'error',
      sourceEvent: { sessionId: brandString<SessionId>('s'), envelope: { seq: 1, type: 'user/message' } as never },
    }
    const out = run(ctx, input)
    expect(out).toMatchObject({ channel: 'ops', severity: 'error', time: 1, sourceEvent: input.sourceEvent })
  })

  it('transforms what listeners beneath it return', async () => {
    const ctx = new Context()
    roots.push(ctx)
    ctx.on('session-telemetry/record', (_record, next) => ({ ...next(), body: `beneath ${KEY}` }))
    await ctx.plugin(redaction, config())
    expect(run(ctx, record('ignored')).body).toBe('beneath [REDACTED:sk]')
  })

  it('refuses to load with an invalid custom pattern', async () => {
    const ctx = new Context()
    roots.push(ctx)
    await expect(ctx.plugin(redaction, config({ custom: [{ pattern: '(', replace: 'x' }] })))
      .rejects.toMatchObject({ code: 'SESSION_TELEMETRY_REDACTION_INVALID_RULE' })
  })

  it('redacts captured session records and leaves the canonical log untouched', async () => {
    const emitted: SessionTelemetryRecord[] = []
    const sink: SessionTelemetrySink = { emit: (item) => { emitted.push(item) }, shutdown: async () => {} }
    const ctx = new Context()
    roots.push(ctx)
    await ctx.plugin(SessionStore)
    await ctx.plugin({ name: 'fake-telemetry', inject: ['sessions'], apply: (inner: Context) => void new SessionTelemetryCoordinator(inner, sink) })
    await ctx.plugin(redaction, config())
    const session = ctx.sessions.create(brandString<SessionId>('captured'))
    session.append('user/message', createUserMessage({ content: [{ type: 'text', text: `key ${KEY}` }], source: { kind: 'user' } }), { surfaceOp: 'append' })
    const body = emitted[0]!.body as { content: Array<{ text: string }> }
    expect(body.content[0]!.text).toBe('key [REDACTED:sk]')
    expect(JSON.stringify(session.snapshotEvents())).toContain(KEY)
    expect(emitted[0]!.sourceEvent?.sessionId).toBe('captured')
  })
})
