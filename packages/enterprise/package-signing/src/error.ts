/**
 * Failures of package signing checks.
 * @module @deepseek-ai/dsh-package-signing/error
 */

import { HarnessError } from '@deepseek-ai/dsh-error'

/** Stable failure codes of package signing. */
export type PackageSigningErrorCode =
  | 'PACKAGE_SIGNING_INVALID_CONFIG'
  | 'PACKAGE_SIGNING_CATALOG'
  | 'PACKAGE_SIGNING_TREE'
  | 'PACKAGE_SIGNING_AUDIT'

/** A signature check that could not be completed or a configuration that could not be enforced. */
export class PackageSigningError extends HarnessError {
  /** Stable failure class; route on this, never on the message. */
  declare readonly code: PackageSigningErrorCode

  /**
   * @param message - what failed and why.
   * @param code - stable failure class.
   */
  // oxlint-disable-next-line eslint/no-useless-constructor -- Narrows the inherited string error code.
  constructor(message: string, code: PackageSigningErrorCode) {
    super(message, code)
  }
}
