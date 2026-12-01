/**
 * Judgment plugin: registers `ctx.judgment`, which answers structured yes/no
 * questions with a configured side model, plus the opt-in `stop` and `title`
 * uses built on it. Every use is off by default and needs an explicit route.
 * @module @deepseek-ai/dsh-judgment
 */

import { createHash } from 'node:crypto'
import { Service, type Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-session-title'
import { JudgmentAnswerCache } from './cache.ts'
import { assertJudgmentConfig, judgmentConfigSchema, titleUseActive, type JudgmentConfig } from './config.ts'
import { executeJudgment } from './execute.ts'
import type { JudgmentAnswer, JudgmentAskRequest } from './types.ts'
import { registerStopUse } from './uses/stop.ts'
import { registerTitleUse } from './uses/title.ts'

export type {
  JudgmentAnswer,
  JudgmentAskRequest,
  JudgmentRequestEventData,
  JudgmentRoute,
  JudgmentUse,
  JudgmentVerdict,
} from './types.ts'
export { judgmentConfigSchema, titleUseActive } from './config.ts'
export type { JudgmentConfig, JudgmentUsesConfig } from './config.ts'
export { JudgmentAnswerCache } from './cache.ts'
export { parseVerdict } from './parse.ts'
export { executeJudgment, JUDGMENT_TIMEOUT_CODE } from './execute.ts'
export type { ExecuteJudgmentRequest } from './execute.ts'
export { registerStopUse, STOP_QUESTION, STOP_STEER_NOTICE } from './uses/stop.ts'
export { registerTitleUse, TITLE_QUESTION } from './uses/title.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Side-model yes/no judgment shared by the opt-in uses. */
    judgment: JudgmentService
  }
}

/**
 * Side-model judgment service (`ctx.judgment`). It resolves one yes/no question
 * through the configured route, caches verdicts in memory, bounds each request
 * with a deadline, and never changes agent execution on a failure — the caller
 * owns fail-open behavior. The `stop` and `title` uses are registered from the
 * resolved configuration.
 */
export class JudgmentService extends Service {
  static inject = ['llm']

  static Config = judgmentConfigSchema

  private readonly lifetime = new AbortController()
  private readonly cache: JudgmentAnswerCache

  /**
   * @param ctx - owning plugin Context.
   * @param config - resolved configuration, validated for the enabled uses.
   * @throws {Error} when an enabled use has no route.
   */
  constructor(ctx: Context, private readonly config: JudgmentConfig) {
    super(ctx, 'judgment')
    assertJudgmentConfig(config)
    this.cache = new JudgmentAnswerCache(config.cache.maxEntries, config.cache.ttlMs, Date.now)
  }

  protected [Service.init](): void {
    const ctx = this.ctx
    ctx.effect(() => () => {
      this.lifetime.abort(new Error('judgment service disposed'))
      this.cache.clear()
    }, 'judgment lifecycle')
    if (this.config.uses.stop.enabled) registerStopUse(ctx, this)
    if (titleUseActive(this.config.uses)) {
      ctx.inject(['sessionTitle'], (scope) => { registerTitleUse(scope, this, this.config) })
    }
  }

  /**
   * Ask one yes/no question with the side model, reusing a cached verdict when
   * an identical question and context were answered before.
   * @param request - session, use, question, context, and optional cancellation.
   * @returns the parsed verdict and whether a cached answer supplied it.
   * @throws {Error} on an oversized input, an operational or deadline failure,
   *   or an unparseable answer; the caller applies fail-open handling.
   */
  async ask(request: JudgmentAskRequest): Promise<JudgmentAnswer> {
    const key = createHash('sha256')
      .update(JSON.stringify([request.use, request.question, request.context]))
      .digest('hex')
    const cached = this.cache.get(key)
    if (cached !== undefined) return { verdict: cached, cached: true }
    const signal = request.signal === undefined
      ? this.lifetime.signal
      : AbortSignal.any([request.signal, this.lifetime.signal])
    const verdict = await executeJudgment(this.ctx, this.config, {
      session: request.session,
      use: request.use,
      question: request.question,
      context: request.context,
      signal,
    })
    this.cache.set(key, verdict)
    return { verdict, cached: false }
  }
}

export default JudgmentService
