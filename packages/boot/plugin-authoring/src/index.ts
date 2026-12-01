/**
 * Agent-authored plugin candidate staging with hash-bound evidence, human
 * review, and gated publication. Candidates are staged under the Harness home,
 * any edit invalidates their test and review evidence, and publication runs
 * only through the current profile's plugin manager after a human approval.
 * @module @deepseek-ai/dsh-plugin-authoring
 */

import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-subprocess'
import type {} from '@deepseek-ai/dsh-user-approval'
import type {} from '@deepseek-ai/dsh-app-boot'
import type {} from '@deepseek-ai/dsh-plugin-manager'
import { PluginAuthoringError } from './error.ts'
import { hashFileSet, reviewDigest } from './hash.ts'
import { assertSafeRelativePath } from './paths.ts'
import { CandidateStore } from './store.ts'
import {
  CandidateId,
  type AuthoringCandidate,
  type AuthoringCandidateSummary,
  type AuthoringEventKind,
  type AuthoringFile,
  type AuthoringOrigin,
  type AuthoringState,
  type PluginAuthoringCandidateEvent,
} from './types.ts'

export * from './types.ts'
export { PluginAuthoringError, PLUGIN_AUTHORING_ERROR_CODES, type PluginAuthoringErrorCode } from './error.ts'
export { CANDIDATE_ID_PATTERN, assertCandidateId, assertSafeRelativePath } from './paths.ts'
export { hashFileSet, reviewDigest } from './hash.ts'
export { CandidateStore, parseRecord } from './store.ts'

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /**
     * One log-only candidate lifecycle record: the candidate state after a
     * create, write, test, submission, approval, rejection, or publication
     * failure, with its bound hashes and origin. Never enters the model
     * surface or derived history; UIs and audits replay it from the log.
     */
    'plugin-authoring/candidate': PluginAuthoringCandidateEvent
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    pluginAuthoring: PluginAuthoringService
  }
}

/** Default relative directory under the Harness home holding staged candidates. */
export const DEFAULT_AUTHORING_DIRECTORY = 'authoring-candidates'

/** Default maximum files one candidate may stage. */
export const DEFAULT_MAX_FILES_PER_CANDIDATE = 64

/** Default maximum total UTF-8 bytes one candidate may stage. */
export const DEFAULT_MAX_CANDIDATE_BYTES = 128 * 1024

/** Default maximum candidates the store retains. */
export const DEFAULT_MAX_CANDIDATES = 128

/** Default maximum time one candidate test run may take, in milliseconds. */
export const DEFAULT_TEST_TIMEOUT_MS = 120_000

/** Default grace period handed to the subprocess provider when a test run is terminated, in milliseconds. */
export const DEFAULT_TEST_GRACE_MS = 5_000

/** Default maximum retained bytes of a test run's combined output. */
export const DEFAULT_OUTPUT_BYTES = 16 * 1024

/** Default package-manager executable used to run a candidate's `scripts.test`. */
export const DEFAULT_TEST_COMMAND = 'npm'

/** Attempts to allocate an unused candidate id before giving up. */
const ID_ATTEMPTS = 8

/** Candidate states that refuse further writes and testing. */
const TERMINAL_STATES: readonly AuthoringState[] = ['publishing', 'published', 'rejected', 'interrupted']

/** Whether a candidate in this state accepts no further content changes. */
function isTerminal(state: AuthoringState): boolean {
  return TERMINAL_STATES.includes(state)
}

/** Deployment-owned directory, staging quotas, and test-run limits. */
export interface Config {
  /** Directory holding staged candidates; a relative path resolves under the Harness home. Defaults to `authoring-candidates`. */
  directory?: string
  /** Maximum files one candidate may stage. Defaults to 64. */
  maxFilesPerCandidate?: number
  /** Maximum total UTF-8 bytes one candidate may stage. Defaults to 128 KiB. */
  maxCandidateBytes?: number
  /** Maximum candidates the store retains. Defaults to 128. */
  maxCandidates?: number
  /** Maximum time one candidate test run may take, in milliseconds. Defaults to 120000. */
  testTimeoutMs?: number
  /** Grace period handed to the subprocess provider when a test run is terminated, in milliseconds. Defaults to 5000. */
  testGraceMs?: number
  /** Maximum retained bytes of a test run's combined output. Defaults to 16384. */
  outputBytes?: number
  /** Package-manager executable used to run a candidate's `scripts.test`. Defaults to `npm`. */
  testCommand?: string
}

/** Cordis config for the authoring service, supplying every default. */
export const Config: z<Config> = z.object({
  directory: z.string().default(DEFAULT_AUTHORING_DIRECTORY),
  maxFilesPerCandidate: z.natural().min(1).default(DEFAULT_MAX_FILES_PER_CANDIDATE),
  maxCandidateBytes: z.natural().min(1).default(DEFAULT_MAX_CANDIDATE_BYTES),
  maxCandidates: z.natural().min(1).default(DEFAULT_MAX_CANDIDATES),
  testTimeoutMs: z.natural().min(1).default(DEFAULT_TEST_TIMEOUT_MS),
  testGraceMs: z.natural().min(1).default(DEFAULT_TEST_GRACE_MS),
  outputBytes: z.natural().min(1).default(DEFAULT_OUTPUT_BYTES),
  testCommand: z.string().min(1).default(DEFAULT_TEST_COMMAND),
})

/**
 * Stage and review agent-authored plugin candidates. Mutations are serialized
 * per candidate; reads recover interrupted publication and reset candidates
 * whose staged tree no longer matches their recorded hash.
 */
export class PluginAuthoringService extends Service {
  static Config: z<Config> = Config

  private readonly root: string
  private readonly store: CandidateStore
  private readonly maxFilesPerCandidate: number
  private readonly maxCandidateBytes: number
  private readonly maxCandidates: number
  private readonly testTimeoutMs: number
  private readonly testGraceMs: number
  private readonly outputBytes: number
  private readonly testCommand: string
  private readonly tails = new Map<string, Promise<unknown>>()

  /**
   * @param ctx - the context this service registers on.
   * @param config - directory, quotas, and test-run limits.
   * @throws {PluginAuthoringError} when a relative directory is configured without a profile context.
   */
  constructor(ctx: Context, config: Config) {
    super(ctx, 'pluginAuthoring')
    const resolved = config as Required<Config>
    this.maxFilesPerCandidate = resolved.maxFilesPerCandidate
    this.maxCandidateBytes = resolved.maxCandidateBytes
    this.maxCandidates = resolved.maxCandidates
    this.testTimeoutMs = resolved.testTimeoutMs
    this.testGraceMs = resolved.testGraceMs
    this.outputBytes = resolved.outputBytes
    this.testCommand = resolved.testCommand
    this.root = this.resolveRoot(resolved.directory)
    this.store = new CandidateStore(this.root)
  }

  /**
   * Stage one new candidate from a complete initial file set.
   * @param agent - the authoring agent; supplies the origin and receives the log-only event.
   * @param files - the candidate's complete initial files; must include `package.json`.
   * @param toolCallId - the model tool call performing the step, when one exists.
   * @returns the staged candidate in `draft`.
   * @throws {PluginAuthoringError} on an unsafe path, quota breach, or malformed `package.json`.
   */
  async create(agent: Agent, files: readonly AuthoringFile[], toolCallId?: string): Promise<AuthoringCandidate> {
    return this.serialize('create', async () => {
      this.assertFiles(files)
      const packageName = readPackageName(files)
      const existing = await this.store.listIds()
      if (existing.length >= this.maxCandidates) {
        throw new PluginAuthoringError(`candidate quota of ${this.maxCandidates} is reached`, 'CANDIDATE_QUOTA_EXCEEDED')
      }
      const candidateId = await this.freeId()
      const record: AuthoringCandidate = {
        candidateId,
        packageName,
        candidateHash: hashFileSet(files),
        baseHash: await this.currentBaseHash(packageName),
        reviewHash: null,
        tests: null,
        origin: originOf(agent, toolCallId),
        reviewer: null,
        state: 'draft',
        message: '',
        createdAt: Date.now(),
      }
      await this.store.writeTree(candidateId, files)
      await this.store.writeRecord(record)
      this.log(agent, 'created', record)
      return record
    })
  }

  /**
   * Replace one candidate's staged tree. The package identity must not change,
   * and the caller must present the candidate hash it last observed, so a
   * concurrent edit fails as stale. Any write clears test and review evidence
   * and returns the candidate to `draft`.
   * @param agent - the authoring agent.
   * @param candidateId - the candidate to edit.
   * @param expectedHash - the candidate hash the caller last observed.
   * @param files - the complete next file set.
   * @returns the candidate in `draft` with re-bound evidence.
   * @throws {PluginAuthoringError} on a terminal state, stale hash, unsafe path, quota breach, or changed identity.
   */
  async write(agent: Agent, candidateId: CandidateId, expectedHash: string, files: readonly AuthoringFile[]): Promise<AuthoringCandidate> {
    return this.serialize(candidateId, async () => {
      const record = await this.store.readRecord(candidateId)
      if (isTerminal(record.state)) {
        throw new PluginAuthoringError(`candidate is ${record.state} and accepts no further edits`, 'INVALID_CANDIDATE_STATE')
      }
      if (record.candidateHash !== expectedHash) throw staleCandidate()
      this.assertFiles(files)
      const packageName = readPackageName(files)
      if (packageName !== record.packageName) {
        throw new PluginAuthoringError('candidate package identity cannot change across writes', 'INVALID_CANDIDATE')
      }
      const next: AuthoringCandidate = {
        ...record,
        candidateHash: hashFileSet(files),
        state: 'draft',
        tests: null,
        reviewHash: null,
        reviewer: null,
        message: '',
      }
      await this.store.writeTree(candidateId, files)
      await this.store.writeRecord(next)
      this.log(agent, 'written', next)
      return next
    })
  }

  /**
   * Run a `draft` candidate's own `scripts.test` in a private copy of its
   * staged tree. A passing run moves the candidate to `tested` with test
   * evidence bound to the exact content hash; a failing run moves it to
   * `failed`.
   * @param agent - the authoring agent.
   * @param candidateId - the candidate to test.
   * @param expectedHash - the candidate hash the caller last observed.
   * @returns the candidate in `tested` or `failed`.
   * @throws {PluginAuthoringError} on a non-draft state, stale hash, missing `scripts.test`, or absent subprocess provider.
   */
  async test(agent: Agent, candidateId: CandidateId, expectedHash: string): Promise<AuthoringCandidate> {
    return this.serialize(candidateId, async () => {
      const record = await this.store.readRecord(candidateId)
      if (record.state !== 'draft') {
        throw new PluginAuthoringError(`candidate is ${record.state}; only a draft can be tested`, 'INVALID_CANDIDATE_STATE')
      }
      if (record.candidateHash !== expectedHash) throw staleCandidate()
      const files = await this.store.readTree(candidateId)
      if (hashFileSet(files) !== record.candidateHash) throw staleCandidate()
      assertTestScript(files)
      const result = await this.runCandidateTests(files)
      const next: AuthoringCandidate = {
        ...record,
        tests: {
          hash: record.candidateHash,
          state: result.state,
          output: result.output,
          completedAt: new Date().toISOString(),
        },
        state: result.state === 'passed' ? 'tested' : 'failed',
        message: result.state === 'passed' ? '' : 'candidate tests failed; edit and test again',
      }
      await this.store.writeRecord(next)
      this.log(agent, result.state === 'passed' ? 'tested' : 'failed', next)
      return next
    })
  }

  /**
   * Submit a `tested` candidate for human review. The candidate must be tested
   * with passing evidence bound to the exact content hash. Submission binds a
   * review digest over the identity, base, content hash, test hash, and origin.
   * @param agent - the authoring agent.
   * @param candidateId - the candidate to submit.
   * @param expectedHash - the candidate hash the caller last observed.
   * @returns the candidate in `review` with a bound review digest.
   * @throws {PluginAuthoringError} on a non-tested state or stale hash.
   */
  async submit(agent: Agent, candidateId: CandidateId, expectedHash: string): Promise<AuthoringCandidate> {
    return this.serialize(candidateId, async () => {
      const record = await this.store.readRecord(candidateId)
      if (record.state !== 'tested') {
        throw new PluginAuthoringError(`candidate is ${record.state}; only a tested candidate can be submitted`, 'INVALID_CANDIDATE_STATE')
      }
      if (record.candidateHash !== expectedHash || record.tests?.state !== 'passed' || record.tests.hash !== record.candidateHash) {
        throw staleCandidate()
      }
      const next: AuthoringCandidate = { ...record, reviewHash: reviewDigest(record), state: 'review', message: '' }
      await this.store.writeRecord(next)
      this.log(agent, 'submitted', next)
      return next
    })
  }

  /**
   * Approve a reviewed candidate and publish it through the current profile's
   * plugin manager. The candidate must be in `review` with matching content,
   * review, test, and base hashes, and a human answerer must grant the
   * approval. This method is meant for UI and RPC callers; the agent-facing
   * tools never invoke it. A publication failure returns the candidate to
   * `review` with its evidence intact.
   * @param agent - the approving agent; supplies the reviewer identity.
   * @param candidateId - the candidate to approve.
   * @param expectedHash - the reviewed candidate hash.
   * @param reviewHash - the reviewed review digest.
   * @param signal - cancellation for the approval request.
   * @returns the candidate in `published`.
   * @throws {PluginAuthoringError} on a non-review state, stale evidence, missing plugin manager, refused approval, or failed publication.
   */
  async approve(
    agent: Agent,
    candidateId: CandidateId,
    expectedHash: string,
    reviewHash: string,
    signal?: AbortSignal,
  ): Promise<AuthoringCandidate> {
    return this.serialize(candidateId, async () => {
      const record = await this.store.readRecord(candidateId)
      await this.assertReviewCurrent(candidateId, record, expectedHash, reviewHash)
      const manager = this.ctx.get('pluginManager')
      if (manager === undefined) {
        throw new PluginAuthoringError('publication requires the plugin manager, which is not mounted', 'NO_PLUGIN_MANAGER')
      }
      await this.requireApproval(agent, candidateId, 'approve', signal)
      await this.store.writeRecord({ ...record, state: 'publishing', reviewer: agent.id })
      try {
        const result = await manager.installBundle(this.store.treePath(candidateId))
        if (result.application === 'failed' || result.application === 'cancelled') {
          throw new Error(`plugin manager reported "${result.application}"`)
        }
      } catch (error) {
        const restored: AuthoringCandidate = {
          ...record,
          state: 'review',
          reviewer: agent.id,
          message: 'publication failed; inspect actual package state before retrying',
        }
        await this.store.writeRecord(restored)
        this.log(agent, 'failed', restored)
        throw new PluginAuthoringError(`publishing candidate failed: ${messageOf(error)}`, 'PUBLISH_FAILED', { cause: error })
      }
      const next: AuthoringCandidate = { ...record, state: 'published', reviewer: agent.id, message: '' }
      await this.store.writeRecord(next)
      this.log(agent, 'approved', next)
      return next
    })
  }

  /**
   * Reject a reviewed candidate. The same evidence checks as approval apply,
   * and a human answerer must grant the decision. This method is meant for UI
   * and RPC callers; the agent-facing tools never invoke it.
   * @param agent - the reviewing agent; supplies the reviewer identity.
   * @param candidateId - the candidate to reject.
   * @param expectedHash - the reviewed candidate hash.
   * @param reviewHash - the reviewed review digest.
   * @param signal - cancellation for the approval request.
   * @returns the candidate in `rejected`.
   * @throws {PluginAuthoringError} on a non-review state, stale evidence, or refused approval.
   */
  async reject(
    agent: Agent,
    candidateId: CandidateId,
    expectedHash: string,
    reviewHash: string,
    signal?: AbortSignal,
  ): Promise<AuthoringCandidate> {
    return this.serialize(candidateId, async () => {
      const record = await this.store.readRecord(candidateId)
      await this.assertReviewCurrent(candidateId, record, expectedHash, reviewHash)
      await this.requireApproval(agent, candidateId, 'reject', signal)
      const next: AuthoringCandidate = { ...record, state: 'rejected', reviewer: agent.id, message: '' }
      await this.store.writeRecord(next)
      this.log(agent, 'rejected', next)
      return next
    })
  }

  /**
   * List every readable candidate as a compact row, recovering interrupted
   * publication and resetting candidates whose staged tree changed.
   * @returns one row per stored candidate.
   */
  async list(): Promise<AuthoringCandidateSummary[]> {
    const ids = await this.store.listIds()
    const rows: AuthoringCandidateSummary[] = []
    for (const id of ids) {
      try {
        const record = await this.load(id)
        rows.push({
          candidateId: record.candidateId,
          packageName: record.packageName,
          candidateHash: record.candidateHash,
          state: record.state,
        })
      } catch (error) {
        // A candidate that cannot be read or parsed is skipped; only an unexpected read failure propagates.
        if (!(error instanceof PluginAuthoringError)) throw error
      }
    }
    return rows
  }

  /**
   * Read one candidate, recovering interrupted publication and resetting a
   * candidate whose staged tree no longer matches its recorded hash.
   * @param candidateId - the candidate to read.
   * @returns the recovered candidate.
   * @throws {PluginAuthoringError} when the candidate is absent or malformed.
   */
  async show(candidateId: CandidateId): Promise<AuthoringCandidate> {
    return this.load(candidateId)
  }

  /**
   * Allocate a fresh candidate id. Overridable so a test can force a collision.
   * @returns a candidate id.
   */
  protected newCandidateId(): CandidateId {
    return CandidateId(`candidate-${randomBytes(16).toString('hex')}`)
  }

  private resolveRoot(directory: string): string {
    if (isAbsolute(directory)) return directory
    const home = this.ctx.get('profileContext')?.home
    if (home === undefined) {
      throw new PluginAuthoringError(
        `authoring directory "${directory}" is relative and no profile context supplies the Harness home`,
        'INVALID_CANDIDATE',
      )
    }
    return join(home, directory)
  }

  private async freeId(): Promise<CandidateId> {
    for (let attempt = 0; attempt < ID_ATTEMPTS; attempt += 1) {
      const id = this.newCandidateId()
      if (!await this.store.has(id)) return id
    }
    throw new PluginAuthoringError('could not allocate an unused candidate id', 'INVALID_CANDIDATE')
  }

  private assertFiles(files: readonly AuthoringFile[]): void {
    if (files.length === 0) throw new PluginAuthoringError('a candidate needs at least one file', 'INVALID_CANDIDATE')
    if (files.length > this.maxFilesPerCandidate) {
      throw new PluginAuthoringError(`candidate exceeds ${this.maxFilesPerCandidate} files`, 'CANDIDATE_QUOTA_EXCEEDED')
    }
    const seen = new Set<string>()
    let totalBytes = 0
    for (const file of files) {
      assertSafeRelativePath(file.path)
      if (seen.has(file.path)) throw new PluginAuthoringError(`candidate path "${file.path}" is duplicated`, 'INVALID_CANDIDATE')
      seen.add(file.path)
      totalBytes += Buffer.byteLength(file.content, 'utf8')
    }
    if (totalBytes > this.maxCandidateBytes) {
      throw new PluginAuthoringError(`candidate exceeds ${this.maxCandidateBytes} bytes`, 'CANDIDATE_QUOTA_EXCEEDED')
    }
  }

  private async assertReviewCurrent(
    candidateId: CandidateId,
    record: AuthoringCandidate,
    expectedHash: string,
    reviewHash: string,
  ): Promise<void> {
    if (record.state !== 'review') {
      throw new PluginAuthoringError(`candidate is ${record.state}; only a reviewed candidate can be decided`, 'INVALID_CANDIDATE_STATE')
    }
    if (record.reviewHash !== reviewHash) throw staleCandidate()
    if (record.candidateHash !== expectedHash) throw staleCandidate()
    if (record.tests === null) throw staleCandidate()
    if (record.tests.state !== 'passed') throw staleCandidate()
    if (reviewDigest(record) !== reviewHash) throw staleCandidate()
    if (hashFileSet(await this.store.readTree(candidateId)) !== expectedHash) throw staleCandidate()
    if (await this.currentBaseHash(record.packageName) !== record.baseHash) throw staleCandidate()
  }

  private async requireApproval(agent: Agent, candidateId: CandidateId, action: 'approve' | 'reject', signal?: AbortSignal): Promise<void> {
    const approval = this.ctx.get('approval')
    if (approval === undefined) {
      throw new PluginAuthoringError('candidate review requires a human approval service', 'APPROVAL_REQUIRED')
    }
    const outcome = await approval.request({
      agent,
      toolName: action === 'approve' ? 'plugin_authoring_approve' : 'plugin_authoring_reject',
      reason: `${action} candidate ${candidateId} after human review`,
      ...signal === undefined ? {} : { signal },
    })
    if (outcome !== 'allowed-once') {
      throw new PluginAuthoringError('candidate review was not approved by a human', 'APPROVAL_REQUIRED')
    }
  }

  private async currentBaseHash(packageName: string): Promise<string | null> {
    const ids = (await this.store.listIds()).sort()
    let latest: AuthoringCandidate | undefined
    for (const id of ids) {
      let record: AuthoringCandidate
      try {
        record = await this.store.readRecord(id)
      } catch (error) {
        // A candidate whose record cannot be read cannot name an installed base.
        void error
        continue
      }
      if (record.state !== 'published' || record.packageName !== packageName) continue
      if (latest === undefined || record.createdAt > latest.createdAt) latest = record
    }
    return latest?.candidateHash ?? null
  }

  private async load(candidateId: CandidateId): Promise<AuthoringCandidate> {
    const record = await this.store.readRecord(candidateId)
    if (record.state === 'publishing') {
      const interrupted: AuthoringCandidate = {
        ...record,
        state: 'interrupted',
        message: 'publication was interrupted; inspect actual package state before retrying',
      }
      await this.store.writeRecord(interrupted)
      return interrupted
    }
    if (isTerminal(record.state)) return record
    const treeHash = hashFileSet(await this.store.readTree(candidateId))
    if (treeHash === record.candidateHash) return record
    const reset: AuthoringCandidate = {
      ...record,
      candidateHash: treeHash,
      state: 'draft',
      tests: null,
      reviewHash: null,
      reviewer: null,
      message: 'candidate changed; test and request a new review',
    }
    await this.store.writeRecord(reset)
    return reset
  }

  private async runCandidateTests(files: readonly AuthoringFile[]): Promise<{ state: 'passed' | 'failed'; output: string }> {
    const subprocess = this.ctx.get('subprocess')
    if (subprocess === undefined) {
      throw new PluginAuthoringError('running candidate tests requires a subprocess provider', 'NO_SUBPROCESS')
    }
    const directory = await mkdtemp(join(tmpdir(), 'dsh-authoring-test-'))
    try {
      for (const file of files) {
        await writeFileAtomic(join(directory, ...file.path.split('/')), file.content, { mode: 0o600, dirMode: 0o700 })
      }
      const controller = new AbortController()
      const timer = setTimeout(() => { controller.abort() }, this.testTimeoutMs)
      try {
        const handle = subprocess.spawn({
          argv: [this.testCommand, 'test'],
          cwd: directory,
          stdio: {
            stdin: 'ignore',
            stdout: { maxBytes: this.outputBytes },
            stderr: { maxBytes: this.outputBytes },
          },
          graceMs: this.testGraceMs,
          signal: controller.signal,
        })
        let outcome
        try {
          outcome = await handle.done
        } catch (error) {
          if (controller.signal.aborted) return { state: 'failed', output: 'test run timed out' }
          throw error
        }
        const stdout = handle.collected.stdout?.readFrom(0).text ?? ''
        const stderr = handle.collected.stderr?.readFrom(0).text ?? ''
        const output = (stdout + stderr).slice(-this.outputBytes)
        return { state: outcome.exitCode === 0 ? 'passed' : 'failed', output }
      } finally {
        clearTimeout(timer)
      }
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }

  private log(agent: Agent, event: AuthoringEventKind, record: AuthoringCandidate): void {
    agent.session.append('plugin-authoring/candidate', {
      event,
      candidateId: record.candidateId,
      packageName: record.packageName,
      state: record.state,
      candidateHash: record.candidateHash,
      baseHash: record.baseHash,
      reviewHash: record.reviewHash,
      testsHash: record.tests?.hash ?? null,
      origin: record.origin,
      reviewer: record.reviewer,
    })
  }

  private serialize<T>(key: string, run: () => Promise<T>): Promise<T> {
    const prior = this.tails.get(key) ?? Promise.resolve()
    const task = prior.then(run, run)
    this.tails.set(key, task)
    return task.finally(() => {
      if (this.tails.get(key) === task) this.tails.delete(key)
    })
  }
}

export default PluginAuthoringService

/** Build the origin of one authoring step from its agent and tool call. */
function originOf(agent: Agent, toolCallId?: string): AuthoringOrigin {
  return {
    sessionId: agent.session.id,
    agentId: agent.id,
    ...toolCallId === undefined ? {} : { toolCallId },
  }
}

/** A stale candidate diagnostic shared by every evidence check. */
function staleCandidate(): PluginAuthoringError {
  return new PluginAuthoringError('candidate changed since this decision; test and request a new review', 'STALE_CANDIDATE')
}

/** Extract the exact observed failure message. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Parse a candidate's `package.json` object. */
function parseManifest(files: readonly AuthoringFile[]): Record<string, unknown> {
  const file = files.find(entry => entry.path === 'package.json')
  if (file === undefined) throw new PluginAuthoringError('candidate must include package.json', 'INVALID_CANDIDATE')
  let parsed: unknown
  try {
    parsed = JSON.parse(file.content)
  } catch (error) {
    throw new PluginAuthoringError('candidate package.json is not valid JSON', 'INVALID_CANDIDATE', { cause: error })
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new PluginAuthoringError('candidate package.json must be a JSON object', 'INVALID_CANDIDATE')
  }
  return parsed as Record<string, unknown>
}

/** Read the candidate's package name. */
function readPackageName(files: readonly AuthoringFile[]): string {
  const name = parseManifest(files)['name']
  if (typeof name !== 'string' || name.length === 0) {
    throw new PluginAuthoringError('candidate package.json must declare a non-empty name', 'INVALID_CANDIDATE')
  }
  return name
}

/** Require a non-empty `scripts.test` so a test run has something to execute. */
function assertTestScript(files: readonly AuthoringFile[]): void {
  const scripts = parseManifest(files)['scripts']
  const test = typeof scripts === 'object' && scripts !== null && !Array.isArray(scripts)
    ? (scripts as Record<string, unknown>)['test']
    : undefined
  if (typeof test !== 'string' || test.length === 0) {
    throw new PluginAuthoringError('candidate package.json must declare scripts.test', 'INVALID_CANDIDATE')
  }
}
