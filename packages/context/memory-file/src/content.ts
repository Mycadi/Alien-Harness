/**
 * Memory file values, size limits, and index truncation.
 * @module @deepseek-ai/dsh-memory-file/content
 */

import type { ResolvedConfig } from './config.ts'
import { MemoryError } from './error.ts'
import { INDEX_FILE, sha256Hex } from './paths.ts'

/** A memory file as stored, with derived size facts. */
export interface MemoryFile {
  /** Bare file name (the index or a topic file). */
  readonly name: string
  /** Exact stored text. */
  readonly content: string
  /** SHA-256 hex of {@link MemoryFile.content}. */
  readonly hash: string
  /** UTF-8 byte length of {@link MemoryFile.content}. */
  readonly bytes: number
  /** Line count; `0` for empty content. */
  readonly lines: number
}

/**
 * Build a {@link MemoryFile} with its content hash and size facts.
 * @param name - bare file name.
 * @param content - exact stored text.
 * @returns the derived file value.
 */
export function memoryFile(name: string, content: string): MemoryFile {
  return Object.freeze({
    name,
    content,
    hash: sha256Hex(content),
    bytes: Buffer.byteLength(content),
    lines: content.length === 0 ? 0 : content.split('\n').length,
  })
}

/**
 * A revision over every stored file: it changes when any file is added,
 * removed, or rewritten, and is stable otherwise.
 * @param files - stored files.
 * @returns SHA-256 hex over the ordered name/hash pairs.
 */
export function memoryRevision(files: readonly MemoryFile[]): string {
  return sha256Hex(JSON.stringify(files.map(file => [file.name, file.hash])))
}

/**
 * Reject a file that exceeds its own limit.
 * @param file - candidate file.
 * @param limits - resolved configuration.
 * @throws {MemoryError} `MEMORY_CONSOLIDATION_REQUIRED` when the index exceeds
 *   `indexMaxBytes` or `indexMaxLines`, or a topic exceeds `topicMaxBytes`.
 */
export function validateMemoryFile(file: MemoryFile, limits: ResolvedConfig): void {
  const index = file.name === INDEX_FILE
  const exceeds = index
    ? file.bytes > limits.indexMaxBytes || file.lines > limits.indexMaxLines
    : file.bytes > limits.topicMaxBytes
  if (exceeds) {
    throw new MemoryError(
      `memory file ${file.name} exceeds its size limit; consolidate it instead of appending`,
      'MEMORY_CONSOLIDATION_REQUIRED',
    )
  }
}

/**
 * Cut the index text to at most `maxBytes` at a whole line, appending a closing
 * notice that names how much was left out and from which line. Bytes beyond the
 * cut are never shown; a single line that does not fit is omitted whole.
 * @param content - full index text.
 * @param maxBytes - UTF-8 byte cap for the returned text.
 * @param notice - builds the closing line from the omitted line count, the first
 *   omitted line number, and the omitted byte count.
 * @param brief - notice substituted when even the closing line does not fit.
 * @returns the fitted text and whether anything was omitted.
 */
export function fitIndex(
  content: string,
  maxBytes: number,
  notice: (omittedLines: number, firstOmittedLine: number, omittedBytes: number) => string,
  brief: string,
): { content: string; omitted: boolean } {
  const totalBytes = Buffer.byteLength(content)
  if (totalBytes <= maxBytes) return { content, omitted: false }
  const lines = content.split('\n')
  // Reserve room for the longest plausible notice before choosing the cut, so
  // the line is written once for where the cut actually falls.
  const reserved = Buffer.byteLength(notice(lines.length, lines.length, totalBytes))
  const room = Math.max(0, maxBytes - reserved)
  let used = 0
  let taken = 0
  for (const line of lines) {
    const cost = Buffer.byteLength(line) + (taken === 0 ? 0 : 1)
    if (used + cost > room) break
    used += cost
    taken += 1
  }
  const shown = lines.slice(0, taken).join('\n')
  const omittedBytes = totalBytes - Buffer.byteLength(shown)
  const text = `${shown}${taken === 0 ? '' : '\n'}${notice(lines.length - taken, taken + 1, omittedBytes)}`
  return { content: Buffer.byteLength(text) <= maxBytes ? text : brief, omitted: true }
}
