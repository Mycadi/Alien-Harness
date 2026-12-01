/**
 * Unexpected-stop use: when a turn is about to close, ask whether the final
 * reply promised a next action without performing it, and steer one
 * continuation when the answer is yes. A failure never changes the turn.
 * @module @deepseek-ai/dsh-judgment/uses/stop
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { extractTextContent } from '@deepseek-ai/dsh-llm/message'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { JudgmentService } from '../index.ts'

/** The fixed unexpected-stop question sent as the auxiliary system prompt. */
export const STOP_QUESTION = 'Did the assistant\'s last reply promise a follow-up action but end before performing it?'

/** Removal instruction prepended to the steered continuation. */
export const STOP_STEER_NOTICE = 'Your previous reply promised a follow-up action but ended before performing it. Continue with the promised next step; the existing permissions, approvals, and budget still apply.'

/** The latest eligible user request and the final assistant reply, both with text. */
interface TurnTexts {
  readonly request: string
  readonly reply: string
}

/** Join the request and reply excerpts the side model judges. */
function stopContext(texts: TurnTexts): string {
  return `User request:\n${texts.request}\n\nAssistant reply:\n${texts.reply}`
}

/**
 * Read the latest operator request and the last assistant reply that carries
 * text and no tool call.
 * @param events - the session event log.
 * @returns both texts, or `undefined` when either is missing.
 */
function lastTurnTexts(events: readonly SessionEvent[]): TurnTexts | undefined {
  let request: string | undefined
  let reply: string | undefined
  for (const event of events) {
    if (event.type === 'user/message' && event.data.source.kind === 'user') {
      const text = extractTextContent(event.data.content, { separator: '\n', trim: true })
      if (text.length > 0) request = text
    } else if (event.type === 'assistant/message' && !event.data.message.content.some(block => block.type === 'tool-call')) {
      const text = extractTextContent(event.data.message.content, { separator: '\n', trim: true })
      if (text.length > 0) reply = text
    }
  }
  return request === undefined || reply === undefined ? undefined : { request, reply }
}

/**
 * Register the unexpected-stop listener on the service context. At most one
 * continuation is steered per turn, and a failed or negative check leaves the
 * turn unchanged while warning the operator.
 * @param ctx - context that dispatches `agent/turn-stopping`.
 * @param service - judgment service used to ask the question.
 */
export function registerStopUse(ctx: Context, service: JudgmentService): void {
  const continued = new Map<string, number>()
  ctx.on('agent/turn-stopping', async ({ agent, turn, signal }) => {
    const id = agent.session.id
    if (continued.get(id) === turn) return
    try {
      // oxlint-disable-next-line typescript/no-deprecated -- Existing Session history read; migration deferred.
      const texts = lastTurnTexts(agent.session.snapshotEvents())
      if (texts === undefined) return
      const answer = await service.ask({
        session: agent.session,
        use: 'stop',
        question: STOP_QUESTION,
        context: stopContext(texts),
        signal,
      })
      if (answer.verdict !== 'yes') return
      continued.set(id, turn)
      agent.steer(createUserMessage({
        content: [{ type: 'text', text: STOP_STEER_NOTICE }],
        source: { kind: 'dsh-judgment' },
      }))
    } catch (error: unknown) {
      ctx.logger.warn(`judgment stop check failed: ${String(error)}`)
    }
  })
  ctx.on('session/disposed', (session) => { continued.delete(session.id) })
}
