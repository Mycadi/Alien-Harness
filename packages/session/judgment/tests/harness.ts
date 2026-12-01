import { Context } from '@deepseek-ai/cordis'
import LlmRuntime, { LlmAdapter } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import SessionStore from '@deepseek-ai/dsh-session'
import JudgmentService, { type JudgmentConfig } from '../src/index.ts'

/** Build one complete text stream that a side-model adapter replays. */
export function textScript(text: string): StreamChunk[] {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

/** An adapter that replays one fixed stream and records each dispatched request. */
export class RecordingAdapter extends LlmAdapter {
  readonly requests: GenerateOptions[] = []

  constructor(private readonly script: readonly StreamChunk[]) {
    super()
  }

  override async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.requests.push(options)
    yield * this.script
  }
}

/** An adapter whose stream never yields until its request signal aborts. */
export class CooperativeAdapter extends LlmAdapter {
  override async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const signal = options.signal
    if (signal === undefined) throw new Error('expected a judgment request signal')
    await new Promise<never>((_resolve, reject) => {
      const rejectAbort = (): void => {
        // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- exercise exact AbortSignal.reason propagation
        reject(signal.reason)
      }
      if (signal.aborted) {
        rejectAbort()
        return
      }
      signal.addEventListener('abort', rejectAbort, { once: true })
    })
  }
}

/** A side-model adapter whose stream waits until {@link PendingAdapter.release} is called. */
export class PendingAdapter extends LlmAdapter {
  readonly requests: GenerateOptions[] = []
  private releaseStream: (() => void) | undefined

  /** Let the currently suspended stream finish with one text answer. */
  release(): void {
    this.releaseStream?.()
  }

  override async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.requests.push(options)
    await new Promise<void>((resolve) => { this.releaseStream = resolve })
    yield * textScript('no')
  }
}

/** The full configuration every fixture starts from. */
export function config(overrides: Partial<JudgmentConfig> = {}): JudgmentConfig {
  return {
    route: { provider: 'side', model: 'judge' },
    timeoutMs: 1000,
    maxInputBytes: 1000,
    maxOutputTokens: 32,
    cache: { maxEntries: 4, ttlMs: 60000 },
    uses: { stop: { enabled: false }, title: { enabled: false, refreshAfterPrompts: 0 } },
    ...overrides,
  }
}

/** A running judgment fixture with its LLM adapter and mounted service. */
export interface Fixture {
  readonly ctx: Context
  readonly adapter: RecordingAdapter
  readonly service: JudgmentService
}

/**
 * Mount the judgment service over a real session store and LLM runtime.
 * @param overrides - configuration overrides applied on top of {@link config}.
 * @param adapter - side-model adapter to register on the `side` route.
 * @param sessionTitle - optional fake session-title service to provide.
 * @returns the running context, its adapter, and the mounted service.
 */
export async function boot(
  overrides: Partial<JudgmentConfig> = {},
  adapter?: LlmAdapter,
  sessionTitle?: unknown,
): Promise<Fixture> {
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(LlmRuntime)
  const side: LlmAdapter = adapter ?? new RecordingAdapter(textScript('yes'))
  ctx.llm.registerAdapter(['side'], side)
  if (sessionTitle !== undefined) ctx.provide('sessionTitle', sessionTitle as never)
  await ctx.plugin(JudgmentService, config(overrides))
  return { ctx, adapter: side as RecordingAdapter, service: ctx.judgment }
}
