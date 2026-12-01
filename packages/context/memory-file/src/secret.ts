/**
 * Credential filter for memory writes.
 * @module @deepseek-ai/dsh-memory-file/secret
 */

import { looksLikeSecret } from '@deepseek-ai/dsh-error-sanitization'

/**
 * Whether memory text carries credential-shaped material a write must refuse.
 *
 * Memory persists across sessions and enters the model context, so a stored key
 * would be replayed indefinitely. The check reuses the error-sanitization
 * credential shapes (vendor key prefixes, PEM headers, JWTs, and long opaque
 * runs). It is a conservative filter, not a universal secret detector.
 * @param text - candidate memory content.
 * @returns `true` when the text should be refused.
 */
export function containsSecret(text: string): boolean {
  return looksLikeSecret(text)
}
