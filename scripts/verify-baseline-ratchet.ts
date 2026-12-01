/**
 * Fail when a recorded baseline grew compared with the protected Git base.
 *
 * The base is `--base <ref>`, else `DSH_PROTECTED_BASE`, else `origin/$GITHUB_BASE_REF`. The comparison uses the
 * merge-base of `HEAD` and that ref. A base that cannot be resolved fails closed: the gate never passes on
 * missing history. A baseline file absent at the base is being introduced and is not compared.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { RATCHET_TARGETS, ratchetGrowth } from './baseline-ratchet.ts'

const root = resolve(import.meta.dirname, '..')

function git(repoRoot: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

/**
 * Resolves the protected base commit.
 * @param repoRoot - Repository root.
 * @param ref - Branch, tag, or commit that names the protected line.
 * @returns The merge-base commit of `HEAD` and `ref`.
 * @throws when the ref or its history is missing, so callers fail closed.
 */
export function protectedBase(repoRoot: string, ref: string): string {
  try {
    return git(repoRoot, 'merge-base', 'HEAD', ref).trim()
  } catch (error) {
    throw new Error(`cannot resolve protected base ${ref}; fetch the protected branch with full history (${String(error)})`, { cause: error })
  }
}

/**
 * Compares every ratchet target with its copy at the protected base.
 * @param repoRoot - Repository root.
 * @param ref - Protected branch, tag, or commit.
 * @returns Growth messages and notes about files introduced by the change.
 * @throws when the base cannot be resolved.
 */
export function verifyBaselineRatchet(repoRoot: string, ref: string): { problems: string[]; notes: string[] } {
  const base = protectedBase(repoRoot, ref)
  const problems: string[] = []
  const notes: string[] = []
  for (const target of RATCHET_TARGETS) {
    const listed = git(repoRoot, 'ls-tree', '--name-only', base, '--', target.path).trim()
    if (listed === '') {
      notes.push(`${target.path}: absent at ${base.slice(0, 10)}, not compared`)
      continue
    }
    const before: unknown = JSON.parse(git(repoRoot, 'show', `${base}:${target.path}`))
    const now: unknown = JSON.parse(readFileSync(resolve(repoRoot, target.path), 'utf8'))
    problems.push(...ratchetGrowth(target, now, before))
  }
  return { problems, notes }
}

function resolveRef(argv: string[]): string | undefined {
  const flag = argv.indexOf('--base')
  if (flag !== -1) return argv[flag + 1]
  if (process.env.DSH_PROTECTED_BASE) return process.env.DSH_PROTECTED_BASE
  return process.env.GITHUB_BASE_REF ? `origin/${process.env.GITHUB_BASE_REF}` : undefined
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  const ref = resolveRef(process.argv.slice(2))
  if (ref === undefined) {
    console.error('verify-baseline-ratchet: no protected base; pass --base <ref> or set DSH_PROTECTED_BASE.')
    process.exit(1)
  }
  try {
    const { problems, notes } = verifyBaselineRatchet(root, ref)
    for (const note of notes) console.log(`verify-baseline-ratchet: ${note}`)
    if (problems.length > 0) {
      console.error(`verify-baseline-ratchet: ${String(problems.length)} baseline(s) grew against ${ref}:\n${problems.map(problem => `  ${problem}`).join('\n')}`)
      console.error('Fix the new violations instead of recording them. Raising a baseline needs a separate reviewed change.')
      process.exit(1)
    }
    console.log(`verify-baseline-ratchet: no baseline grew against ${ref}.`)
  } catch (error) {
    console.error(`verify-baseline-ratchet: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)
  }
}
