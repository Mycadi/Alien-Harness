/**
 * Failures of the governance store.
 * @module @deepseek-ai/dsh-governance-store/error
 */

import { HarnessError } from '@deepseek-ai/dsh-error'

/** Stable failure codes of the governance store. */
export type GovernanceStoreErrorCode =
  | 'GOVERNANCE_INVALID_SCOPE'
  | 'GOVERNANCE_PROFILE_SCOPE'
  | 'GOVERNANCE_INVALID_VALUE'
  | 'GOVERNANCE_NOT_FOUND'
  | 'GOVERNANCE_STALE_REVISION'

/** A governance store call that was refused; nothing was written. */
export class GovernanceStoreError extends HarnessError {
  /** Stable failure class; route on this, never on the message. */
  declare readonly code: GovernanceStoreErrorCode

  /**
   * @param message - what was refused and why.
   * @param code - stable failure class.
   */
  // oxlint-disable-next-line eslint/no-useless-constructor -- Narrows the inherited string error code.
  constructor(message: string, code: GovernanceStoreErrorCode) {
    super(message, code)
  }
}
