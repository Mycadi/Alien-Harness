/** Deterministic content hashing for candidates and their review evidence. @module @deepseek-ai/dsh-plugin-authoring */

import { createHash } from 'node:crypto'
import type { AuthoringCandidate, AuthoringFile } from './types.ts'

/**
 * Hash one candidate file set. The digest covers each file's path and content
 * in path order, so any edit, addition, or removal changes it. Duplicate paths
 * are rejected before hashing by the caller's file validation.
 * @param files - the staged file set.
 * @returns the lowercase SHA-256 hex digest of the canonical file set.
 */
export function hashFileSet(files: readonly AuthoringFile[]): string {
  const entries = files
    .map(file => [file.path, file.content] as const)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex')
}

/**
 * Digest the evidence a human reviews at submission: package identity, the
 * installed base, the candidate content hash, the passing test hash, and the
 * authoring origin. Approval recomputes this and refuses when it no longer
 * matches, so any change to the bound evidence invalidates the review.
 * @param record - the candidate whose bound evidence is digested.
 * @returns the lowercase SHA-256 hex digest of the review evidence.
 */
export function reviewDigest(record: Pick<AuthoringCandidate, 'packageName' | 'baseHash' | 'candidateHash' | 'tests' | 'origin'>): string {
  const { origin } = record
  return createHash('sha256').update(JSON.stringify([
    record.packageName,
    record.baseHash,
    record.candidateHash,
    record.tests?.hash ?? null,
    [origin.sessionId, origin.agentId, origin.toolCallId ?? null],
  ])).digest('hex')
}
