/**
 * Workspace file memory: learned preferences kept in Markdown files under the
 * harness home, injected into the model context, and written by the agent
 * through an approval-gated tool.
 *
 * The plugin is a capability seam: {@link MemoryService} is the service
 * definition and its local file implementation, exposed as `ctx.memory`. A
 * pre-step consumer contributes the index as durable context, and a
 * `memory_write` tool consumes the service for gated writes.
 * @module @deepseek-ai/dsh-memory-file
 */

import { isAbsolute, relative, resolve } from 'node:path'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { z as zod } from 'zod'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { ContextFormed, ContextSnapshotSection, ToolCallId } from '@deepseek-ai/dsh-llm'
import type { Agent, PreStepDecision } from '@deepseek-ai/dsh-agent'
import type { ProjectionDefinition, ProjectionHandle } from '@deepseek-ai/dsh-session-projection'
import type {} from '@deepseek-ai/dsh-working-directory'
import { isApprovalChannel } from './approval.ts'
import { Config, resolveConfig, type MemoryMode, type ResolvedConfig } from './config.ts'
import { memoryFile, type MemoryFile } from './content.ts'
import { MemoryError } from './error.ts'
import { isMemoryFileName, workspaceMemoryDir } from './paths.ts'
import { renderMemoryNote } from './render.ts'
import { containsSecret } from './secret.ts'
import { MemoryStore } from './store.ts'
import { createMemoryWriteTool, MEMORY_WRITE_TOOL } from './tool.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /** The workspace memory note contributed before a step. */
    memory: { kind: 'memory'; revision: string } & ContextFormed
  }
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /**
     * One committed memory-file write. Log-only: it never enters the model
     * surface and records the file, the hashes before and after, the committed
     * size, and how the write was authorized.
     */
    'memory/commit': {
      /** Bare name of the written file. */
      file: string
      /** Hash of the content the write replaced; the empty content's hash for a new file. */
      previousHash: string
      /** Hash of the committed content. */
      hash: string
      /** UTF-8 byte length of the committed content. */
      bytes: number
      /** How the write was authorized: without approval, or after an approved request. */
      approval: 'auto' | 'approved'
    }
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Learned workspace memory stored in local Markdown files. */
    memory: MemoryService
  }
}

/** Cordis plugin name used by loader diagnostics. */
export const name = 'memory-file'

/** The revision of the latest memory note already visible in a session, or `null`. */
const memoryInjectionDefinition = {
  key: 'memoryInjection',
  stateVersion: 1,
  stateSchema: zod.string().nullable(),
  init: (): string | null => null,
  apply: (state, event) => event.type === 'user/message' && event.data.source.kind === 'memory'
    ? event.data.source.revision
    : state,
} satisfies ProjectionDefinition<'memoryInjection', string | null>

/** The context contribution built for one workspace. */
export interface MemorySnapshot {
  /** The workspace memory directory. */
  readonly directory: string
  /** Revision over every stored file; changes when any file changes. */
  readonly revision: string
  /** The complete note text shown to the model. */
  readonly content: string
  /** Named contributions for the `snapshot`-form message source. */
  readonly sections: readonly ContextSnapshotSection[]
}

/** One requested memory write. */
export interface MemoryWriteRequest {
  /** `MEMORY.md`, a bare topic name, or an absolute path inside the memory directory. */
  readonly path: string
  /** The complete new file text. */
  readonly content: string
  /** The hash the target file is expected to have; omitted skips the comparison. */
  readonly baseHash?: string
}

/** The outcome of one committed memory write. */
export interface MemoryWriteResult {
  /** Bare name of the written file. */
  readonly path: string
  /** Hash of the committed content. */
  readonly hash: string
  /** UTF-8 byte length of the committed content. */
  readonly bytes: number
  /** How the write was authorized. */
  readonly approval: 'auto' | 'approved'
}

/** A write that passed path and content checks and awaits approval and commit. */
interface PreparedWrite {
  readonly directory: string
  readonly fileName: string
  readonly candidate: MemoryFile
}

/**
 * Resolve a write target to a bare memory file name.
 * @param directory - the workspace memory directory.
 * @param path - the model-supplied path.
 * @returns the bare file name.
 * @throws {MemoryError} `MEMORY_INVALID_PATH` when the path is outside the
 *   directory or is not a `*.md` memory file name.
 */
function resolveWriteName(directory: string, path: string): string {
  const candidate = isAbsolute(path) ? relative(resolve(directory), resolve(path)) : path
  if (!isMemoryFileName(candidate)) {
    throw new MemoryError(
      `invalid memory file path ${JSON.stringify(path)}; use MEMORY.md or a bare topic name`,
      'MEMORY_INVALID_PATH',
    )
  }
  return candidate
}

/**
 * Learned workspace memory stored in local Markdown files (`ctx.memory`). With
 * `mode: 'off'` no context is contributed and no write tool is registered.
 */
export class MemoryService extends Service {
  static inject = ['agents', 'workingDirectory', 'tools', 'sessionProjections']

  static Config: z<Config> = Config

  private readonly resolved: ResolvedConfig
  private readonly home: string
  private readonly stores = new Map<string, MemoryStore>()
  private injectionHandle!: ProjectionHandle<string | null>

  /**
   * @param ctx - owning plugin Context.
   * @param config - access mode and size limits.
   */
  constructor(ctx: Context, config: Config) {
    super(ctx, 'memory')
    this.resolved = resolveConfig(config)
    this.home = resolveDshHome()
  }

  protected async [Service.init](): Promise<void> {
    this.injectionHandle = await this.ctx.sessionProjections.register(memoryInjectionDefinition)
    this.ctx.on('agent/pre-step', this.onPreStep.bind(this))
    if (this.resolved.mode !== 'off') this.ctx.tools.register(createMemoryWriteTool(this))
  }

  /** Effective agent access mode. */
  get mode(): MemoryMode {
    return this.resolved.mode
  }

  /** Resolved size limits. */
  get limits(): ResolvedConfig {
    return this.resolved
  }

  /**
   * The memory directory of the agent's workspace.
   * @param agent - live agent whose working directory names the workspace.
   * @param signal - cancellation for directory resolution.
   * @returns the absolute workspace memory directory.
   */
  async directory(agent: Agent, signal?: AbortSignal): Promise<string> {
    const workspace = await this.ctx.workingDirectory.ensure(agent, signal)
    return workspaceMemoryDir(this.home, workspace)
  }

  /**
   * The context contribution for one workspace, or `undefined` when access is off.
   * @param agent - live agent whose workspace is read.
   * @param signal - cancellation for directory resolution.
   * @returns the note snapshot, or `undefined` when `mode` is `off`.
   */
  async snapshot(agent: Agent, signal: AbortSignal): Promise<MemorySnapshot | undefined> {
    if (this.resolved.mode === 'off') return undefined
    const directory = await this.directory(agent, signal)
    const files = this.storeFor(directory).list()
    const note = renderMemoryNote({
      directory,
      mode: this.resolved.mode,
      files,
      tokenBudget: this.resolved.tokenBudget,
    })
    return { directory, revision: note.revision, content: note.content, sections: note.sections }
  }

  /**
   * Write one memory file under compare-and-swap and, under `ask`, human approval.
   * @param agent - live agent the write is attributed to.
   * @param request - the target path, content, and optional base hash.
   * @param callId - the tool call the approval request attaches to.
   * @param signal - cancellation for the write.
   * @returns the committed file's name, hash, size, and authorization.
   * @throws {MemoryError} `MEMORY_DISABLED` when access is off, `MEMORY_INVALID_PATH`
   *   for a bad path, `MEMORY_SECRET_LIKE_CONTENT` for credential-shaped text,
   *   `MEMORY_CONFLICT` when the base hash does not match, `MEMORY_CONSOLIDATION_REQUIRED`
   *   when a size limit would be exceeded, and the `MEMORY_APPROVAL_*` codes for a
   *   refused, cancelled, or unavailable approval.
   */
  async write(
    agent: Agent,
    request: MemoryWriteRequest,
    callId: ToolCallId,
    signal: AbortSignal,
  ): Promise<MemoryWriteResult> {
    const prepared = await this.prepare(agent, request, signal)
    const approval = this.resolved.mode === 'ask'
      ? await this.requestApproval(agent, prepared.fileName, callId, signal)
      : 'auto'
    return this.commit(agent, prepared, request.baseHash, approval, signal)
  }

  /** Resolve and check one write target before any approval or commit. */
  private async prepare(
    agent: Agent,
    request: MemoryWriteRequest,
    signal: AbortSignal,
  ): Promise<PreparedWrite> {
    if (this.resolved.mode === 'off') throw new MemoryError('agent memory access is off', 'MEMORY_DISABLED')
    signal.throwIfAborted()
    const directory = await this.directory(agent, signal)
    const fileName = resolveWriteName(directory, request.path)
    const candidate = memoryFile(fileName, request.content)
    if (containsSecret(candidate.content)) {
      throw new MemoryError(`memory file ${fileName} looks like it carries credentials`, 'MEMORY_SECRET_LIKE_CONTENT')
    }
    return { directory, fileName, candidate }
  }

  /** Commit a prepared write and append its log-only record. */
  private async commit(
    agent: Agent,
    prepared: PreparedWrite,
    baseHash: string | undefined,
    approval: 'auto' | 'approved',
    signal: AbortSignal,
  ): Promise<MemoryWriteResult> {
    const commit = await this.storeFor(prepared.directory).commit(prepared.candidate, baseHash, this.resolved, signal)
    agent.session.append('memory/commit', {
      file: prepared.fileName,
      previousHash: commit.previousHash,
      hash: commit.file.hash,
      bytes: commit.file.bytes,
      approval,
    })
    return { path: prepared.fileName, hash: commit.file.hash, bytes: commit.file.bytes, approval }
  }

  /** Ask the approval channel; only `allowed-once` authorizes the write. */
  private async requestApproval(
    agent: Agent,
    file: string,
    callId: ToolCallId,
    signal: AbortSignal,
  ): Promise<'approved'> {
    const channel: unknown = this.ctx.get('approval')
    if (!isApprovalChannel(channel)) {
      throw new MemoryError(
        'memory writes need approval, but no approval channel is available',
        'MEMORY_APPROVAL_UNAVAILABLE',
      )
    }
    const outcome = await channel.request({
      agent,
      toolName: MEMORY_WRITE_TOOL,
      callId,
      reason: `write memory file ${file}`,
      signal,
    })
    switch (outcome) {
      case 'allowed-once':
        return 'approved'
      case 'rejected':
        throw new MemoryError(`the user rejected writing memory file ${file}`, 'MEMORY_APPROVAL_REJECTED')
      case 'cancelled':
        // A cancelled call keeps its own cancellation so the registry records it as aborted.
        signal.throwIfAborted()
        throw new MemoryError('memory write approval was cancelled', 'MEMORY_APPROVAL_CANCELLED')
      default:
        // The outcome vocabulary is merge-extensible across the structural approval
        // seam; an unknown answer fails closed.
        throw new MemoryError('memory write approval was unavailable', 'MEMORY_APPROVAL_UNAVAILABLE')
    }
  }

  /** Add the note when the step proceeds, the note changed, and it is not yet visible. */
  private async onPreStep(
    { agent, signal }: { agent: Agent; signal: AbortSignal },
    next: () => Promise<PreStepDecision>,
  ): Promise<PreStepDecision> {
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted || decision.messages.length === 0) return decision
    const snapshot = await this.snapshot(agent, signal)
    if (snapshot === undefined) return decision
    if (this.injectionHandle.stateOf(agent.session) === snapshot.revision) return decision
    return {
      ...decision,
      messages: [
        ...decision.messages,
        createUserMessage({
          content: [{ type: 'text', text: `<system-reminder>\n${snapshot.content}\n</system-reminder>` }],
          source: { kind: 'memory', form: 'snapshot', sections: snapshot.sections, revision: snapshot.revision },
        }),
      ],
    }
  }

  /** The store for one workspace directory, created once per directory. */
  private storeFor(directory: string): MemoryStore {
    const existing = this.stores.get(directory)
    if (existing !== undefined) return existing
    const store = new MemoryStore(directory)
    this.stores.set(directory, store)
    return store
  }
}

export { Config, MEMORY_DEFAULTS, resolveConfig } from './config.ts'
export type { MemoryMode, ResolvedConfig } from './config.ts'
export { memoryFile, fitIndex, memoryRevision, validateMemoryFile } from './content.ts'
export type { MemoryFile } from './content.ts'
export { containsSecret } from './secret.ts'
export { MemoryError } from './error.ts'
export type { MemoryErrorCode } from './error.ts'
export { isApprovalChannel } from './approval.ts'
export type { MemoryApprovalChannel } from './approval.ts'
export { canonicalPath, isMemoryFileName, memoryRoot, workspaceMemoryDir, INDEX_FILE } from './paths.ts'
export { renderMemoryNote } from './render.ts'
export type { MemoryNote } from './render.ts'
export { MemoryStore } from './store.ts'
export type { MemoryCommit } from './store.ts'
export { createMemoryWriteTool, MEMORY_WRITE_TOOL } from './tool.ts'

export default MemoryService
