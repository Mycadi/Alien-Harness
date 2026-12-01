/**
 * Reduction of an unknown thrown value to a failure that is safe to put on a wire or in a log.
 * @module @deepseek-ai/dsh-error-sanitization/public-failure
 */
import { isPublicErrorReason, looksLikeSecret, REDACTED_ERROR_MESSAGE } from './secret-shapes.ts'

/** A failure reduced to a stable code, a message free of secret-shaped text, and an optional reason token. */
export interface PublicFailure {
  /** Stable machine-routable code. */
  code: string
  /** The original message, or `<code>: error message omitted: looks like a secret`. */
  message: string
  /** Kebab-case refusal token; present only when it passed `isPublicErrorReason` and any allowlist. */
  reason?: string
}

/** Options for {@link publicFailureFromUnknown}. */
export interface PublicFailureOptions {
  /** Code used when the thrown value has no non-empty string `code`. */
  fallbackCode: string
  /**
   * Reason tokens accepted per error code. A code listed here keeps only the reasons in its array;
   * a code not listed accepts any public reason.
   */
  reasonAllowlist?: Readonly<Record<string, readonly string[]>>
}

interface FailureLike {
  code?: unknown
  message?: unknown
  reason?: unknown
  detail?: { reason?: unknown } | null
}

/**
 * Reduces any thrown value to a {@link PublicFailure}. The code is kept, a secret-shaped message is
 * replaced by a fixed stand-in, and every other field of the error is dropped. The reason is read from
 * `reason` or `detail.reason`.
 * @param error - Thrown value of unknown type.
 * @param options - Fallback code and optional per-code reason allowlist.
 * @returns A failure safe to expose across a process or wire boundary.
 */
export function publicFailureFromUnknown(error: unknown, options: PublicFailureOptions): PublicFailure {
  const failure: FailureLike | null = typeof error === 'object' ? error : null
  const code = typeof failure?.code === 'string' && failure.code.length > 0 ? failure.code : options.fallbackCode
  const raw = typeof failure?.message === 'string' ? failure.message : String(error)
  const message = looksLikeSecret(raw) ? `${code}: ${REDACTED_ERROR_MESSAGE}` : raw
  const reason = failure?.reason ?? failure?.detail?.reason
  const allowed = options.reasonAllowlist?.[code]
  if (isPublicErrorReason(reason) && (allowed === undefined || allowed.includes(reason))) {
    return { code, message, reason }
  }
  return { code, message }
}
