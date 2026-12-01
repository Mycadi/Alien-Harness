/**
 * The minimal structural shape of the approval service the memory plugin asks
 * before an `ask`-mode write. It is not the approval service type: the plugin
 * resolves it through `ctx.get('approval')`, so it never depends on the
 * user-approval package.
 * @module @deepseek-ai/dsh-memory-file/approval
 */

import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'

/** The asking side of the approval seam, as a memory write uses it. */
export interface MemoryApprovalChannel {
  /**
   * Ask the human to approve one action.
   * @param request - the agent, the tool identity, the audited reason, and cancellation.
   * @returns the closed outcome; `'allowed-once'` is the only grant.
   */
  request(request: {
    readonly agent: Agent
    readonly toolName: string
    readonly callId: ToolCallId
    readonly reason: string
    readonly signal?: AbortSignal
  }): Promise<string>
}

/**
 * Whether a value is a usable approval channel.
 * @param value - the value read from `ctx.get('approval')`.
 * @returns `true` when the value exposes a callable `request`.
 */
export function isApprovalChannel(value: unknown): value is MemoryApprovalChannel {
  return typeof value === 'object' && value !== null
    && typeof (value as { request?: unknown }).request === 'function'
}
