/**
 * Title-drift use: after every configured number of operator prompts, ask in
 * the background whether the current automatic title still fits the recent
 * conversation, and refresh the title when it does not. A failure leaves the
 * accepted title in place.
 * @module @deepseek-ai/dsh-judgment/uses/title
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-session-title'
import { extractTextContent } from '@deepseek-ai/dsh-llm/message'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { JudgmentConfig } from '../config.ts'
import type { JudgmentService } from '../index.ts'

/** The fixed title-drift question sent as the auxiliary system prompt. */
export const TITLE_QUESTION = 'Does the current session title still fit the recent conversation?'

/** Most recent conversation entries included in the judged context. */
const RECENT_ENTRIES = 6

/**
 * Build the title-drift context from the current title and the recent turns.
 * @param title - the accepted title text.
 * @param events - the session event log.
 * @returns the judged context.
 */
function buildTitleContext(title: string, events: readonly SessionEvent[]): string {
  const entries: string[] = []
  for (const event of events) {
    if (event.type === 'user/message' && event.data.source.kind === 'user') {
      const text = extractTextContent(event.data.content, { separator: '\n', trim: true })
      if (text.length > 0) entries.push(`User: ${text}`)
    } else if (event.type === 'assistant/message') {
      const text = extractTextContent(event.data.message.content, { separator: '\n', trim: true })
      if (text.length > 0) entries.push(`Assistant: ${text}`)
    }
  }
  return `Current title: ${title}\n\nRecent conversation:\n${entries.slice(-RECENT_ENTRIES).join('\n')}`
}

/** Whether one event is an eligible operator prompt that the cadence counts. */
function countsAsPrompt(event: SessionEvent): boolean {
  return event.type === 'user/message'
    && event.data.source.kind === 'user'
    && extractTextContent(event.data.content, { separator: '\n', trim: true }).length > 0
}

/**
 * Register the title-drift listener on the service context. Counting is
 * synchronous on the event log; each check runs in the background and reuses
 * the shared judgment service.
 * @param ctx - context injected with `sessionTitle`.
 * @param service - judgment service used to ask the question.
 * @param config - resolved configuration providing the cadence.
 */
export function registerTitleUse(ctx: Context, service: JudgmentService, config: JudgmentConfig): void {
  const refreshAfterPrompts = config.uses.title.refreshAfterPrompts
  const counts = new Map<string, number>()
  const inFlight = new Set<string>()

  const check = async (session: Session): Promise<void> => {
    inFlight.add(session.id)
    try {
      const title = ctx.sessionTitle.get(session)?.title
      if (title === undefined) return
      // oxlint-disable-next-line typescript/no-deprecated -- Existing Session history read; migration deferred.
      const context = buildTitleContext(title, session.snapshotEvents())
      const answer = await service.ask({ session, use: 'title', question: TITLE_QUESTION, context })
      if (answer.verdict !== 'no') return
      await ctx.sessionTitle.refresh(session)
    } catch (error: unknown) {
      ctx.logger.warn(`judgment title check failed: ${String(error)}`)
    } finally {
      inFlight.delete(session.id)
    }
  }

  ctx.on('session/event', (session, event) => {
    if (event.type === 'turn/end') {
      const count = counts.get(session.id) ?? 0
      if (count < refreshAfterPrompts) return
      counts.set(session.id, 0)
      if (inFlight.has(session.id)) return
      void check(session)
      return
    }
    if (countsAsPrompt(event)) counts.set(session.id, (counts.get(session.id) ?? 0) + 1)
  })
  ctx.on('session/disposed', (session) => {
    counts.delete(session.id)
    inFlight.delete(session.id)
  })
}
