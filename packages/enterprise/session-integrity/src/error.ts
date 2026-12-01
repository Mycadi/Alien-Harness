/**
 * Failures of session integrity checks.
 * @module @deepseek-ai/dsh-session-integrity/error
 */

import { HarnessError } from '@deepseek-ai/dsh-error'

/** Stable failure codes of session integrity. */
export type SessionIntegrityErrorCode =
  | 'SESSION_INTEGRITY_MISMATCH'
  | 'SESSION_INTEGRITY_TRUNCATED'
  | 'SESSION_INTEGRITY_SEQUENCE'

/** A stored session log that no longer matches its seal, or an event sequence that cannot be chained. */
export class SessionIntegrityError extends HarnessError {
  /** Stable failure class; route on this, never on the message. */
  declare readonly code: SessionIntegrityErrorCode

  /**
   * @param message - what failed and why.
   * @param code - stable failure class.
   */
  // oxlint-disable-next-line eslint/no-useless-constructor -- Narrows the inherited string error code.
  constructor(message: string, code: SessionIntegrityErrorCode) {
    super(message, code)
  }
}
