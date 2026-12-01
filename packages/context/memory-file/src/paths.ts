/**
 * Paths and naming for the workspace file-memory tree.
 *
 * The tree lives under `<dsh home>/memory/workspaces/<sha256-of-canonical-workspace-path>/`,
 * so each canonical workspace spelling owns exactly one directory and a
 * non-existent workspace still hashes to a stable location.
 * @module @deepseek-ai/dsh-memory-file/paths
 */

import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

/** Index file name; the only file injected into the model context. */
export const INDEX_FILE = 'MEMORY.md'

/** Accepted memory file names: a bare `*.md` name, no separators. */
export const MEMORY_FILE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}\.md$/u

/** Directory name of the memory tree under the harness home. */
export const MEMORY_DIR_NAME = 'memory'

/** Directory name of the per-workspace memory directories under the memory tree. */
export const WORKSPACES_DIR_NAME = 'workspaces'

/**
 * Lowercase hex SHA-256 of a string.
 * @param text - input text.
 * @returns the 64-character hex digest.
 */
export function sha256Hex(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

/**
 * Whether a name is a bare memory file name with no directory component.
 * @param name - candidate file name.
 * @returns `true` when the name matches {@link MEMORY_FILE_PATTERN}.
 */
export function isMemoryFileName(name: string): boolean {
  return MEMORY_FILE_PATTERN.test(name)
}

/**
 * Resolve a path to its native canonical spelling, tolerating a missing suffix.
 *
 * The native resolver collapses Windows 8.3 short names and symlinks so two
 * spellings of one workspace hash to one memory tree. When the path does not
 * exist, its deepest existing ancestor is resolved and the missing suffix is
 * re-joined, so a workspace that is created later keeps the same directory.
 * @param path - workspace or home path.
 * @returns the absolute canonical path.
 * @throws when the path resolves through an error other than absence.
 */
export function canonicalPath(path: string): string {
  const absolute = resolve(path)
  try {
    return realpathSync.native(absolute)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    const parent = dirname(absolute)
    /* v8 ignore next -- a filesystem root exists, so traversal resolves before this guard */
    if (parent === absolute) throw error
    return join(canonicalPath(parent), relative(parent, absolute))
  }
}

/**
 * Root of the whole file-memory tree under a harness home.
 * @param home - harness home directory.
 * @returns `<canonical-home>/memory`.
 */
export function memoryRoot(home: string): string {
  return join(canonicalPath(home), MEMORY_DIR_NAME)
}

/**
 * One workspace's memory directory.
 * @param home - harness home directory.
 * @param workspace - session working directory; canonicalized before hashing.
 * @returns `<home>/memory/workspaces/<sha256-of-canonical-workspace-path>`.
 */
export function workspaceMemoryDir(home: string, workspace: string): string {
  return join(memoryRoot(home), WORKSPACES_DIR_NAME, sha256Hex(canonicalPath(workspace)))
}
