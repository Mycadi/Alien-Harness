/**
 * Failures of the workspace file-memory plugin.
 * @module @deepseek-ai/dsh-memory-file/error
 */

import { HarnessError } from '@deepseek-ai/dsh-error'

/**
 * Stable failure classes of the memory plugin:
 * - `MEMORY_DISABLED` — a write was attempted while `mode` is `off`.
 * - `MEMORY_CONFLICT` — the caller's `base_hash` does not match the stored file.
 * - `MEMORY_SECRET_LIKE_CONTENT` — the content looks like it carries credentials.
 * - `MEMORY_CONSOLIDATION_REQUIRED` — a per-file or whole-directory size limit would be exceeded.
 * - `MEMORY_INVALID_PATH` — the file path is not a bare `*.md` memory file name.
 * - `MEMORY_INVALID_CONFIG` — a configured limit or mode is unusable.
 * - `MEMORY_APPROVAL_REJECTED` — a human declined the write under `ask`.
 * - `MEMORY_APPROVAL_CANCELLED` — the approval request ended without a decision.
 * - `MEMORY_APPROVAL_UNAVAILABLE` — `ask` is set but no approval channel is composed.
 * - `MEMORY_NO_AGENT` — a write ran without an agent to attribute it to.
 */
export type MemoryErrorCode =
  | 'MEMORY_DISABLED'
  | 'MEMORY_CONFLICT'
  | 'MEMORY_SECRET_LIKE_CONTENT'
  | 'MEMORY_CONSOLIDATION_REQUIRED'
  | 'MEMORY_INVALID_PATH'
  | 'MEMORY_INVALID_CONFIG'
  | 'MEMORY_APPROVAL_REJECTED'
  | 'MEMORY_APPROVAL_CANCELLED'
  | 'MEMORY_APPROVAL_UNAVAILABLE'
  | 'MEMORY_NO_AGENT'

/** A memory operation that was refused; no file was changed. */
export class MemoryError extends HarnessError {
  /** Stable failure class; route on this, never on the message. */
  declare readonly code: MemoryErrorCode

  /**
   * @param message - what was refused and why.
   * @param code - stable failure class.
   */
  // oxlint-disable-next-line eslint/no-useless-constructor -- Narrows the inherited string error code.
  constructor(message: string, code: MemoryErrorCode) {
    super(message, code)
  }
}
