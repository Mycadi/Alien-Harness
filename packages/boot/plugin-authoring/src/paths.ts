/** Candidate identifier and file-path validation. @module @deepseek-ai/dsh-plugin-authoring */

import { isAbsolute } from 'node:path'
import { PluginAuthoringError } from './error.ts'

/** The only shape {@link PluginAuthoringService} generates and accepts for a candidate id. */
export const CANDIDATE_ID_PATTERN = /^candidate-[a-f0-9]{32}$/u

/**
 * Reject a value that is not a generated candidate id.
 * @param id - the candidate id to check.
 * @throws {PluginAuthoringError} `INVALID_CANDIDATE_ID` when the id is malformed.
 */
export function assertCandidateId(id: string): void {
  if (!CANDIDATE_ID_PATTERN.test(id)) {
    throw new PluginAuthoringError(`candidate id "${id}" is not a generated candidate id`, 'INVALID_CANDIDATE_ID')
  }
}

/**
 * Reject a candidate file path that could escape the candidate root or name a
 * location the staging tree does not control. Only relative POSIX paths of
 * non-empty segments are accepted: absolute paths (POSIX or Windows, including
 * drive-relative `C:` forms), backslashes, NUL bytes, empty, `.`, and `..`
 * segments, and any `:` are refused.
 * @param path - the candidate-relative file path to check.
 * @throws {PluginAuthoringError} `UNSAFE_PATH` when the path is not a safe relative path.
 */
export function assertSafeRelativePath(path: string): void {
  const unsafe = (): never => {
    throw new PluginAuthoringError(`candidate path "${path}" is not a safe relative path`, 'UNSAFE_PATH')
  }
  if (path.length === 0 || path.includes('\0') || path.includes('\\') || path.includes(':')) unsafe()
  if (isAbsolute(path)) unsafe()
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') unsafe()
  }
}
