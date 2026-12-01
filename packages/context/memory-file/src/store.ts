/**
 * Durable storage for one workspace memory directory: atomic writes, per-store
 * serialization, compare-and-swap, and size checks.
 * @module @deepseek-ai/dsh-memory-file/store
 */

import { randomUUID } from 'node:crypto'
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import type { ResolvedConfig } from './config.ts'
import { memoryFile, validateMemoryFile, type MemoryFile } from './content.ts'
import { MemoryError } from './error.ts'
import { INDEX_FILE, isMemoryFileName } from './paths.ts'

/** Largest stored file the store reads; a bigger file is treated as corrupt. */
const MAX_FILE_BYTES = 1024 * 1024

/** Most files one workspace directory may hold before consolidation is required. */
const MAX_FILES = 128

/** The committed file plus the hash of the content it replaced. */
export interface MemoryCommit {
  /** The committed file. */
  readonly file: MemoryFile
  /** Hash of the previous stored content; the empty content's hash when the file was new. */
  readonly previousHash: string
}

/**
 * The files of one workspace memory directory. Reads are synchronous; writes run
 * one at a time after every earlier write, and publish through a synced
 * temporary file plus an atomic rename.
 */
export class MemoryStore {
  private tail: Promise<void> = Promise.resolve()

  /**
   * @param root - the workspace memory directory.
   */
  constructor(private readonly root: string) {}

  /** Create the memory directory with owner-only permissions if it does not exist. */
  ensure(): void {
    mkdirSync(this.root, { recursive: true, mode: 0o700 })
  }

  /**
   * Read one stored file.
   * @param name - bare memory file name.
   * @returns the stored file; empty content when it does not exist.
   * @throws {MemoryError} `MEMORY_INVALID_PATH` for a non-name, or
   *   `MEMORY_CONSOLIDATION_REQUIRED` when the stored file is implausibly large.
   */
  read(name: string): MemoryFile {
    if (!isMemoryFileName(name)) {
      throw new MemoryError(`invalid memory file name ${JSON.stringify(name)}`, 'MEMORY_INVALID_PATH')
    }
    const path = join(this.root, name)
    try {
      if (statSync(path).size > MAX_FILE_BYTES) {
        throw new MemoryError(`memory file ${name} is too large to read`, 'MEMORY_CONSOLIDATION_REQUIRED')
      }
      return memoryFile(name, readFileSync(path, 'utf8'))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return memoryFile(name, '')
      throw error
    }
  }

  /**
   * Read every stored file, index first then topic files in name order.
   * @returns the stored files, or an empty list when the directory does not exist.
   * @throws {MemoryError} `MEMORY_CONSOLIDATION_REQUIRED` when the directory holds too many files.
   */
  list(): MemoryFile[] {
    if (!existsSync(this.root)) return []
    const names = readdirSync(this.root).filter(name => name.endsWith('.md')).sort()
    if (names.length > MAX_FILES) {
      throw new MemoryError('the memory directory holds too many files; consolidate it', 'MEMORY_CONSOLIDATION_REQUIRED')
    }
    return names
      .sort((left, right) => Number(right === INDEX_FILE) - Number(left === INDEX_FILE))
      .map(name => this.read(name))
  }

  /**
   * Validate and commit one file under compare-and-swap.
   * @param candidate - the file to store.
   * @param baseHash - the hash the caller expects the current file to have; an
   *   omitted value skips the comparison.
   * @param limits - resolved configuration used for the size checks.
   * @param signal - cancellation checked before the rename.
   * @returns the committed file and the hash it replaced.
   * @throws {MemoryError} `MEMORY_CONFLICT` when the stored hash differs from
   *   `baseHash`, or `MEMORY_CONSOLIDATION_REQUIRED` when a size limit would be exceeded.
   */
  commit(
    candidate: MemoryFile,
    baseHash: string | undefined,
    limits: ResolvedConfig,
    signal: AbortSignal,
  ): Promise<MemoryCommit> {
    return this.serial(() => {
      signal.throwIfAborted()
      validateMemoryFile(candidate, limits)
      const current = this.read(candidate.name)
      if (baseHash !== undefined && current.hash !== baseHash) {
        throw new MemoryError(`memory file ${candidate.name} changed since it was read`, 'MEMORY_CONFLICT')
      }
      const others = this.list().filter(file => file.name !== candidate.name)
      const total = others.reduce((sum, file) => sum + file.bytes, 0) + candidate.bytes
      if (total > limits.totalMaxBytes) {
        throw new MemoryError('the workspace memory directory is full; consolidate it', 'MEMORY_CONSOLIDATION_REQUIRED')
      }
      this.writeAtomic(candidate.name, candidate.content)
      return { file: candidate, previousHash: current.hash }
    })
  }

  /** Publish content through a synced temporary file and an atomic rename. */
  private writeAtomic(name: string, content: string): void {
    this.ensure()
    const path = join(this.root, name)
    const temporary = `${path}.${randomUUID()}.tmp`
    const descriptor = openSync(temporary, 'wx', 0o600)
    try {
      writeFileSync(descriptor, content)
      fsyncSync(descriptor)
    } finally {
      closeSync(descriptor)
    }
    try {
      renameSync(temporary, path)
    } finally {
      rmSync(temporary, { force: true })
    }
  }

  /** Run one write after every earlier write of this store has finished. */
  private serial<T>(action: () => T): Promise<T> {
    const run = this.tail.then(action)
    this.tail = run.then(() => undefined, () => undefined)
    return run
  }
}
