/**
 * Shared types and Cordis declaration merges for the judgment package: the
 * auxiliary LLM request purpose, the log-only `judgment/request` session event,
 * and the `dsh-judgment` message source kind.
 * @module @deepseek-ai/dsh-judgment/types
 */

import type { ContextFormed, Message } from '@deepseek-ai/dsh-llm'
import type { Session } from '@deepseek-ai/dsh-session'

declare module '@deepseek-ai/dsh-llm/types' {
  interface LlmRequestPurposeMap {
    /** One side-model yes/no judgment request. */
    judgment: true
  }
}

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /** A steer or message produced by the judgment package. */
    'dsh-judgment': { kind: 'dsh-judgment' } & ContextFormed
  }
}

/** Provider and model identity of the side model that answers a judgment question. */
export interface JudgmentRoute {
  /** Registered provider route. */
  readonly provider: string
  /** Model id on the selected route. */
  readonly model: string
}

/** The registered opt-in use that owns a judgment question. */
export type JudgmentUse = 'stop' | 'title'

/** One resolved yes/no verdict. */
export type JudgmentVerdict = 'yes' | 'no'

/** One `ctx.judgment.ask` request. */
export interface JudgmentAskRequest {
  /** Session whose log records the auxiliary request. */
  readonly session: Session
  /** Registered use that owns the question, recorded with the request. */
  readonly use: JudgmentUse
  /** The yes/no question and its criteria; sent as the auxiliary system prompt. */
  readonly question: string
  /** The material to judge; sent as the single auxiliary user message. */
  readonly context: string
  /** Optional caller cancellation, composed with the service lifetime. */
  readonly signal?: AbortSignal
}

/** One resolved judgment answer. */
export interface JudgmentAnswer {
  /** Parsed verdict. */
  readonly verdict: JudgmentVerdict
  /** Whether a previously cached verdict answered this request without a model call. */
  readonly cached: boolean
}

/** Log-only pre-dispatch record of one auxiliary judgment model request. */
export interface JudgmentRequestEventData {
  /** Registered use responsible for the request. */
  readonly use: JudgmentUse
  /** Exact auxiliary LLM route. */
  readonly route: JudgmentRoute
  /** Exact auxiliary system prompt. */
  readonly system: string
  /** Exact auxiliary message list. */
  readonly messages: Message[]
  /** Exact auxiliary output-token cap. */
  readonly maxTokens: number
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /**
     * Log-only pre-dispatch record of one auxiliary judgment model request. It
     * never enters the model surface or derived history, and it lets a reader
     * reconstruct every side-model request the way `session/title-llm-request` does.
     */
    'judgment/request': JudgmentRequestEventData
  }
}
