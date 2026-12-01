/**
 * Parse a side model's free-text answer into a yes/no verdict. A malformed
 * answer is an error: the parser never guesses.
 * @module @deepseek-ai/dsh-judgment/parse
 */

import type { JudgmentVerdict } from './types.ts'

const FIRST_WORD = /^\s*([a-zA-Z]+)/u

/**
 * Interpret the first alphabetic word of a side model's answer.
 * @param text - the assembled assistant text.
 * @returns `yes` or `no`.
 * @throws {Error} when the answer does not begin with `yes` or `no`.
 */
export function parseVerdict(text: string): JudgmentVerdict {
  const word = FIRST_WORD.exec(text)?.[1]?.toLowerCase()
  if (word === 'yes') return 'yes'
  if (word === 'no') return 'no'
  throw new Error(`judgment: unparseable side-model answer ${JSON.stringify(text.slice(0, 64))}`)
}
