/**
 * Reject credential-shaped text in tracked and unignored files.
 *
 * Every match must be listed in `scripts/secret-scan.allowlist.json` by exact path, rule, and match count, with
 * the reason the text is not a credential. An unlisted match, a changed count, and a stale entry all fail, so
 * the list can only shrink without review. Build fixtures at run time instead of listing them where possible.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { checkAllowances, scanText, type SecretAllowance, type SecretFindings } from './secret-scan.ts'

const root = resolve(import.meta.dirname, '..')
const ALLOWLIST_PATH = 'scripts/secret-scan.allowlist.json'
const MAX_BYTES = 2 * 1024 * 1024

const SCANNED_EXTENSIONS = new Set([
  '.cjs', '.cts', '.env', '.js', '.json', '.md', '.mjs', '.mts', '.py', '.sh', '.toml', '.ts', '.tsx', '.yaml', '.yml',
])

/** Lock files hold registry integrity digests, not credentials. */
const SKIPPED_FILES = new Set(['pnpm-lock.yaml', ALLOWLIST_PATH])

/**
 * Lists repository files that are tracked or untracked and not ignored.
 * @param repoRoot - Repository root.
 * @returns Forward-slash paths relative to the root.
 */
function listFiles(repoRoot: string): string[] {
  const output = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
  return output.split('\0').filter(path => path !== '' && !SKIPPED_FILES.has(path) && SCANNED_EXTENSIONS.has(extname(path)))
}

/**
 * Scans the repository and compares the findings with the allowlist.
 * @param repoRoot - Repository root.
 * @returns Problems found; empty when every match is allowlisted exactly and nothing is stale.
 */
export function verifySecrets(repoRoot: string): string[] {
  const findings: SecretFindings = new Map()
  for (const path of listFiles(repoRoot)) {
    const absolute = resolve(repoRoot, path)
    let size: number
    try {
      size = statSync(absolute).size
    } catch {
      // The path was deleted after listing; a missing file has nothing to scan.
      continue
    }
    if (size > MAX_BYTES) continue
    const counts = scanText(readFileSync(absolute, 'utf8'))
    if (counts.size > 0) findings.set(path, counts)
  }
  const allowlist = JSON.parse(readFileSync(resolve(repoRoot, ALLOWLIST_PATH), 'utf8')) as SecretAllowance[]
  return checkAllowances(findings, allowlist)
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  const problems = verifySecrets(root)
  if (problems.length > 0) {
    console.error(`verify-secrets: ${String(problems.length)} problem(s):\n${problems.map(problem => `  ${problem}`).join('\n')}`)
    console.error(`Remove the credential-shaped text, or record a reviewed exception in ${ALLOWLIST_PATH}.`)
    process.exit(1)
  }
  console.log('verify-secrets: no unlisted credential-shaped text.')
}
