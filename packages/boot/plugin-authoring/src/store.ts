/** Durable candidate storage: atomic record and tree writes with traversal-safe reads. @module @deepseek-ai/dsh-plugin-authoring */

import { lstat, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import z from '@deepseek-ai/schemastery'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { PluginAuthoringError } from './error.ts'
import { assertCandidateId, assertSafeRelativePath, CANDIDATE_ID_PATTERN } from './paths.ts'
import {
  AUTHORING_STATES,
  CandidateId,
  type AuthoringCandidate,
  type AuthoringFile,
  type AuthoringOrigin,
  type AuthoringTests,
} from './types.ts'

/** Directory name of one candidate's staged tree under its record directory. */
const TREE_DIRECTORY = 'tree'

/** File name of one candidate's durable record. */
const RECORD_FILE = 'record.json'

/** Permission bits for staged files and the record. */
const FILE_MODE = 0o600

/** Permission bits for directories the store creates. */
const DIRECTORY_MODE = 0o700

const originSchema = z.object({
  sessionId: z.string().required(),
  agentId: z.string().required(),
  toolCallId: z.string(),
})

const testsSchema = z.object({
  hash: z.string().required(),
  state: z.union(['passed', 'failed'] as const).required(),
  output: z.string().required(),
  completedAt: z.string().required(),
})

// Nullable evidence fields are optional-but-nullable: schemastery `required()`
// rejects null, and these fields legitimately hold null before review.
const recordSchema = z.object({
  candidateId: z.string().pattern(CANDIDATE_ID_PATTERN).required(),
  packageName: z.string().required(),
  candidateHash: z.string().required(),
  baseHash: z.union([z.string(), z.const(null)]),
  reviewHash: z.union([z.string(), z.const(null)]),
  tests: z.union([testsSchema, z.const(null)]),
  origin: originSchema.required(),
  reviewer: z.union([z.string(), z.const(null)]),
  state: z.union([...AUTHORING_STATES]).required(),
  message: z.string().required(),
  createdAt: z.number().required(),
})

/**
 * Validate one record read from the durable boundary and project it into the
 * public {@link AuthoringCandidate} type.
 * @param value - the parsed JSON value read from `record.json`.
 * @returns the validated candidate record.
 * @throws {PluginAuthoringError} `INVALID_CANDIDATE` when the record is malformed.
 */
export function parseRecord(value: unknown): AuthoringCandidate {
  let stored: Record<string, unknown>
  try {
    stored = recordSchema(value as Record<string, unknown> | null)
  } catch (error) {
    throw new PluginAuthoringError('stored candidate record is malformed', 'INVALID_CANDIDATE', { cause: error })
  }
  const rawOrigin = stored['origin'] as { sessionId: string; agentId: string; toolCallId?: string }
  const origin: AuthoringOrigin = {
    sessionId: rawOrigin.sessionId,
    agentId: rawOrigin.agentId,
    ...rawOrigin.toolCallId === undefined ? {} : { toolCallId: rawOrigin.toolCallId },
  }
  const rawTests = (stored['tests'] ?? null) as ({ hash: string; state: 'passed' | 'failed'; output: string; completedAt: string } | null)
  const tests: AuthoringTests | null = rawTests === null ? null : {
    hash: rawTests.hash,
    state: rawTests.state,
    output: rawTests.output,
    completedAt: rawTests.completedAt,
  }
  return {
    candidateId: CandidateId(stored['candidateId'] as string),
    packageName: stored['packageName'] as string,
    candidateHash: stored['candidateHash'] as string,
    baseHash: (stored['baseHash'] ?? null) as string | null,
    reviewHash: (stored['reviewHash'] ?? null) as string | null,
    tests,
    origin,
    reviewer: (stored['reviewer'] ?? null) as string | null,
    state: stored['state'] as AuthoringCandidate['state'],
    message: stored['message'] as string,
    createdAt: stored['createdAt'] as number,
  }
}

/** One stored candidate's record plus the on-disk tree that backs it. */
export class CandidateStore {
  /**
   * @param root - absolute directory holding every candidate's subdirectory.
   */
  constructor(private readonly root: string) {}

  /**
   * Absolute directory of one candidate.
   * @param id - the candidate id.
   * @returns the candidate's record-and-tree directory.
   */
  directoryOf(id: CandidateId): string {
    assertCandidateId(id)
    return join(this.root, id)
  }

  /**
   * Absolute path of one candidate's staged tree.
   * @param id - the candidate id.
   * @returns the directory holding the candidate's files.
   */
  treePath(id: CandidateId): string {
    return join(this.directoryOf(id), TREE_DIRECTORY)
  }

  /**
   * Whether a record already exists for the id.
   * @param id - the candidate id.
   * @returns `true` when `record.json` exists.
   */
  async has(id: CandidateId): Promise<boolean> {
    try {
      await readFile(this.recordPath(id), 'utf8')
      return true
    } catch (error) {
      if (isMissing(error)) return false
      throw error
    }
  }

  /**
   * Read and validate one candidate record.
   * @param id - the candidate id.
   * @returns the validated record.
   * @throws {PluginAuthoringError} `CANDIDATE_NOT_FOUND` when absent, `INVALID_CANDIDATE` when malformed.
   */
  async readRecord(id: CandidateId): Promise<AuthoringCandidate> {
    let text: string
    try {
      text = await readFile(this.recordPath(id), 'utf8')
    } catch (error) {
      if (isMissing(error)) {
        throw new PluginAuthoringError(`candidate "${id}" was not found`, 'CANDIDATE_NOT_FOUND', { cause: error })
      }
      throw error
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      throw new PluginAuthoringError(`candidate "${id}" record is not valid JSON`, 'INVALID_CANDIDATE', { cause: error })
    }
    return parseRecord(parsed)
  }

  /**
   * Atomically replace one candidate record.
   * @param record - the complete next record.
   */
  async writeRecord(record: AuthoringCandidate): Promise<void> {
    await writeFileAtomic(this.recordPath(record.candidateId), `${JSON.stringify(record, null, 2)}\n`,
      { mode: FILE_MODE, dirMode: DIRECTORY_MODE })
  }

  /**
   * Read one candidate's staged tree, rejecting symbolic links.
   * @param id - the candidate id.
   * @returns the candidate's files with candidate-relative paths.
   * @throws {PluginAuthoringError} `SYMLINK_REJECTED` when an entry is a symbolic link.
   */
  async readTree(id: CandidateId): Promise<AuthoringFile[]> {
    const files: AuthoringFile[] = []
    await readTreeDirectory(this.treePath(id), '', files)
    return files
  }

  /**
   * Replace one candidate's staged tree with the given files, validating every
   * path before writing any of them.
   * @param id - the candidate id.
   * @param files - the complete next file set.
   */
  async writeTree(id: CandidateId, files: readonly AuthoringFile[]): Promise<void> {
    for (const file of files) assertSafeRelativePath(file.path)
    const tree = this.treePath(id)
    await rm(tree, { recursive: true, force: true })
    for (const file of files) {
      await writeFileAtomic(join(tree, ...file.path.split('/')), file.content,
        { mode: FILE_MODE, dirMode: DIRECTORY_MODE })
    }
  }

  /**
   * List the ids of every stored candidate.
   * @returns candidate ids in directory order, or an empty list when none exist.
   */
  async listIds(): Promise<CandidateId[]> {
    let entries
    try {
      entries = await readdir(this.root, { withFileTypes: true })
    } catch (error) {
      if (isMissing(error)) return []
      throw error
    }
    return entries
      .filter(entry => entry.isDirectory() && CANDIDATE_ID_PATTERN.test(entry.name))
      .map(entry => CandidateId(entry.name))
  }

  private recordPath(id: CandidateId): string {
    return join(this.directoryOf(id), RECORD_FILE)
  }
}

/** Whether an error is the filesystem's not-found condition. */
function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
}

/** Recursively collect regular files, rejecting symbolic links. */
async function readTreeDirectory(directory: string, prefix: string, out: AuthoringFile[]): Promise<void> {
  const entries = await readdir(directory)
  for (const entry of entries) {
    const absolute = join(directory, entry)
    // lstat is authoritative: a Windows readdir Dirent can report a symbolic link as a plain entry.
    const info = await lstat(absolute)
    if (info.isSymbolicLink()) {
      throw new PluginAuthoringError(`candidate tree entry "${prefix}${entry}" is a symbolic link`, 'SYMLINK_REJECTED')
    }
    if (info.isDirectory()) {
      await readTreeDirectory(absolute, `${prefix}${entry}/`, out)
    } else {
      out.push({ path: `${prefix}${entry}`, content: await readFile(absolute, 'utf8') })
    }
  }
}
