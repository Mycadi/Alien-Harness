import { generateKeyPairSync } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { canonicalJson, parseKeys, readCatalog, signCatalog, type CatalogStatement } from '../src/index.ts'

const roots: string[] = []
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })

const pair = generateKeyPairSync('ed25519')
const publicPem = pair.publicKey.export({ type: 'spki', format: 'pem' }).toString()
const privatePem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
const digest = `sha256-${'a'.repeat(64)}`
const first = { name: 'pkg', version: '1.0.0', treeDigest: digest, publisher: 'Acme' }
const statement: CatalogStatement = { keyId: 'ops', issuedAt: '2026-01-01T00:00:00Z', entries: [first] }

async function file(text: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'signing-catalog-'))
  roots.push(root)
  const path = join(root, 'catalog.json')
  await writeFile(path, text)
  return path
}

const keys = () => parseKeys({ ops: publicPem })

describe('canonicalJson', () => {
  it('sorts keys at every depth and keeps array order', () => {
    expect(canonicalJson({ b: [2, { d: 1, c: null }], a: 'x' })).toBe('{"a":"x","b":[2,{"c":null,"d":1}]}')
  })
})

describe('parseKeys', () => {
  it('parses Ed25519 public keys', () => {
    expect([...keys().keys()]).toEqual(['ops'])
  })

  it('refuses text that is not a key and keys of another algorithm', () => {
    expect(() => parseKeys({ bad: 'nope' })).toThrow(expect.objectContaining({ code: 'PACKAGE_SIGNING_INVALID_CONFIG' }))
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' }).toString()
    expect(() => parseKeys({ rsa })).toThrow(expect.objectContaining({ code: 'PACKAGE_SIGNING_INVALID_CONFIG' }))
  })
})

describe('readCatalog', () => {
  it('returns the entries of a catalog signed by a trusted key', async () => {
    const path = await file(JSON.stringify(signCatalog(statement, privatePem)))
    expect(await readCatalog(path, keys())).toEqual(statement.entries)
  })

  it('refuses a catalog whose statement was edited after signing', async () => {
    const signed = signCatalog(statement, privatePem)
    const edited = { ...signed, statement: { ...signed.statement, entries: [{ ...first, publisher: 'Mallory' }] } }
    await expect(readCatalog(await file(JSON.stringify(edited)), keys())).rejects.toMatchObject({
      code: 'PACKAGE_SIGNING_CATALOG', message: expect.stringContaining('signature does not match') as string,
    })
  })

  it('refuses a catalog signed by a key the operator did not configure', async () => {
    const other = generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
    const forged = signCatalog(statement, other)
    await expect(readCatalog(await file(JSON.stringify(forged)), keys())).rejects.toMatchObject({
      message: expect.stringContaining('signature does not match') as string,
    })
    const unknown = signCatalog({ ...statement, keyId: 'other' }, privatePem)
    await expect(readCatalog(await file(JSON.stringify(unknown)), keys())).rejects.toMatchObject({
      message: expect.stringContaining('unknown key "other"') as string,
    })
  })

  it('refuses a file that is missing, oversized, not JSON, or not a catalog', async () => {
    await expect(readCatalog(join(tmpdir(), 'signing-no-such-catalog.json'), keys())).rejects.toMatchObject({
      message: expect.stringContaining('cannot be read') as string,
    })
    await expect(readCatalog(await file('x'.repeat(1024 * 1024 + 1)), keys())).rejects.toMatchObject({
      message: expect.stringContaining('larger than 1 MiB') as string,
    })
    await expect(readCatalog(await file('not json'), keys())).rejects.toMatchObject({
      message: expect.stringContaining('not a valid signed catalog') as string,
    })
    const badDigest = { statement: { ...statement, entries: [{ ...first, treeDigest: 'abc' }] }, signature: 'AA==' }
    await expect(readCatalog(await file(JSON.stringify(badDigest)), keys())).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_CATALOG' })
    const badDate = { statement: { ...statement, issuedAt: 'yesterday' }, signature: 'AA==' }
    await expect(readCatalog(await file(JSON.stringify(badDate)), keys())).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_CATALOG' })
  })
})
