import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PackageSigningError, treeDigest } from '../src/index.ts'

const roots: string[] = []
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })

const limits = { maxFiles: 100, maxBytes: 1_000_000 }

async function tree(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'signing-digest-'))
  roots.push(root)
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(root, path, '..'), { recursive: true })
    await writeFile(join(root, path), text)
  }
  return root
}

describe('treeDigest', () => {
  it('is stable for equal content and independent of where the tree lives', async () => {
    const files = { 'package.json': '{}', 'lib/index.js': 'export {}' }
    const digest = await treeDigest(await tree(files), limits)
    expect(digest).toMatch(/^sha256-[a-f0-9]{64}$/)
    expect(await treeDigest(await tree(files), limits)).toBe(digest)
  })

  it('changes when a file is edited, renamed, added, or removed', async () => {
    const base = await treeDigest(await tree({ 'a.js': '1', 'b.js': '2' }), limits)
    expect(await treeDigest(await tree({ 'a.js': '1', 'b.js': '3' }), limits)).not.toBe(base)
    expect(await treeDigest(await tree({ 'a.js': '1', 'c.js': '2' }), limits)).not.toBe(base)
    expect(await treeDigest(await tree({ 'a.js': '1', 'b.js': '2', 'c.js': '' }), limits)).not.toBe(base)
    expect(await treeDigest(await tree({ 'a.js': '1' }), limits)).not.toBe(base)
  })

  it('skips node_modules and .git at every depth', async () => {
    const base = await treeDigest(await tree({ 'a.js': '1' }), limits)
    const extra = await tree({ 'a.js': '1', 'node_modules/dep/index.js': 'x', 'sub/node_modules/y.js': 'y', '.git/HEAD': 'ref' })
    expect(await treeDigest(extra, limits)).toBe(base)
  })

  it('follows a link to the package directory once', async () => {
    const real = await tree({ 'a.js': '1' })
    const holder = await mkdtemp(join(tmpdir(), 'signing-link-'))
    roots.push(holder)
    await symlink(real, join(holder, 'pkg'), 'junction')
    expect(await treeDigest(join(holder, 'pkg'), limits)).toBe(await treeDigest(real, limits))
  })

  it('refuses a link inside the tree', async () => {
    const root = await tree({ 'a.js': '1' })
    const other = await tree({ 'b.js': '2' })
    await symlink(other, join(root, 'inner'), 'junction')
    await expect(treeDigest(root, limits)).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_TREE', message: expect.stringContaining('inner') as string })
  })

  it('refuses a tree beyond the file or byte limit', async () => {
    const root = await tree({ 'a.js': '12345', 'b.js': '12345' })
    await expect(treeDigest(root, { maxFiles: 1, maxBytes: 100 })).rejects.toBeInstanceOf(PackageSigningError)
    await expect(treeDigest(root, { maxFiles: 10, maxBytes: 9 })).rejects.toMatchObject({ code: 'PACKAGE_SIGNING_TREE' })
  })

  it('rejects a directory that does not exist', async () => {
    await expect(treeDigest(join(tmpdir(), 'signing-missing-directory'), limits)).rejects.toThrow()
  })
})
