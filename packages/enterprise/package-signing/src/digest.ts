/**
 * Content digest of an installed package directory.
 * @module @deepseek-ai/dsh-package-signing/digest
 */

import { createHash } from 'node:crypto'
import { lstat, readdir, readFile, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { PackageSigningError } from './error.ts'

/** Names of directories that are never part of a package's own content. */
const SKIPPED_DIRECTORIES: readonly string[] = ['node_modules', '.git']

/** Bounds of one tree walk. */
export interface DigestLimits {
  /** Most files the tree may hold before it is refused. */
  maxFiles: number
  /** Most bytes the tree's files may hold before it is refused. */
  maxBytes: number
}

/**
 * Hash an installed package directory. The digest covers each file's relative path (forward slashes, sorted by code
 * unit) and its SHA-256, so renaming, adding, removing, or editing a file changes it. File modes, timestamps, and
 * empty directories are not covered. `node_modules` and `.git` directories are skipped at every depth.
 * @param directory - the package directory; a link to it is followed once.
 * @param limits - bounds on the number of files and total bytes.
 * @returns `sha256-` followed by 64 lowercase hexadecimal digits.
 * @throws PackageSigningError `PACKAGE_SIGNING_TREE` for a link or special file inside the tree, or a tree beyond the limits.
 */
export async function treeDigest(directory: string, limits: DigestLimits): Promise<string> {
  const root = await realpath(directory)
  const lines: string[] = []
  let files = 0
  let bytes = 0
  const walk = async (relative: string): Promise<void> => {
    const entries = await readdir(join(root, relative), { withFileTypes: true })
    for (const entry of entries) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.includes(entry.name)) await walk(path)
        continue
      }
      if (!entry.isFile()) throw new PackageSigningError(`package tree holds a link or special file at ${path}`, 'PACKAGE_SIGNING_TREE')
      files += 1
      if (files > limits.maxFiles) throw new PackageSigningError(`package tree holds more than ${limits.maxFiles} files`, 'PACKAGE_SIGNING_TREE')
      const full = join(root, path)
      bytes += (await lstat(full)).size
      if (bytes > limits.maxBytes) throw new PackageSigningError(`package tree holds more than ${limits.maxBytes} bytes`, 'PACKAGE_SIGNING_TREE')
      lines.push(`${path}\0${createHash('sha256').update(await readFile(full)).digest('hex')}\n`)
    }
  }
  await walk('')
  const hash = createHash('sha256')
  for (const line of lines.sort()) hash.update(line)
  return `sha256-${hash.digest('hex')}`
}
