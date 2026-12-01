/**
 * Execute one auxiliary judgment request against the configured side model and
 * assemble its yes/no answer.
 * @module @deepseek-ai/dsh-judgment/execute
 */

import type { Context } from '@deepseek-ai/cordis'
import { BlockAssembler, createUserMessage } from '@deepseek-ai/dsh-llm'
import { extractTextContent } from '@deepseek-ai/dsh-llm/message'
import type { FinishReason, GenerateOptions, Message } from '@deepseek-ai/dsh-llm'
import type { Session } from '@deepseek-ai/dsh-session'
import { deadline } from '@deepseek-ai/dsh-timeout'
import { assertNever, deepFreeze } from '@deepseek-ai/dsh-util-values'
import type { JudgmentConfig } from './config.ts'
import { parseVerdict } from './parse.ts'
import type { JudgmentUse, JudgmentVerdict } from './types.ts'

/** Capability-owned timeout reason code for auxiliary judgment requests. */
export const JUDGMENT_TIMEOUT_CODE = 'JUDGMENT_TIMEOUT'

/** Parameters for one auxiliary judgment model call. */
export interface ExecuteJudgmentRequest {
  /** Session whose log records the auxiliary request. */
  readonly session: Session
  /** Registered use responsible for the request. */
  readonly use: JudgmentUse
  /** The yes/no question and its criteria. */
  readonly question: string
  /** The material to judge, sent as the single auxiliary user message. */
  readonly context: string
  /** Cancellation composed from the caller and the service lifetime. */
  readonly signal: AbortSignal
}

/**
 * Classify one terminal finish reason. Operational failures throw; every other
 * terminal kind is returned for the caller to accept.
 * @param finish - terminal finish reason from the assembled stream.
 * @returns the terminal finish reason.
 * @throws {Error} on a provider or caller abort, or an impossible finish variant.
 */
function terminalFinish(finish: FinishReason): FinishReason {
  switch (finish.kind) {
    case 'stop':
    case 'tool-calls':
    case 'max-tokens':
      return finish
    case 'error':
    case 'aborted': {
      const error = new Error(finish.failure.message) as Error & { code?: string }
      error.code = finish.failure.code
      throw error
    }
    /* v8 ignore next -- closed FinishReason union exhaustiveness guard */
    default: return assertNever(finish, 'FinishReason')
  }
}

/**
 * Run one judgment request and return its parsed verdict.
 *
 * The caller owns the question, context, and route. This function owns the
 * input byte limit, the output-token cap, the end-to-end deadline, cancellation,
 * the exact `judgment/request` record, stream assembly, and answer parsing.
 * @param ctx - context exposing the registered LLM service.
 * @param config - validated execution controls.
 * @param request - session, use, question, context, and cancellation.
 * @returns the parsed yes/no verdict.
 * @throws {Error} on an oversized input, a missing route, an operational or
 *   deadline failure, or an unparseable answer.
 */
export async function executeJudgment(
  ctx: Context,
  config: JudgmentConfig,
  request: ExecuteJudgmentRequest,
): Promise<JudgmentVerdict> {
  request.signal.throwIfAborted()
  const inputBytes = Buffer.byteLength(request.context, 'utf8')
  if (inputBytes > config.maxInputBytes) {
    throw new Error(`judgment: input is ${String(inputBytes)} bytes, exceeding maxInputBytes ${String(config.maxInputBytes)}`)
  }
  const route = config.route
  if (route === undefined) throw new Error('judgment: no route is configured')
  const system = `${request.question}\n\nAnswer with exactly one word: "yes" or "no".`
  const messages: Message[] = [createUserMessage({
    content: [{ type: 'text', text: request.context }],
    source: { kind: 'dsh-judgment' },
  })]
  const maxTokens = config.maxOutputTokens
  using callDeadline = deadline(request.signal, config.timeoutMs, JUDGMENT_TIMEOUT_CODE)
  const call = await ctx.llm.prepareCall({ ...route, maxTokens }, callDeadline.signal)
  const options: GenerateOptions = deepFreeze({
    ...call.config,
    messages,
    system,
    sessionId: request.session.id,
    purpose: 'judgment',
    signal: callDeadline.signal,
  })
  request.session.append('judgment/request', {
    use: request.use,
    route,
    system,
    messages,
    maxTokens,
  })
  callDeadline.signal.throwIfAborted()
  const assembler = new BlockAssembler()
  for await (const chunk of call.stream(options)) {
    callDeadline.signal.throwIfAborted()
    assembler.push(chunk)
  }
  callDeadline.signal.throwIfAborted()
  terminalFinish(assembler.finish)
  return parseVerdict(extractTextContent(assembler.blocks(), { separator: '\n', trim: true }))
}
