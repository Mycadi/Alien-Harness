import type { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createAssistantMessage, createUserMessage } from '@deepseek-ai/dsh-llm'
import type { ToolCallId, UserMessage } from '@deepseek-ai/dsh-llm'
import type { Session, SessionId } from '@deepseek-ai/dsh-session'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { STOP_STEER_NOTICE } from '../src/uses/stop.ts'
import { boot, CooperativeAdapter, PendingAdapter, RecordingAdapter, textScript } from './harness.ts'

const STOP_ONLY = { stop: { enabled: true }, title: { enabled: false, refreshAfterPrompts: 0 } } as const
const titleUses = (refreshAfterPrompts: number) =>
  ({ stop: { enabled: false }, title: { enabled: true, refreshAfterPrompts } }) as const

const step = () => new Promise((resolve) => { setImmediate(resolve) })

/** Append one completed turn with a text user request and a text assistant reply. */
function appendTurn(session: Session, turn: number, request: string, reply: string): void {
  session.append('turn/start', { turn })
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: request }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  session.append('assistant/message', {
    turn,
    step: 1,
    stream: [],
    message: createAssistantMessage({ content: [{ type: 'text', text: reply }], source: { provider: 'main', model: 'chat' } }),
  }, { surfaceOp: 'append' })
  session.append('turn/end', { turn, reason: { kind: 'completed' } })
}

/** Model-visible text content for an assistant message. */
const assistantText = (text: string) =>
  createAssistantMessage({ content: [{ type: 'text', text }], source: { provider: 'main', model: 'chat' } })

/** Build a session whose log exercises every branch of the text readers. */
function mixedSession(ctx: Context, id: string): Session {
  const session = ctx.sessions.create(brandString<SessionId>(id))
  session.append('turn/start', { turn: 1 })
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'real prompt' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: '   ' }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'injected context' }],
    source: { kind: 'dsh-judgment' },
  }), { surfaceOp: 'append' })
  session.append('assistant/message', { turn: 1, step: 1, stream: [], message: assistantText('assistant reply') }, { surfaceOp: 'append' })
  session.append('assistant/message', { turn: 1, step: 2, stream: [], message: assistantText('  ') }, { surfaceOp: 'append' })
  session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
  return session
}

/** Dispatch one `agent/turn-stopping` for a fake agent that records steering. */
function steeringAgent(session: Session): { agent: never; steered: UserMessage[] } {
  const steered: UserMessage[] = []
  const agent = { session, steer: (message: UserMessage) => { steered.push(message) } } as never
  return { agent, steered }
}

describe('stop use', () => {
  it('steers exactly one continuation for a promised follow-up', async () => {
    const { ctx, adapter } = await boot({ uses: STOP_ONLY })
    onTestFinished(() => ctx.fiber.dispose())
    const session = ctx.sessions.create(brandString<SessionId>('stop-yes'))
    appendTurn(session, 1, 'Please do X', "I'll do X now.")
    const { agent, steered } = steeringAgent(session)
    const signal = new AbortController().signal

    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal })
    expect(steered).toHaveLength(1)
    expect(steered[0]?.source).toEqual({ kind: 'dsh-judgment' })
    expect(steered[0]?.content[0]).toEqual({ type: 'text', text: STOP_STEER_NOTICE })
    expect(adapter.requests).toHaveLength(1)

    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal })
    expect(steered).toHaveLength(1)
    expect(adapter.requests).toHaveLength(1)
  })

  it('leaves the turn unchanged when the side model answers no', async () => {
    const { ctx } = await boot({ uses: STOP_ONLY }, new RecordingAdapter(textScript('no')))
    onTestFinished(() => ctx.fiber.dispose())
    const session = ctx.sessions.create(brandString<SessionId>('stop-no'))
    appendTurn(session, 1, 'Please do X', 'Done without a promise.')
    const { agent, steered } = steeringAgent(session)
    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
    expect(steered).toHaveLength(0)
  })

  it('reads the latest operator request and reply across mixed events', async () => {
    const { ctx, adapter } = await boot({ uses: STOP_ONLY })
    onTestFinished(() => ctx.fiber.dispose())
    const session = mixedSession(ctx, 'stop-mixed')
    const { agent, steered } = steeringAgent(session)
    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
    // Empty and injected user messages and empty assistant replies do not replace the eligible pair.
    expect(adapter.requests).toHaveLength(1)
    expect(steered).toHaveLength(1)
    const context = adapter.requests[0]?.messages[0]?.content[0]
    expect(context?.type === 'text' && context.text).toContain('real prompt')
    expect(context?.type === 'text' && context.text).toContain('assistant reply')
  })

  it('skips a session whose only user message is injected context', async () => {
    const { ctx, adapter } = await boot({ uses: STOP_ONLY })
    onTestFinished(() => ctx.fiber.dispose())
    const session = ctx.sessions.create(brandString<SessionId>('stop-no-request'))
    session.append('turn/start', { turn: 1 })
    session.append('user/message', createUserMessage({
      content: [{ type: 'text', text: 'injected' }],
      source: { kind: 'dsh-judgment' },
    }), { surfaceOp: 'append' })
    const { agent, steered } = steeringAgent(session)
    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
    expect(steered).toHaveLength(0)
    expect(adapter.requests).toHaveLength(0)
  })

  it('skips a reply that contains a tool call', async () => {
    const { ctx, adapter } = await boot({ uses: STOP_ONLY })
    onTestFinished(() => ctx.fiber.dispose())
    const session = ctx.sessions.create(brandString<SessionId>('stop-tools'))
    session.append('turn/start', { turn: 1 })
    session.append('user/message', createUserMessage({
      content: [{ type: 'text', text: 'do it' }],
      source: { kind: 'user' },
    }), { surfaceOp: 'append' })
    session.append('assistant/message', {
      turn: 1,
      step: 1,
      stream: [],
      message: createAssistantMessage({
        content: [{ type: 'tool-call', id: brandString<ToolCallId>('call-1'), name: 'read', arguments: '{}' }],
        source: { provider: 'main', model: 'chat' },
      }),
    }, { surfaceOp: 'append' })
    const { agent, steered } = steeringAgent(session)
    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
    expect(steered).toHaveLength(0)
    expect(adapter.requests).toHaveLength(0)
  })

  it('warns and leaves the turn unchanged when the judgment fails', async () => {
    const { ctx } = await boot({ uses: STOP_ONLY }, new RecordingAdapter(textScript('unclear')))
    onTestFinished(() => ctx.fiber.dispose())
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => undefined)
    const session = ctx.sessions.create(brandString<SessionId>('stop-fail'))
    appendTurn(session, 1, 'Please do X', "I'll do X now.")
    const { agent, steered } = steeringAgent(session)
    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
    expect(steered).toHaveLength(0)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('judgment stop check failed'))
  })

  it('fails open when the judgment deadline elapses', async () => {
    vi.useFakeTimers()
    try {
      const { ctx } = await boot({ timeoutMs: 10, uses: STOP_ONLY }, new CooperativeAdapter())
      onTestFinished(() => ctx.fiber.dispose())
      const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => undefined)
      const session = ctx.sessions.create(brandString<SessionId>('stop-timeout'))
      appendTurn(session, 1, 'Please do X', "I'll do X now.")
      const { agent, steered } = steeringAgent(session)
      const pending = ctx.serial('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
      await vi.advanceTimersByTimeAsync(10)
      await pending
      expect(steered).toHaveLength(0)
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('judgment stop check failed'))
    } finally {
      vi.useRealTimers()
    }
  })

  it('drops its per-session bookkeeping when the session is disposed', async () => {
    const { ctx } = await boot({ uses: STOP_ONLY })
    onTestFinished(() => ctx.fiber.dispose())
    const session = ctx.sessions.create(brandString<SessionId>('stop-disposed'))
    appendTurn(session, 1, 'Please do X', "I'll do X now.")
    const { agent } = steeringAgent(session)
    await ctx.serial('agent/turn-stopping', { agent, turn: 1, signal: new AbortController().signal })
    await expect(ctx.serial('session/disposed', session)).resolves.toBeUndefined()
  })
})

describe('title use', () => {
  it('refreshes the title when the side model answers no', async () => {
    const refresh = vi.fn(async () => undefined)
    const { ctx, adapter } = await boot(
      { uses: titleUses(1) },
      new RecordingAdapter(textScript('no')),
      { get: () => ({ title: 'Old title' }), refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    await step()
    mixedSession(ctx, 'title-no')
    await vi.waitFor(() => { expect(refresh).toHaveBeenCalledTimes(1) })
    expect(adapter.requests).toHaveLength(1)
    expect(adapter.requests[0]?.messages[0]?.content[0]).toMatchObject({ type: 'text' })
  })

  it('keeps the title when the side model answers yes', async () => {
    const refresh = vi.fn(async () => undefined)
    const { ctx, adapter } = await boot(
      { uses: titleUses(1) },
      new RecordingAdapter(textScript('yes')),
      { get: () => ({ title: 'Old title' }), refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-yes'))
    appendTurn(session, 1, 'first', 'reply')
    await vi.waitFor(() => { expect(adapter.requests).toHaveLength(1) })
    await step()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('ignores a closed turn that counted no operator prompt', async () => {
    const refresh = vi.fn(async () => undefined)
    const { ctx, adapter } = await boot(
      { uses: titleUses(1) },
      new RecordingAdapter(textScript('no')),
      { get: () => ({ title: 'Old title' }), refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-bare'))
    session.append('turn/start', { turn: 1 })
    session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
    await step()
    expect(adapter.requests).toHaveLength(0)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('does not check before the configured cadence', async () => {
    const refresh = vi.fn(async () => undefined)
    const { ctx, adapter } = await boot(
      { uses: titleUses(3) },
      new RecordingAdapter(textScript('no')),
      { get: () => ({ title: 'Old title' }), refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-below'))
    appendTurn(session, 1, 'first', 'reply one')
    appendTurn(session, 2, 'second', 'reply two')
    await step()
    expect(adapter.requests).toHaveLength(0)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('skips the check when no title is recorded', async () => {
    const refresh = vi.fn(async () => undefined)
    const { ctx, adapter } = await boot(
      { uses: titleUses(1) },
      new RecordingAdapter(textScript('no')),
      { get: () => undefined, refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-none'))
    appendTurn(session, 1, 'first', 'reply')
    await step()
    expect(adapter.requests).toHaveLength(0)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('warns and keeps the title when the judgment fails', async () => {
    const refresh = vi.fn(async () => undefined)
    const { ctx } = await boot(
      { uses: titleUses(1) },
      new RecordingAdapter(textScript('unclear')),
      { get: () => ({ title: 'Old title' }), refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => undefined)
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-fail'))
    appendTurn(session, 1, 'first', 'reply')
    await vi.waitFor(() => { expect(warn).toHaveBeenCalledWith(expect.stringContaining('judgment title check failed')) })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('warns when refreshing the title fails', async () => {
    const refresh = vi.fn(async () => { throw new Error('refresh failed') })
    const { ctx } = await boot(
      { uses: titleUses(1) },
      new RecordingAdapter(textScript('no')),
      { get: () => ({ title: 'Old title' }), refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    const warn = vi.spyOn(ctx.logger, 'warn').mockImplementation(() => undefined)
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-refresh-fail'))
    appendTurn(session, 1, 'first', 'reply')
    await vi.waitFor(() => { expect(warn).toHaveBeenCalledWith(expect.stringContaining('judgment title check failed')) })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('ignores a second cadence while a check is still running', async () => {
    const adapter = new PendingAdapter()
    const refresh = vi.fn(async () => undefined)
    const { ctx } = await boot(
      { uses: titleUses(1) },
      adapter,
      { get: () => ({ title: 'Old title' }), refresh },
    )
    onTestFinished(() => ctx.fiber.dispose())
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-in-flight'))
    appendTurn(session, 1, 'first', 'reply one')
    await vi.waitFor(() => { expect(adapter.requests).toHaveLength(1) })
    appendTurn(session, 2, 'second', 'reply two')
    await step()
    expect(adapter.requests).toHaveLength(1)
    adapter.release()
    await vi.waitFor(() => { expect(refresh).toHaveBeenCalledTimes(1) })
  })

  it('drops its per-session counters when the session is disposed', async () => {
    const { ctx } = await boot(
      { uses: titleUses(1) },
      new RecordingAdapter(textScript('no')),
      { get: () => ({ title: 'Old title' }), refresh: vi.fn(async () => undefined) },
    )
    onTestFinished(() => ctx.fiber.dispose())
    await step()
    const session = ctx.sessions.create(brandString<SessionId>('title-disposed'))
    appendTurn(session, 1, 'first', 'reply')
    await step()
    await expect(ctx.serial('session/disposed', session)).resolves.toBeUndefined()
  })
})
