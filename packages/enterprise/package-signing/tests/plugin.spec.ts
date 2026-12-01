import { generateKeyPairSync } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-plugin-manager'
import { afterEach, describe, expect, it } from 'vitest'
import * as signing from '../src/index.ts'
import { signCatalog, treeDigest } from '../src/index.ts'

const contexts: Context[] = []
const roots: string[] = []
afterEach(async () => {
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

const pair = generateKeyPairSync('ed25519')
const publicPem = pair.publicKey.export({ type: 'spki', format: 'pem' }).toString()
const privatePem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const limits = { maxFiles: 100, maxBytes: 1_000_000 }

interface Fixture {
  root: string
  directory: string
  catalogPath: string
  auditPath: string
  digest: string
}

async function fixture(): Promise<Fixture> {
  const root = await mkdtemp(join(tmpdir(), 'signing-plugin-'))
  roots.push(root)
  const directory = join(root, 'pkg')
  await mkdir(directory)
  await writeFile(join(directory, 'index.js'), 'export {}')
  const digest = await treeDigest(directory, limits)
  const catalogPath = join(root, 'catalog.json')
  const statement = { keyId: 'ops', issuedAt: '2026-01-01T00:00:00Z', entries: [{ name: 'pkg', version: '1.0.0', treeDigest: digest, publisher: 'Acme' }] }
  await writeFile(catalogPath, JSON.stringify(signCatalog(statement, privatePem)))
  return { root, directory, catalogPath, auditPath: join(root, 'logs', 'audit.jsonl'), digest }
}

function config(base: Fixture, overrides: Partial<signing.Config> = {}): signing.Config {
  return signing.Config({
    policy: 'enforce', catalogPath: base.catalogPath, keys: { ops: publicPem }, auditPath: base.auditPath, ...overrides,
  } as signing.Config)
}

async function load(settings: signing.Config): Promise<Context> {
  const ctx = new Context()
  contexts.push(ctx)
  await ctx.plugin(signing, settings)
  return ctx
}

const install = (base: Fixture, version: string | null = '1.0.0', name = 'pkg') =>
  ({ name, spec: name, directory: base.directory, ...version === null ? {} : { version } })

async function records(base: Fixture): Promise<signing.AuditEvent[]> {
  return (await readFile(base.auditPath, 'utf8')).trim().split('\n').map(line => JSON.parse(line) as signing.AuditEvent)
}

describe('enforce', () => {
  it('admits content the signed catalog lists and records the publisher', async () => {
    const base = await fixture()
    const ctx = await load(config(base))
    expect(await ctx.serial('plugin-manager/admit-install', install(base))).toBeUndefined()
    expect(await records(base)).toMatchObject([{ name: 'pkg', version: '1.0.0', outcome: 'admitted', publisher: 'Acme', treeDigest: base.digest }])
  })

  it('refuses content that differs from the catalog and records the refusal', async () => {
    const base = await fixture()
    const ctx = await load(config(base))
    await writeFile(join(base.directory, 'index.js'), 'export const stolen = true')
    expect(await ctx.serial('plugin-manager/admit-install', install(base))).toContain('differs from the content the catalog lists')
    expect(await records(base)).toMatchObject([{ outcome: 'refused', publisher: null }])
  })

  it('refuses a package or version the catalog does not list', async () => {
    const base = await fixture()
    const ctx = await load(config(base))
    expect(await ctx.serial('plugin-manager/admit-install', install(base, '2.0.0'))).toContain('pkg@2.0.0 is not in the catalog')
    expect(await ctx.serial('plugin-manager/admit-install', install(base, null))).toContain('pkg@unversioned is not in the catalog')
    expect(await ctx.serial('plugin-manager/admit-install', install(base, '1.0.0', 'other'))).toContain('other@1.0.0 is not in the catalog')
  })

  it('refuses when the tree cannot be digested, and when the catalog became unreadable after load', async () => {
    const base = await fixture()
    const ctx = await load(config(base))
    const gone = { ...install(base), directory: join(base.root, 'gone') }
    expect(await ctx.serial('plugin-manager/admit-install', gone)).toContain('ENOENT')
    await writeFile(base.catalogPath, 'tampered')
    expect(await ctx.serial('plugin-manager/admit-install', install(base))).toContain('not a valid signed catalog')
  })

  it('refuses an oversized package', async () => {
    const base = await fixture()
    const ctx = await load(config(base, { maxFiles: 1, maxBytes: 4 }))
    expect(await ctx.serial('plugin-manager/admit-install', install(base))).toContain('more than 4 bytes')
  })

  it('refuses without a record when the audit log fails and still reports the catalog reason', async () => {
    const base = await fixture()
    const ctx = await load(config(base))
    await rm(join(base.root, 'logs'), { recursive: true, force: true })
    await writeFile(join(base.root, 'logs'), 'a file where the directory was')
    await writeFile(join(base.directory, 'index.js'), 'changed')
    expect(await ctx.serial('plugin-manager/admit-install', install(base))).toContain('differs from the content')
  })

  it('refuses an install it cannot record even when the catalog approves it', async () => {
    const base = await fixture()
    const ctx = await load(config(base))
    await rm(join(base.root, 'logs'), { recursive: true, force: true })
    await writeFile(join(base.root, 'logs'), 'a file where the directory was')
    expect(await ctx.serial('plugin-manager/admit-install', install(base))).toContain('could not be recorded')
  })
})

describe('record', () => {
  it('admits everything and records what it saw, with or without a catalog', async () => {
    const base = await fixture()
    const ctx = await load(config(base, { policy: 'record' }))
    expect(await ctx.serial('plugin-manager/admit-install', install(base, '9.9.9'))).toBeUndefined()
    const bare = await load(signing.Config({ policy: 'record', auditPath: base.auditPath } as signing.Config))
    expect(await bare.serial('plugin-manager/admit-install', install(base, '9.9.9'))).toBeUndefined()
    const rows = await records(base)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ outcome: 'admitted', publisher: null, note: 'pkg@9.9.9 is not in the catalog' })
    expect(rows[1]).not.toHaveProperty('note')
  })

  it('records nothing when no audit path is set', async () => {
    const base = await fixture()
    const ctx = await load(signing.Config({ policy: 'record' } as signing.Config))
    expect(await ctx.serial('plugin-manager/admit-install', install(base))).toBeUndefined()
  })
})

describe('loading', () => {
  it('fails to load a configuration it cannot enforce', async () => {
    const base = await fixture()
    await expect(load(config(base, { catalogPath: '' }))).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_INVALID_CONFIG' })
    await expect(load(config(base, { keys: {} }))).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_INVALID_CONFIG' })
    await expect(load(config(base, { keys: { ops: 'not a key' } }))).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_INVALID_CONFIG' })
  })

  it('fails to load when the catalog does not verify', async () => {
    const base = await fixture()
    await writeFile(base.catalogPath, 'tampered')
    await expect(load(config(base))).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_CATALOG' })
  })

  it('defaults to enforce with no audit log and bounded trees', () => {
    expect(signing.Config({} as signing.Config)).toMatchObject({ policy: 'enforce', auditPath: '', maxFiles: 20_000 })
  })
})
