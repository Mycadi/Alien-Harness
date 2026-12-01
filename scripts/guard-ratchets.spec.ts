import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { inventoryTotal, ratchetGrowth, RATCHET_TARGETS } from './baseline-ratchet.ts'
import { checkAllowances, scanText, type SecretFindings } from './secret-scan.ts'
import { protectedBase, verifyBaselineRatchet } from './verify-baseline-ratchet.ts'
import { verifySecrets } from './verify-secrets.ts'

// Credential shapes are assembled at run time so this file does not trip the repository scan it tests.
const awsKey = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('')
const pemHeader = ['-----BEGIN RSA ', 'PRIVATE KEY-----'].join('')

describe('scanText', () => {
  it('counts matching lines per rule', () => {
    const counts = scanText(`ok\nkey ${awsKey}\n${pemHeader}\nkey ${awsKey}`)
    expect(Object.fromEntries(counts)).toEqual({ 'aws-access-key-id': 2, 'private-key-block': 1 })
  })

  it('ignores escaped control characters and clean text', () => {
    expect(scanText('plain text with \\n escapes\r\nand more').size).toBe(0)
  })
})

describe('checkAllowances', () => {
  const finding = (path: string, rule: string, count: number): SecretFindings => new Map([[path, new Map([[rule, count]])]])
  const entry = { path: 'a.ts', rule: 'aws-access-key-id', count: 1, reason: 'fixture' }

  it('passes an exact match', () => {
    expect(checkAllowances(finding('a.ts', 'aws-access-key-id', 1), [entry])).toEqual([])
  })

  it('reports unlisted, changed-count, stale, duplicate, and invalid entries', () => {
    expect(checkAllowances(finding('b.ts', 'aws-access-key-id', 1), [])).toEqual(['b.ts: 1 aws-access-key-id match(es) not allowlisted'])
    expect(checkAllowances(finding('a.ts', 'aws-access-key-id', 2), [entry]))
      .toEqual(['a.ts: aws-access-key-id matches 2 time(s), allowlist says 1'])
    expect(checkAllowances(new Map(), [entry])).toEqual(['stale allowance: a.ts (aws-access-key-id) no longer matches'])
    expect(checkAllowances(finding('a.ts', 'aws-access-key-id', 1), [entry, entry])).toEqual(['duplicate allowance: a.ts (aws-access-key-id)'])
    expect(checkAllowances(finding('a.ts', 'aws-access-key-id', 1), [{ ...entry, reason: ' ' }]))
      .toEqual(['invalid allowance: a.ts (aws-access-key-id) needs a positive count and a reason'])
    expect(checkAllowances(finding('a.ts', 'aws-access-key-id', 1), [{ ...entry, count: 0 }]))
      .toEqual(['invalid allowance: a.ts (aws-access-key-id) needs a positive count and a reason',
        'a.ts: aws-access-key-id matches 1 time(s), allowlist says 0'])
  })
})

describe('ratchetGrowth', () => {
  const inventory = { path: 'x.json', kind: 'inventory' } as const
  const ceilings = { path: 'y.json', kind: 'ceilings' } as const

  it('totals numeric leaves', () => {
    expect(inventoryTotal({ a: { h: 2, i: 1 }, b: { h: 4 }, c: 'text', d: null })).toBe(7)
    expect(inventoryTotal('text')).toBe(0)
  })

  it('allows an inventory to shrink or move keys but not grow', () => {
    expect(ratchetGrowth(inventory, { moved: { h: 2 } }, { old: { h: 2 }, other: { h: 1 } })).toEqual([])
    expect(ratchetGrowth(inventory, { a: { h: 4 } }, { a: { h: 3 } })).toEqual(['x.json: recorded violations grew from 3 to 4'])
  })

  it('rejects a risen ceiling but allows new keys and lower ceilings', () => {
    expect(ratchetGrowth(ceilings, { a: 5, fresh: 9 }, { a: 5, gone: 1 })).toEqual([])
    expect(ratchetGrowth(ceilings, { a: 4 }, { a: 5 })).toEqual([])
    expect(ratchetGrowth(ceilings, { a: 6 }, { a: 5 })).toEqual(['y.json: ceiling for a rose from 5 to 6'])
  })

  it('lists existing baseline files', () => {
    expect(RATCHET_TARGETS.length).toBeGreaterThan(0)
  })
})

describe('git-backed checks', () => {
  const directories: string[] = []
  afterEach(() => {
    for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
  })

  function repository(): string {
    const directory = mkdtempSync(join(tmpdir(), 'ratchet-'))
    directories.push(directory)
    const git = (...args: string[]): void => {
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: directory, stdio: 'ignore' })
    }
    git('init', '-q', '-b', 'main')
    mkdirSync(join(directory, 'scripts'))
    writeFileSync(join(directory, 'scripts/empty-catch.baseline.json'), '{"a.ts":{"h":1}}')
    writeFileSync(join(directory, 'scripts/secret-scan.allowlist.json'), '[]')
    writeFileSync(join(directory, 'clean.ts'), 'export const x = 1\n')
    git('add', '.')
    git('commit', '-q', '-m', 'base')
    git('branch', 'protected')
    return directory
  }

  it('fails closed when the protected base cannot be resolved', () => {
    const directory = repository()
    expect(() => protectedBase(directory, 'origin/missing')).toThrow(/cannot resolve protected base origin\/missing/)
  })

  it('passes an unchanged baseline and notes files absent at the base', () => {
    const directory = repository()
    const { problems, notes } = verifyBaselineRatchet(directory, 'protected')
    expect(problems).toEqual([])
    expect(notes).toContain(`scripts/no-unknown-casts.baseline.json: absent at ${protectedBase(directory, 'protected').slice(0, 10)}, not compared`)
  })

  it('reports a baseline that grew after the base', () => {
    const directory = repository()
    writeFileSync(join(directory, 'scripts/empty-catch.baseline.json'), '{"a.ts":{"h":3}}')
    expect(verifyBaselineRatchet(directory, 'protected').problems)
      .toEqual(['scripts/empty-catch.baseline.json: recorded violations grew from 1 to 3'])
  })

  it('scans tracked and untracked files and skips deleted and oversized ones', () => {
    const directory = repository()
    expect(verifySecrets(directory)).toEqual([])
    writeFileSync(join(directory, 'leak.ts'), `export const key = '${awsKey}'\n`)
    writeFileSync(join(directory, 'big.ts'), `//${'x'.repeat(2 * 1024 * 1024)}\n${awsKey}\n`)
    rmSync(join(directory, 'clean.ts'))
    expect(verifySecrets(directory)).toEqual(['leak.ts: 1 aws-access-key-id match(es) not allowlisted'])
  })
})
