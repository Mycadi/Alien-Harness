/**
 * Credential-shape scan over repository text, with an allowlist of exact path, rule, and count entries.
 * The CLI is `scripts/verify-secrets.ts`.
 */

/** One credential shape that must not appear in committed text. */
export interface SecretRule {
  name: string
  pattern: RegExp
}

/** One reviewed exception: `count` matches of `rule` in `path`, with the reason they are not credentials. */
export interface SecretAllowance {
  path: string
  rule: string
  count: number
  reason: string
}

/** Findings grouped by file and rule. */
export type SecretFindings = Map<string, Map<string, number>>

// Escaped control characters are removed before matching so a test that proves a secret is redacted does
// not turn into a long credential-shaped literal. This is the only content exemption.
const BENIGN_ESCAPES: readonly RegExp[] = [
  /\\u\{[0-9a-fA-F]{1,6}\}/g,
  /\\u[0-9a-fA-F]{4}/g,
  /\\x[0-9a-fA-F]{2}/g,
  /\\[nrtbf0'"`\\]/g,
]

/** Rules for credentials with a fixed vendor structure; low false-positive rate by construction. */
export const SECRET_RULES: readonly SecretRule[] = [
  { name: 'private-key-block', pattern: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/ },
  { name: 'aws-access-key-id', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'github-token', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: 'slack-token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'google-api-key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'bearer-literal', pattern: /\bBearer\s+[A-Za-z0-9._-]{20,}/ },
  { name: 'private-key-pem-body', pattern: /\bMII[A-Za-z0-9+/]{40,}={0,2}/ },
]

/**
 * Counts, per rule, the lines of `text` that match it.
 * @param text - File content.
 * @returns The match count for each rule that matched at least once.
 */
export function scanText(text: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const raw of text.split(/\r?\n/)) {
    let line = raw
    for (const pattern of BENIGN_ESCAPES) line = line.replace(pattern, ' ')
    for (const rule of SECRET_RULES) {
      if (rule.pattern.test(line)) counts.set(rule.name, (counts.get(rule.name) ?? 0) + 1)
    }
  }
  return counts
}

/**
 * Compares findings with the allowlist.
 * @param findings - Matches grouped by file and rule.
 * @param allowlist - Reviewed exceptions.
 * @returns One message per unlisted finding, count mismatch, duplicate entry, or stale entry; empty when clean.
 */
export function checkAllowances(findings: SecretFindings, allowlist: readonly SecretAllowance[]): string[] {
  const problems: string[] = []
  const allowed = new Map<string, SecretAllowance>()
  for (const entry of allowlist) {
    const key = `${entry.path}\0${entry.rule}`
    if (allowed.has(key)) problems.push(`duplicate allowance: ${entry.path} (${entry.rule})`)
    else allowed.set(key, entry)
    if (!Number.isInteger(entry.count) || entry.count < 1 || entry.reason.trim() === '') {
      problems.push(`invalid allowance: ${entry.path} (${entry.rule}) needs a positive count and a reason`)
    }
  }
  const seen = new Set<string>()
  for (const [path, rules] of findings) {
    for (const [rule, count] of rules) {
      const key = `${path}\0${rule}`
      seen.add(key)
      const entry = allowed.get(key)
      if (entry === undefined) problems.push(`${path}: ${count} ${rule} match(es) not allowlisted`)
      else if (entry.count !== count) {
        problems.push(`${path}: ${rule} matches ${count} time(s), allowlist says ${entry.count}`)
      }
    }
  }
  for (const [key, entry] of allowed) {
    if (!seen.has(key)) problems.push(`stale allowance: ${entry.path} (${entry.rule}) no longer matches`)
  }
  return problems
}
