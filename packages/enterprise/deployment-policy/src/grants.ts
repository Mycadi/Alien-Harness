/**
 * Grant identifiers and the coverage rule between a ceiling entry and a requested grant.
 * @module @deepseek-ai/dsh-deployment-policy/grants
 */

/** Longest accepted grant identifier. */
export const MAX_GRANT_LENGTH = 256

const GRANT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*(?:\/\*)?$/

/**
 * Whether a string is a grant identifier: `/`-separated segments of letters, digits, `.`, `_`, and `-`, optionally
 * ending in `/*` to cover everything beneath a prefix.
 * @param value - candidate text.
 * @returns true for a well-formed grant identifier of at most {@link MAX_GRANT_LENGTH} characters.
 */
export function isGrant(value: string): boolean {
  return value.length <= MAX_GRANT_LENGTH && GRANT_PATTERN.test(value)
}

/**
 * Whether a ceiling entry covers a requested grant. An exact entry covers only itself. A `prefix/*` entry covers
 * every grant beneath the prefix, including a narrower `prefix/sub/*`, but never the bare prefix and never a wider
 * pattern.
 * @param ceiling - one ceiling entry.
 * @param requested - one requested grant.
 * @returns true when `requested` is no broader than `ceiling`.
 */
export function covers(ceiling: string, requested: string): boolean {
  if (ceiling === requested) return true
  if (!ceiling.endsWith('/*')) return false
  return requested.startsWith(ceiling.slice(0, -1))
}
