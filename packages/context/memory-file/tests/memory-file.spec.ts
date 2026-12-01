import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { createUserMessage, type ToolCallId } from '@deepseek-ai/dsh-llm'
import { Session, SESSION_FORMAT_VERSION, type SessionId } from '@deepseek-ai/dsh-session'
import AgentRegistry, { agentEvents, type Agent } from '@deepseek-ai/dsh-agent'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import { provideWorkingDirectoryFixture, unsupportedInbox, unsupportedModel } from '@deepseek-ai/dsh-agent-loop-testkit'
import { executeDefinitionFixture } from '@deepseek-ai/dsh-tool-testkit'
import MemoryFilePlugin, {
  MEMORY_WRITE_TOOL,
  workspaceMemoryDir,
  type Config,
} from '../src/index.ts'

const signal = new AbortController().signal
const CALL_ID = brandString<ToolCallId>('memory-call')

interface ApprovalOutcomeChannel {
  request(request: { agent: Agent; toolName: string; callId: ToolCallId; reason: string; signal?: AbortSignal }): Promise<string>
}

function workspaceDir(): string {
  return mkdtempSync(join(tmpdir(), 'dsh-mem-ws-'))
}

function session(id: string, cwd: string): Session {
  const sessionId = brandString<SessionId>(id)
  return Session.create(sessionId, undefined, {
    version: SESSION_FORMAT_VERSION,
    id: sessionId,
    createdAt: Date.now(),
    cwd,
    isSeeded: false,
  })
}

function sessionAgent(value: Session): Agent {
  return {
    id: value.id,
    options: {},
    session: value,
    model: unsupportedModel(),
    inbox: unsupportedInbox(),
    status: 'running',
    ctx: new Context(),
    send: () => {},
    followup: () => {},
    steer: () => {},
    inject: () => {},
    cancel() {},
    runMaintenance: task => task(new AbortController().signal),
    whenIdle: () => Promise.resolve(),
  }
}

async function mount(config: Config, workspace: string, approval?: ApprovalOutcomeChannel): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(SystemPrompt, {})
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NativeToolRegistry)
  provideWorkingDirectoryFixture(ctx, workspace)
  if (approval !== undefined) ctx.provide('approval', approval)
  await ctx.plugin(MemoryFilePlugin, config)
  return ctx
}

function openTurn(value: Session, turn: number): void {
  value.append('turn/start', { turn })
  value.append('user/message', createUserMessage({
    content: [{ type: 'text', text: `turn ${turn}` }],
    source: { kind: 'user' },
  }), { surfaceOp: 'append' })
}

async function fire(
  ctx: Context,
  agent: Agent,
  turn: number,
  step: number,
  options: { signal?: AbortSignal; fallback?: 'enter' | 'reject' | 'empty' } = {},
): Promise<void> {
  const proposed = createUserMessage({
    content: [{ type: 'text', text: 'request proposal' }],
    source: { kind: 'user' },
  })
  const decision = await agentEvents(ctx, agent).waterfall(
    'agent/pre-step',
    { modelSelection: { provider: 'mock', model: 'mock' }, messages: [proposed], turn, step, signal: options.signal ?? signal },
    () => Promise.resolve(options.fallback === 'reject'
      ? { kind: 'reject' as const }
      : options.fallback === 'empty'
        ? { kind: 'enter' as const, messages: [] }
        : { kind: 'enter' as const, messages: [proposed] }),
  )
  if (decision.kind === 'enter') {
    for (const message of decision.messages) {
      if (message === proposed) continue
      agent.session.append('user/message', message, { surfaceOp: 'append' })
    }
  }
}

function memoryMessages(value: Session): { text: string; revision: string }[] {
  const messages: { text: string; revision: string }[] = []
  for (const event of value.snapshotEvents()) {
    if (event.type === 'user/message' && event.data.source.kind === 'memory') {
      messages.push({
        text: event.data.content.find(block => block.type === 'text')?.text ?? '',
        revision: event.data.source.revision,
      })
    }
  }
  return messages
}

function lastCommit(value: Session): Record<string, unknown> | undefined {
  const event = value.snapshotEvents().findLast(item => item.type === 'memory/commit')
  return event?.data
}

async function runTool(
  ctx: Context,
  input: { arguments: Record<string, unknown>; agent?: Agent },
): Promise<Awaited<ReturnType<typeof executeDefinitionFixture>>> {
  const definition = ctx.tools.get(MEMORY_WRITE_TOOL)
  if (definition === undefined) throw new Error('memory_write is not registered')
  return executeDefinitionFixture(ctx, definition, {
    callId: CALL_ID,
    name: MEMORY_WRITE_TOOL,
    arguments: input.arguments,
    signal,
    ...input.agent === undefined ? {} : { agent: input.agent },
  })
}

let home: string

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'dsh-mem-home-'))
  process.env['DSH_HOME'] = home
})

afterEach(() => {
  delete process.env['DSH_HOME']
})

describe('disabled mode', () => {
  it('contributes no context, registers no tool, and refuses a direct write', async () => {
    const workspace = workspaceDir()
    const ctx = await mount({ mode: 'off' }, workspace)
    const value = session('off', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)
    await fire(ctx, agent, 1, 1)
    expect(memoryMessages(value)).toHaveLength(0)
    expect(ctx.tools.get(MEMORY_WRITE_TOOL)).toBeUndefined()
    expect(ctx.memory.mode).toBe('off')
    expect(await ctx.memory.snapshot(agent, signal)).toBeUndefined()
    await expect(ctx.memory.write(agent, { path: 'MEMORY.md', content: 'x' }, CALL_ID, signal))
      .rejects.toMatchObject({ code: 'MEMORY_DISABLED' })
  })
})

describe('automatic mode', () => {
  it('injects once, deduplicates, writes, logs the commit, and refreshes after a change', async () => {
    const workspace = workspaceDir()
    const ctx = await mount({ mode: 'auto' }, workspace)
    const value = session('auto', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)

    await fire(ctx, agent, 1, 1)
    expect(memoryMessages(value)).toHaveLength(1)
    expect(ctx.memory.limits.mode).toBe('auto')
    expect(memoryMessages(value)[0]?.text).toContain('(No memory saved yet.)')
    expect(memoryMessages(value)[0]?.text)
      .toContain(`Workspace memory directory: ${workspaceMemoryDir(home, workspace)}`)

    // Unchanged revision: a later step does not re-inject.
    await fire(ctx, agent, 1, 2)
    expect(memoryMessages(value)).toHaveLength(1)

    const first = memoryMessages(value)[0]?.revision
    const written = await runTool(ctx, { arguments: { path: 'MEMORY.md', content: 'Prefer concise summaries.' }, agent })
    expect(written.isError).toBe(false)
    if (written.isError) throw new Error('write failed')
    expect(written.value).toMatchObject({ path: 'MEMORY.md', approval: 'auto' })
    expect(lastCommit(value)).toMatchObject({ file: 'MEMORY.md', approval: 'auto' })

    await fire(ctx, agent, 1, 3)
    const messages = memoryMessages(value)
    expect(messages).toHaveLength(2)
    expect(messages[1]?.revision).not.toBe(first)
    expect(messages[1]?.text).toContain('Prefer concise summaries.')
  })

  it('refuses a stale base hash, a bad path, and secret-like content', async () => {
    const workspace = workspaceDir()
    const ctx = await mount({ mode: 'auto' }, workspace)
    const value = session('auto-reject', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)

    const conflict = await runTool(ctx, { arguments: { path: 'MEMORY.md', content: 'x', base_hash: 'stale' }, agent })
    expect(conflict.isError && conflict.error.info?.code).toBe('MEMORY_CONFLICT')

    const badPath = await runTool(ctx, { arguments: { path: '../evil.md', content: 'x' }, agent })
    expect(badPath.isError && badPath.error.info?.code).toBe('MEMORY_INVALID_PATH')

    const secret = await runTool(ctx, { arguments: { path: 'MEMORY.md', content: 'token: sk-abcdefghijklmnop' }, agent })
    expect(secret.isError && secret.error.info?.code).toBe('MEMORY_SECRET_LIKE_CONTENT')

    const noAgent = await runTool(ctx, { arguments: { path: 'MEMORY.md', content: 'x' } })
    expect(noAgent.isError && noAgent.error.info?.code).toBe('MEMORY_NO_AGENT')
  })

  it('accepts an absolute path inside the memory directory', async () => {
    const workspace = workspaceDir()
    const ctx = await mount({ mode: 'auto' }, workspace)
    const value = session('auto-absolute', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)
    const directory = workspaceMemoryDir(home, workspace)
    const result = await runTool(ctx, { arguments: { path: join(directory, 'MEMORY.md'), content: 'from absolute' }, agent })
    expect(result.isError).toBe(false)
    if (result.isError) throw new Error('write failed')
    expect(result.value).toMatchObject({ path: 'MEMORY.md' })
  })

  it('truncates the injected index to the context budget', async () => {
    const workspace = workspaceDir()
    const directory = workspaceMemoryDir(home, workspace)
    mkdirSync(directory, { recursive: true })
    writeFileSync(join(directory, 'MEMORY.md'), Array.from({ length: 60 }, (_, index) => `memory line ${String(index)}`).join('\n'))
    const ctx = await mount({ mode: 'auto', tokenBudget: 256 }, workspace)
    const value = session('auto-truncate', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)
    await fire(ctx, agent, 1, 1)
    expect(memoryMessages(value)[0]?.text).toContain('[Memory truncated at the size limit:')
  })

  it('isolates workspaces from each other', async () => {
    const first = workspaceDir()
    const second = workspaceDir()
    const ctx = await mount({ mode: 'auto' }, first)
    const firstSession = session('ws-first', first)
    const secondSession = session('ws-second', second)
    const firstAgent = sessionAgent(firstSession)
    const secondAgent = sessionAgent(secondSession)
    openTurn(firstSession, 1)
    openTurn(secondSession, 1)

    await runTool(ctx, { arguments: { path: 'MEMORY.md', content: 'only first' }, agent: firstAgent })

    await fire(ctx, secondAgent, 1, 1)
    expect(memoryMessages(secondSession)[0]?.text).toContain('(No memory saved yet.)')
    expect(await ctx.memory.snapshot(firstAgent, signal)).toBeDefined()
    await fire(ctx, firstAgent, 1, 1)
    expect(memoryMessages(firstSession)[0]?.text).toContain('only first')
  })

  it('skips injection on a rejected, empty, or aborted pre-step', async () => {
    const workspace = workspaceDir()
    const ctx = await mount({ mode: 'auto' }, workspace)
    const value = session('auto-skip', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)
    await fire(ctx, agent, 1, 1, { fallback: 'reject' })
    await fire(ctx, agent, 1, 1, { fallback: 'empty' })
    await fire(ctx, agent, 1, 1, { signal: AbortSignal.abort() })
    expect(memoryMessages(value)).toHaveLength(0)
  })
})

describe('approval mode', () => {
  const allowed: ApprovalOutcomeChannel = { request: () => Promise.resolve('allowed-once') }
  const rejected: ApprovalOutcomeChannel = { request: () => Promise.resolve('rejected') }
  const cancelled: ApprovalOutcomeChannel = { request: () => Promise.resolve('cancelled') }
  const unknown: ApprovalOutcomeChannel = { request: () => Promise.resolve('maybe') }

  async function ask(approval: ApprovalOutcomeChannel | undefined, content = 'approved memory') {
    const workspace = workspaceDir()
    const ctx = await mount({ mode: 'ask' }, workspace, approval)
    const value = session('ask', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)
    return { value, result: await runTool(ctx, { arguments: { path: 'MEMORY.md', content }, agent }) }
  }

  it('writes after an approved request and records the approval', async () => {
    const { value, result } = await ask(allowed)
    expect(result.isError).toBe(false)
    if (result.isError) throw new Error('write failed')
    expect(result.value).toMatchObject({ approval: 'approved' })
    expect(lastCommit(value)).toMatchObject({ file: 'MEMORY.md', approval: 'approved' })
  })

  it('refuses a rejected, cancelled, unknown, or unavailable decision', async () => {
    const rejectedResult = await ask(rejected)
    expect(rejectedResult.result.isError && rejectedResult.result.error.info?.code).toBe('MEMORY_APPROVAL_REJECTED')
    const cancelledResult = await ask(cancelled)
    expect(cancelledResult.result.isError && cancelledResult.result.error.info?.code).toBe('MEMORY_APPROVAL_CANCELLED')
    const unknownResult = await ask(unknown)
    expect(unknownResult.result.isError && unknownResult.result.error.info?.code).toBe('MEMORY_APPROVAL_UNAVAILABLE')
    const missingResult = await ask(undefined)
    expect(missingResult.result.isError && missingResult.result.error.info?.code).toBe('MEMORY_APPROVAL_UNAVAILABLE')
  })
})

describe('cancellation', () => {
  it('refuses a write whose signal is already aborted', async () => {
    const workspace = workspaceDir()
    const ctx = await mount({ mode: 'auto' }, workspace)
    const value = session('auto-abort', workspace)
    const agent = sessionAgent(value)
    openTurn(value, 1)
    await expect(ctx.memory.write(agent, { path: 'MEMORY.md', content: 'x' }, CALL_ID, AbortSignal.abort()))
      .rejects.toThrow()
  })
})
