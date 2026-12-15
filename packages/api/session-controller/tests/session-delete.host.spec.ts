/**
 * Session Controller permanent deletion: the ordering (release owned Agent →
 * persistence delete → workspace forget), the refusal paths, and the error
 * mapping. Persistence and the Workspace registry are structural stubs; the
 * Agent registry is the real one so an owned handle is actually disposed.
 */
import { Context } from '@deepseek-ai/cordis'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import type { Agent, AgentHandle, CreateAgentOptions } from '@deepseek-ai/dsh-agent'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SessionStore, { type SessionId } from '@deepseek-ai/dsh-session'
import { SessionAlreadyOwnedError } from '@deepseek-ai/dsh-session-persistence'
import { brandString } from '@deepseek-ai/dsh-brand'
import { describe, expect, it, vi } from 'vitest'
import { ApiSessionAgentController } from '../src/agent.ts'
import { SessionCommandController } from '../src/commands.ts'
import { installSessionReadTestServices } from './test-remote.ts'

const sid = (id: string): SessionId => brandString<SessionId>(id)

/** A context with the real stores plus stub persistence and workspace registry. */
async function bench(options: {
  readonly deleteImpl?: (sessionId: SessionId) => Promise<boolean>
} = {}) {
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await installSessionReadTestServices(ctx)
  ctx.provide('agentDefaultModel', {
    currentSelection: () => ({ provider: 'fixture', model: 'fixture-model' }),
    saveSelection: () => Promise.resolve(),
  } as never)

  const order: string[] = []
  const deleted = vi.fn(async (sessionId: SessionId) => {
    order.push(`delete:${sessionId}`)
    return await (options.deleteImpl?.(sessionId) ?? Promise.resolve(true))
  })
  // `create` observes the id first; an absent stat is the intended "nothing stored".
  ctx.provide('sessionPersistence', { delete: deleted, stat: async () => undefined } as never)

  const forgotten = vi.fn(async (sessionId: SessionId) => { order.push(`forget:${sessionId}`) })
  ctx.provide('workspaceRegistry', { forgetSession: forgotten, list: () => [] } as never)

  // The factory builds a real Session/Agent and a handle whose disposal is observable.
  let disposed: SessionId | undefined
  ctx.agents.setFactory({
    createAgent: async (ownerCtx: Context, create: CreateAgentOptions): Promise<AgentHandle> => {
      const session = ctx.sessions.create(create.sessionId)
      const agent = { id: session.id, session, status: 'idle', ctx: ownerCtx } as Agent
      const detach = ctx.agents.register(agent)
      await detach
      return {
        agent,
        // Release just this Agent's registration; the surrounding context stays live.
        dispose: async () => {
          disposed = session.id
          order.push(`dispose:${session.id}`)
          await detach()
        },
      }
    },
    resume: () => Promise.reject(new Error('resume must not run')),
  })

  const agents = new ApiSessionAgentController(ctx)
  vi.spyOn(agents, 'composeAgent').mockResolvedValue({ setup: () => {} })
  const commands = new SessionCommandController(ctx, agents, '/default')
  return { ctx, commands, order, deleted, forgotten, disposedId: () => disposed }
}

describe('sessions.delete', () => {
  it('releases the owned Agent, deletes storage, then forgets the Workspace id', async () => {
    const b = await bench()
    const target = sid('session-delete-owned')
    await b.commands.create({ sessionId: target, cwd: '/proj' })
    expect(b.ctx.agents.get(target)).toBeDefined()

    await expect(b.commands.delete({ sessionId: target })).resolves.toEqual({ deleted: true })

    expect(b.disposedId()).toBe(target)
    expect(b.order).toEqual([`dispose:${target}`, `delete:${target}`, `forget:${target}`])
    expect(b.ctx.agents.get(target)).toBeUndefined()
  })

  it('releases the Agent of a forked child so it can be deleted', async () => {
    const b = await bench()
    const source = sid('session-fork-source')
    const session = b.ctx.sessions.create(source, { meta: { cwd: '/proj' } })
    session.append('turn/start', { turn: 1 })
    session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
    await b.ctx.agents.register({ id: session.id, session, status: 'idle', ctx: b.ctx } as Agent)

    const { sessionId: child } = await b.commands.fork({ sessionId: source })
    expect(b.ctx.agents.get(child)).toBeDefined()

    await expect(b.commands.delete({ sessionId: child })).resolves.toEqual({ deleted: true })

    expect(b.disposedId()).toBe(child)
    expect(b.ctx.agents.get(child)).toBeUndefined()
  })

  it('deletes a cold Session with no live Agent without touching an Agent', async () => {
    const b = await bench()
    const target = sid('session-delete-cold')
    await expect(b.commands.delete({ sessionId: target })).resolves.toEqual({ deleted: true })
    expect(b.disposedId()).toBeUndefined()
    expect(b.order).toEqual([`delete:${target}`, `forget:${target}`])
  })

  it('refuses a subagent child Session without deleting anything', async () => {
    const b = await bench()
    const child = sid('session-subagent')
    b.ctx.sessions.create(child, { meta: { cwd: '/proj', origin: 'subagent' } })
    await expect(b.commands.delete({ sessionId: child }))
      .rejects.toMatchObject({ code: 'session/delete-refused' })
    expect(b.deleted).not.toHaveBeenCalled()
    expect(b.forgotten).not.toHaveBeenCalled()
  })

  it('maps an active writer to a stable code and skips the forget', async () => {
    const b = await bench({ deleteImpl: async (id) => { throw new SessionAlreadyOwnedError(id) } })
    await expect(b.commands.delete({ sessionId: sid('session-busy') }))
      .rejects.toMatchObject({ code: 'session/writer-held' })
    expect(b.forgotten).not.toHaveBeenCalled()
  })

  it('resolves deleted=false for an absent identity and still forgets the id', async () => {
    const b = await bench({ deleteImpl: async () => false })
    await expect(b.commands.delete({ sessionId: sid('session-absent') })).resolves.toEqual({ deleted: false })
    expect(b.forgotten).toHaveBeenCalledWith('session-absent')
  })

  it('refuses when no persistence backend is composed', async () => {
    const ctx = new Context()
    await ctx.plugin(SessionStore)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(AgentRegistry)
    await installSessionReadTestServices(ctx)
    ctx.provide('agentDefaultModel', { currentSelection: () => ({ provider: 'p', model: 'm' }), saveSelection: () => Promise.resolve() } as never)
    const agents = new ApiSessionAgentController(ctx)
    vi.spyOn(agents, 'composeAgent').mockResolvedValue({ setup: () => {} })
    const commands = new SessionCommandController(ctx, agents, '/default')
    await expect(commands.delete({ sessionId: sid('session-no-backend') }))
      .rejects.toMatchObject({ code: 'session/delete-unsupported' })
    await ctx.fiber.dispose()
  })
})
