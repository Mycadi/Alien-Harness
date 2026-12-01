/**
 * Redaction of secrets, local paths, and personal data, and the secret-shape check used on error messages.
 * @module @deepseek-ai/dsh-error-sanitization
 */
export { DEFAULT_REDACT_RULES, redact, redactText } from './redact.ts'
export type { RedactionHits, RedactRules } from './redact.ts'
export { publicFailureFromUnknown } from './public-failure.ts'
export type { PublicFailure, PublicFailureOptions } from './public-failure.ts'
export { isPublicErrorReason, looksLikeSecret, REDACTED_ERROR_MESSAGE } from './secret-shapes.ts'
