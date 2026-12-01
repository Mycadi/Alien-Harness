/**
 * Text and JSON redaction with a fixed order: secrets, paths, personal data, then caller rules.
 * @module @deepseek-ai/dsh-error-sanitization/redact
 */

/** Which redaction groups run, and the local locations the path group masks. */
export interface RedactRules {
  /** Mask secret-reference assignments and well-known vendor key shapes. */
  secrets: boolean
  /** Local locations to mask, or `false` to leave paths untouched. */
  paths: { home?: string; workspaceRoot?: string; username?: string } | false
  /** Mask email addresses, mainland China phone numbers, and national ID numbers. */
  pii: boolean
  /** Caller patterns applied last; `flags` may omit `g`, which is always added. */
  custom: Array<{ pattern: string; flags?: string; replace: string }>
}

/** Secrets and personal data masked, no path or custom rules. */
export const DEFAULT_REDACT_RULES: RedactRules = {
  secrets: true,
  paths: {},
  pii: true,
  custom: [],
}

/** Number of replacements per redaction kind, keyed by kind (for example `aws` or `path:home`). */
export type RedactionHits = Record<string, number>

const KEY_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ['aws', /AKIA[0-9A-Z]{16}/g],
  ['github', /gh[pousr]_[A-Za-z0-9]{36,}/g],
  ['jwt', /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g],
  ['sk', /sk-[A-Za-z0-9_-]{16,}/g],
]

const PII_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ['email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ['phone', /(?<!\d)1[3-9]\d{9}(?!\d)/g],
  ['id', /(?<!\d)\d{17}[\dXx](?!\d)/g],
]

// A bare `secret://name` is a reference and stays readable; only a value assigned to one is masked.
const JSON_REFERENCE_DOUBLE = /("secret:\/\/[^"\s]+"\s*:\s*")([^"]+)(")/g
const JSON_REFERENCE_SINGLE = /('secret:\/\/[^'\s]+'\s*:\s*')([^']+)(')/g
const ASSIGNED_REFERENCE = /(secret:\/\/[^\s"'=:]+\s*=\s*)("[^"]+"|'[^']+'|[^\s,;}]+)/g

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function addHits(hits: RedactionHits, kind: string, count: number): void {
  if (count > 0) hits[kind] = (hits[kind] ?? 0) + count
}

function replaceCounting(
  text: string,
  pattern: RegExp,
  replacement: (...groups: string[]) => string,
): { text: string; count: number } {
  let count = 0
  const result = text.replace(pattern, (...args: Array<string | number>) => {
    count++
    // The trailing arguments are the match offset and the whole input; only string captures are passed on.
    return replacement(...args.filter((arg): arg is string => typeof arg === 'string').slice(0, -1))
  })
  return { text: result, count }
}

function redactReferenceValues(text: string): { text: string; count: number } {
  let out = text
  let count = 0
  for (const pattern of [JSON_REFERENCE_DOUBLE, JSON_REFERENCE_SINGLE]) {
    const result = replaceCounting(out, pattern, (_whole, before, _value, after) => `${before}[REDACTED:secret]${after}`)
    out = result.text
    count += result.count
  }
  const assigned = replaceCounting(out, ASSIGNED_REFERENCE, (_whole, before, value) => {
    const quote = value.startsWith('"') || value.startsWith("'") ? value[0] : ''
    return `${before}${quote}[REDACTED:secret]${quote}`
  })
  return { text: assigned.text, count: count + assigned.count }
}

function maskLiteralPath(text: string, location: string, replacement: string): { text: string; count: number } {
  const windows = /^[A-Za-z]:[\\/]/.test(location) || location.startsWith('\\\\')
  const trimmed = location.replace(windows ? /[\\/]+$/ : /\/+$/, '')
  if (trimmed === '') return { text, count: 0 }
  // A Windows spelling may appear with `\`, `/`, or JSON-escaped `\\`; matching is case-insensitive there only.
  const source = windows
    ? trimmed.split(/[\\/]/).map(escapeRegExp).join('(?:\\\\\\\\|\\\\|/)')
    : escapeRegExp(trimmed)
  const end = windows ? '(?=$|[\\\\/\\s"\',;:)])' : '(?=$|/)'
  return replaceCounting(text, new RegExp(`${source}${end}`, windows ? 'gi' : 'g'), () => replacement)
}

/**
 * Redacts one string with the fixed group order: secrets, paths, personal data, then custom rules.
 * Throws a `SyntaxError` when a custom `pattern` or `flags` value is not a valid regular expression.
 * @param text - Text to redact.
 * @param rules - Groups to apply and the local locations to mask.
 * @returns The redacted text and the replacement count per kind.
 */
export function redactText(text: string, rules: RedactRules): { text: string; hits: RedactionHits } {
  const hits: RedactionHits = {}
  let out = text

  if (rules.secrets) {
    const references = redactReferenceValues(out)
    out = references.text
    addHits(hits, 'secret', references.count)
    for (const [kind, pattern] of KEY_PATTERNS) {
      const result = replaceCounting(out, pattern, () => `[REDACTED:${kind}]`)
      out = result.text
      addHits(hits, kind, result.count)
    }
  }

  if (rules.paths) {
    const { workspaceRoot, home, username } = rules.paths
    // Workspace first: it is usually inside home and must keep its more specific mask.
    if (workspaceRoot) {
      const result = maskLiteralPath(out, workspaceRoot, '<workspace>')
      out = result.text
      addHits(hits, 'path:workspace', result.count)
    }
    if (home) {
      const result = maskLiteralPath(out, home, '~')
      out = result.text
      addHits(hits, 'path:home', result.count)
    }
    if (username) {
      const pattern = new RegExp(`/(?:Users|home)/${escapeRegExp(username)}(?=$|/)`, 'g')
      const result = replaceCounting(out, pattern, () => '~')
      out = result.text
      addHits(hits, 'path:username', result.count)
    }
  }

  if (rules.pii) {
    for (const [kind, pattern] of PII_PATTERNS) {
      const result = replaceCounting(out, pattern, () => `[REDACTED:${kind}]`)
      out = result.text
      addHits(hits, kind, result.count)
    }
  }

  for (const custom of rules.custom) {
    const flags = custom.flags?.includes('g') ? custom.flags : `${custom.flags ?? ''}g`
    const result = replaceCounting(out, new RegExp(custom.pattern, flags), () => custom.replace)
    out = result.text
    addHits(hits, `custom:${custom.pattern}`, result.count)
  }

  return { text: out, hits }
}

/**
 * Returns a redacted copy of a JSON-shaped value. String values are redacted; object keys are
 * identifiers and stay unchanged. The input is not mutated.
 * @param value - JSON-shaped value to copy.
 * @param rules - Groups to apply and the local locations to mask.
 * @returns A copy of `value` with every string redacted.
 */
export function redact<T>(value: T, rules: RedactRules): T {
  if (typeof value === 'string') return redactText(value, rules).text as T
  if (Array.isArray(value)) return value.map((item: unknown) => redact(item, rules)) as T
  if (value !== null && typeof value === 'object') {
    const entries: Array<[string, unknown]> = Object.entries(value)
    return Object.fromEntries(entries.map(([key, item]) => [key, redact(item, rules)])) as T
  }
  return value
}
