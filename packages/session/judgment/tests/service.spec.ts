import type { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionEvent, SessionId } from '@deepseek-ai/dsh-session'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { JUDGMENT_TIMEOUT_CODE } from '../src/execute.ts'
import { boot, CooperativeAdapter, RecordingAdapter, textScript } from './harness.ts'

type RequestEvent = Extract<SessionEvent, { type: 'judgment/request' }>

function newSession(ctx: Context, id: string) {
  return ctx.sessions.create(brandString<SessionId>(id))
}

function requestEvent(events: readonly SessionEvent[]): RequestEvent | undefined {
  return events.find((event): event is RequestEvent => event.type === 'judgment/request')
}

describe('JudgmentService.ask', () => {
  it('answers, records the exact judgment/request event, and dispatches purpose judgment', async () => {
    const { ctx, adapter, service } = await boot()
    onTestFinished(() => ctx.fiber.dispose())
    const session = newSession(ctx, 'ask-basic')

    const answer = await service.ask({
      session,
      use: 'stop',
      question: 'Did it promise more?',
      context: 'the exact context',
      signal: new AbortController().signal,
    })

    expect(answer).toEqual({ verdict: 'yes', cached: false })
    const data = requestEvent(session.snapshotEvents())?.data
    expect(data).toMatchObject({
      use: 'stop',
      route: { provider: 'side', model: 'judge' },
      maxTokens: 32,
    })
    expect(data?.system).toContain('Did it promise more?')
    expect(data?.messages).toHaveLength(1)
    expect(data?.messages[0]?.content[0]).toEqual({ type: 'text', text: 'the exact context' })
    expect(adapter.requests).toHaveLength(1)
    expect(adapter.requests[0]).toMatchObject({ purpose: 'judgment', sessionId: session.id })
  })

  it('reuses a cached verdict for an identical question and context', async () => {
    const { ctx, adapter, service } = await boot()
    onTestFinished(() => ctx.fiber.dispose())
    const session = newSession(ctx, 'ask-cache')
    const request = { session, use: 'title' as const, question: 'Q?', context: 'C' }

    expect(await service.ask(request)).toEqual({ verdict: 'yes', cached: false })
    expect(await service.ask(request)).toEqual({ verdict: 'yes', cached: true })
    expect(await service.ask({ ...request, context: 'other' })).toEqual({ verdict: 'yes', cached: false })
    expect(adapter.requests).toHaveLength(2)
  })

  it('rejects a malformed side-model answer', async () => {
    const { ctx, service } = await boot({}, new RecordingAdapter(textScript('unclear')))
    onTestFinished(() => ctx.fiber.dispose())
    await expect(service.ask({
      session: newSession(ctx, 'ask-malformed'),
      use: 'stop',
      question: 'Q?',
      context: 'C',
    })).rejects.toThrow(/unparseable side-model answer/)
  })

  it('rejects an oversized context before dispatch or logging', async () => {
    const { ctx, adapter, service } = await boot({ maxInputBytes: 3 })
    onTestFinished(() => ctx.fiber.dispose())
    const session = newSession(ctx, 'ask-oversized')
    await expect(service.ask({ session, use: 'stop', question: 'Q?', context: 'toolong' }))
      .rejects.toThrow(/exceeding maxInputBytes 3/)
    expect(adapter.requests).toHaveLength(0)
    expect(requestEvent(session.snapshotEvents())).toBeUndefined()
  })

  it('rejects when no route is configured', async () => {
    const { ctx, service } = await boot({ route: undefined })
    onTestFinished(() => ctx.fiber.dispose())
    await expect(service.ask({
      session: newSession(ctx, 'ask-no-route'),
      use: 'stop',
      question: 'Q?',
      context: 'C',
    })).rejects.toThrow(/no route is configured/)
  })

  it('aborts at the configured deadline', async () => {
    vi.useFakeTimers()
    try {
      const { ctx, service } = await boot({ timeoutMs: 10 }, new CooperativeAdapter())
      onTestFinished(() => ctx.fiber.dispose())
      const pending = service.ask({
        session: newSession(ctx, 'ask-timeout'),
        use: 'stop',
        question: 'Q?',
        context: 'C',
      })
      const rejected = expect(pending).rejects.toMatchObject({ code: JUDGMENT_TIMEOUT_CODE, timeoutMs: 10 })
      await vi.advanceTimersByTimeAsync(10)
      await rejected
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects an empty answer that follows a stop finish', async () => {
    const { ctx, service } = await boot({}, new RecordingAdapter([{ type: 'finish', reason: { kind: 'stop' } }]))
    onTestFinished(() => ctx.fiber.dispose())
    await expect(service.ask({
      session: newSession(ctx, 'ask-empty'),
      use: 'stop',
      question: 'Q?',
      context: 'C',
    })).rejects.toThrow(/unparseable side-model answer/)
  })

  it.each([{ kind: 'tool-calls' }, { kind: 'max-tokens' }] as const)(
    'parses text produced alongside a $kind finish',
    async ({ kind }) => {
      const { ctx, service } = await boot({}, new RecordingAdapter([
        { type: 'block-start', index: 0, blockType: 'text' },
        { type: 'text-delta', index: 0, text: 'yes' },
        { type: 'finish', reason: { kind } },
      ]))
      onTestFinished(() => ctx.fiber.dispose())
      expect(await service.ask({
        session: newSession(ctx, `ask-finish-${kind}`),
        use: 'stop',
        question: 'Q?',
        context: 'C',
      })).toEqual({ verdict: 'yes', cached: false })
    },
  )

  it.each([
    { kind: 'error', failure: { message: 'provider failed', code: 'SERVER' } },
    { kind: 'aborted', failure: { message: 'provider aborted', code: 'ABORTED' } },
  ] as const)('preserves a $kind terminal failure', async (reason) => {
    const { ctx, service } = await boot({}, new RecordingAdapter([{ type: 'finish', reason }]))
    onTestFinished(() => ctx.fiber.dispose())
    await expect(service.ask({
      session: newSession(ctx, `ask-fail-${reason.kind}`),
      use: 'stop',
      question: 'Q?',
      context: 'C',
    })).rejects.toMatchObject({ message: reason.failure.message, code: reason.failure.code })
  })
})

describe('JudgmentService construction', () => {
  it('fails loud when an enabled use has no route', async () => {
    await expect(boot({
      route: undefined,
      uses: { stop: { enabled: true }, title: { enabled: false, refreshAfterPrompts: 0 } },
    })).rejects.toThrow(/route \{ provider, model \} is required/)
    await expect(boot({
      route: undefined,
      uses: { stop: { enabled: false }, title: { enabled: true, refreshAfterPrompts: 1 } },
    })).rejects.toThrow(/route \{ provider, model \} is required/)
  })
})
