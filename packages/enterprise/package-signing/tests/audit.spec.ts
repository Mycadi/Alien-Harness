import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { AuditLog, type AuditEvent } from '../src/index.ts'

const roots: string[] = []
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })

const event = (name: string): AuditEvent => ({
  at: '2026-01-01T00:00:00.000Z', name, version: '1.0.0', spec: name, treeDigest: null, outcome: 'admitted', publisher: null,
})

async function root(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'signing-audit-'))
  roots.push(dir)
  return dir
}

describe('AuditLog', () => {
  it('creates its directory and appends one line per event in call order', async () => {
    const path = join(await root(), 'nested', 'audit.jsonl')
    const log = new AuditLog(path)
    await log.prepare()
    await Promise.all([log.append(event('a')), log.append(event('b')), log.append(event('c'))])
    const lines = (await readFile(path, 'utf8')).split('\n')
    expect(lines.at(-1)).toBe('')
    expect(lines.slice(0, -1).map(line => (JSON.parse(line) as AuditEvent).name)).toEqual(['a', 'b', 'c'])
  })

  it('keeps earlier lines when it appends again', async () => {
    const path = join(await root(), 'audit.jsonl')
    await new AuditLog(path).append(event('a'))
    await new AuditLog(path).append(event('b'))
    expect((await readFile(path, 'utf8')).trim().split('\n')).toHaveLength(2)
  })

  it('refuses a directory it cannot create and a file it cannot write, and keeps writing afterwards', async () => {
    const dir = await root()
    const blocker = join(dir, 'blocker')
    await writeFile(blocker, '')
    await expect(new AuditLog(join(blocker, 'audit.jsonl')).prepare()).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_AUDIT' })
    const log = new AuditLog(join(dir, 'missing', 'audit.jsonl'))
    await expect(log.append(event('a'))).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_AUDIT' })
    await log.prepare()
    await expect(log.append(event('b'))).resolves.toBeUndefined()
  })
})
