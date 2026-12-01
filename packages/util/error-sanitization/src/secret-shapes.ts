/**
 * Last-resort check that an error message carries key material, and the fixed stand-in for one.
 * @module @deepseek-ai/dsh-error-sanitization/secret-shapes
 */

// Subresource-integrity style digests (`sha256-<base64>`) are high-entropy by construction and are not
// credentials. They are removed before the opaque-run rule runs. The body uses the real base64 alphabet
// only: admitting `-` or `_` would let a `sha256-` prefix launder whatever follows it.
const SAFE_DIGEST = /\b(?:sha1|sha256|sha384|sha512)-[A-Za-z0-9+/=]{16,128}/g

// A message that names itself as being about a hash may quote bare hex digests, any number of them
// (`expected <hex>, got <hex>`). Outside such a message a long hex run stays a credential shape.
// `(?:\b|_)` because `_` is a word character, so `\bhash\b` would not match inside `resolved_profile_hash`.
const DIGEST_LABEL = /(?:\b|_)(?:hash|integrity|digest|checksum|fingerprint)\b/i
const BARE_HEX = /\b[A-Fa-f0-9]{32,128}\b/g

// Vendor prefixes and structures that identify key material regardless of length: `sk-`/`rk-`/`pk-`
// keys (short first segment allowed), PEM headers, GitHub, Slack, AWS, Google, Hugging Face, npm and
// GitLab tokens, JWTs, `Basic` credentials, and a password inside a URL.
const CREDENTIAL_SHAPES: readonly RegExp[] = [
  /(?:\b|_)(?:sk|rk|pk)[-_][A-Za-z0-9][A-Za-z0-9_-]{2,}/,
  /-----BEGIN[A-Z ]*(?:PRIVATE KEY|CERTIFICATE)-----/,
  /\bgithub_pat_[A-Za-z0-9_]{10,}/,
  /\bgh[pousr]_[A-Za-z0-9]{10,}/,
  /\bxox[baprse]-[A-Za-z0-9-]{10,}/,
  /\b(?:AKIA|ASIA)[0-9A-Z]{12,}/,
  /\bAIza[0-9A-Za-z_-]{20,}/,
  /\bhf_[A-Za-z0-9]{20,}/,
  /\bnpm_[A-Za-z0-9]{20,}/,
  /\bglpat-[A-Za-z0-9_-]{16,}/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /\bBasic\s+[A-Za-z0-9+/]{8,}={0,2}/,
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s@/]+@/,
]

// Hex runs of 32 or more characters cover 128-bit hex API keys.
const HEX_TOKEN = /\b[A-Fa-f0-9]{32,}\b/

// Any remaining unbroken run of 40 or more token characters. `/` and `.` are not in the class, so paths
// and dotted identifiers split into short segments. `-` and `_` are in it, because treating them as
// separators hides most base64url tokens; hyphenated package ids are kept out by `looksLikeWords`.
// Scanned with `match` rather than a digit lookahead, which is quadratic on long digit-free runs.
const OPAQUE_RUN = /[A-Za-z0-9+=_-]{40,}/g
const WORD = /^[A-Za-z][a-z]*[0-9]{0,4}$/

/**
 * Whether a long run reads as words: every segment is a word and the segments average three or more
 * letters. `tool-v2-connector-for-the-analytics-thing` is words; a random token splits into short
 * fragments with digits or uppercase runs inside and is not.
 */
function looksLikeWords(run: string): boolean {
  const segments = run
    .split(/[-_]+/)
    .flatMap(segment => segment.split(/(?<=[a-z0-9])(?=[A-Z])/))
    .filter(segment => segment.length > 0)
  if (segments.length < 2) return false
  const letters = segments.reduce((total, segment) => total + segment.length, 0)
  return segments.every(segment => WORD.test(segment)) && letters / segments.length >= 3
}

/**
 * Reports whether `message` looks like it carries key material: a known credential shape, a long hex
 * run outside a digest message, or an opaque digit-bearing run that does not read as words. Digests
 * quoted as `sha256-...` are exempt.
 *
 * This is a last-resort predicate on an error message, not a scanner. A secret that contains `/`
 * escapes it, because `/` is excluded so that deep paths do not trip the filter.
 * @param message - Text to inspect.
 * @returns `true` when the message should be withheld.
 */
export function looksLikeSecret(message: string): boolean {
  let rest = message.replace(SAFE_DIGEST, '<digest>')
  if (DIGEST_LABEL.test(message)) rest = rest.replace(BARE_HEX, '<digest>')
  if (CREDENTIAL_SHAPES.some(shape => shape.test(rest)) || HEX_TOKEN.test(rest)) return true
  for (const run of rest.match(OPAQUE_RUN) ?? []) if (/[0-9]/.test(run) && !looksLikeWords(run)) return true
  return false
}

/** Fixed stand-in for an error message that looked like key material. */
export const REDACTED_ERROR_MESSAGE = 'error message omitted: looks like a secret'

const PUBLIC_REASON = /^[a-z][a-z0-9-]{0,63}$/

/**
 * Whether `value` is a structured refusal token that may cross a process or wire boundary:
 * lowercase kebab-case, at most 64 characters, and not secret-shaped.
 * @param value - Candidate reason token.
 * @returns `true` when `value` is a string safe to expose as a reason.
 */
export function isPublicErrorReason(value: unknown): value is string {
  return typeof value === 'string' && PUBLIC_REASON.test(value) && !looksLikeSecret(value)
}
