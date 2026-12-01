/** Typed failures of the plugin-authoring candidate flow. @module @deepseek-ai/dsh-plugin-authoring */

import { HarnessError } from '@deepseek-ai/dsh-error'

/**
 * Every {@link PluginAuthoringError} code:
 * - `CANDIDATE_NOT_FOUND`: no candidate record exists for the id.
 * - `INVALID_CANDIDATE_ID`: the id is not a generated `candidate-<32 hex>` value.
 * - `UNSAFE_PATH`: a candidate file path is absolute, escapes the candidate root, or carries a backslash or NUL.
 * - `SYMLINK_REJECTED`: a staged tree entry is a symbolic link rather than a regular file or directory.
 * - `CANDIDATE_QUOTA_EXCEEDED`: a staged file count, staged byte total, or retained candidate count exceeds its configured bound.
 * - `INVALID_CANDIDATE`: the record, `package.json`, or manifest field a step requires is missing or malformed.
 * - `INVALID_CANDIDATE_STATE`: the requested transition is not legal from the candidate's current state.
 * - `STALE_CANDIDATE`: the candidate's content changed since the caller captured its hash, or the installed base moved.
 * - `APPROVAL_REQUIRED`: no approval service is composed, or the composed answerer did not grant `allowed-once`.
 * - `NO_PLUGIN_MANAGER`: publication needs `ctx.pluginManager`, which is not mounted.
 * - `NO_SUBPROCESS`: running candidate tests needs `ctx.subprocess`, which is not mounted.
 * - `PUBLISH_FAILED`: the plugin manager refused or failed to install the reviewed candidate.
 */
export const PLUGIN_AUTHORING_ERROR_CODES = [
  'CANDIDATE_NOT_FOUND',
  'INVALID_CANDIDATE_ID',
  'UNSAFE_PATH',
  'SYMLINK_REJECTED',
  'CANDIDATE_QUOTA_EXCEEDED',
  'INVALID_CANDIDATE',
  'INVALID_CANDIDATE_STATE',
  'STALE_CANDIDATE',
  'APPROVAL_REQUIRED',
  'NO_PLUGIN_MANAGER',
  'NO_SUBPROCESS',
  'PUBLISH_FAILED',
] as const

/** One {@link PluginAuthoringError} code. */
export type PluginAuthoringErrorCode = typeof PLUGIN_AUTHORING_ERROR_CODES[number]

/** Stable failure of a candidate staging, review, or publication step. */
export class PluginAuthoringError extends HarnessError {
  override readonly code: PluginAuthoringErrorCode

  constructor(message: string, code: PluginAuthoringErrorCode, options?: ErrorOptions) {
    super(message, code, options)
    this.name = 'PluginAuthoringError'
    this.code = code
  }
}
