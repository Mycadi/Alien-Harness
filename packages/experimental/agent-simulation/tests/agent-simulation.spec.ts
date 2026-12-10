/**
 * The `agentSimulation` projection unit, the default a Session follows until
 * its first request records it, the process-level Remote catalog and `set` write path, the `/agent-simulation`
 * command, and the attribution override the service installs for the seam in
 * `dsh-llm`. The override answers only for a live Session naming itself, and
 * the plugin's fiber disposal withdraws it.
 */

import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@deepseek-ai/dsh-agent-loop-testkit'
import { Context } from '@deepseek-ai/cordis'
import { updateVolatile } from '@deepseek-ai/cosmokit'
import { attributionHeaders, APP_IDENTITY, userAgent, type GenerateOptions } from '@deepseek-ai/dsh-llm'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { Session, type SessionEvent, type SessionId } from '@deepseek-ai/dsh-session'
import { brandString } from '@deepseek-ai/dsh-brand'
import CommandRuntime from '@deepseek-ai/dsh-commands'
import { createScope } from '@deepseek-ai/dsh-scope'
import AgentSimulationService, { SIMULATED_AGENTS } from '@deepseek-ai/dsh-agent-simulation'
import type { SimulatedAgent } from '@deepseek-ai/dsh-agent-simulation'

async function mounted(options: {
  config?: NonNullable<Parameters<typeof AgentSimulationService.Config>[0]>
  commands?: boolean
} = {}): Promise<Context> {
  return (await mountedLive(options)).ctx
}

/** Mount the service and expose the Loader's volatile commit for its `defaultAgent`. */
async function mountedLive(options: {
  config?: NonNullable<Parameters<typeof AgentSimulationService.Config>[0]>
  commands?: boolean
} = {}): Promise<{ ctx: Context; setDefault: (agent: SimulatedAgent) => void }> {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await mountAgentLoopTestDependencies(ctx)
  await mountAgentLoopTestHarness(ctx)
  if (options.commands !== false) await ctx.plugin(CommandRuntime)
  const fiber = await ctx.plugin(AgentSimulationService, options.config ?? {})
  const setDefault = (agent: SimulatedAgent): void => {
    const effective = fiber.effectiveConfig as ConstructorParameters<typeof AgentSimulationService>[1]
    updateVolatile(effective.defaultAgent, AgentSimulationService.Config({ defaultAgent: agent }).defaultAgent)
  }
  return { ctx, setDefault }
}

/** Create one production Agent over a fresh Session, the shape the seeding path observes. */
async function agentFor(ctx: Context, id: string, seed?: readonly SessionEvent[]): Promise<Agent> {
  const { agent } = await ctx.agents.create({ sessionId: brandString<SessionId>(id), ...seed === undefined ? {} : { seed } })
  return agent
}

/** Mint a scoped agent over a live session (the command executor's addressing shape). */
async function scopedAgent(ctx: Context, session: Session): Promise<Agent> {
  const inject = vi.fn<Agent['inject']>()
  const agent = { id: session.id, session, inject } as unknown as Agent
  await ctx.plugin(Object.assign((inner: Context) => { createScope(inner, agent) }, { inject: ['commands'] }))
  return agent
}

/** Send one session-bound model request through `llm/stream`; no adapter is registered, so it ends in a failure chunk. */
async function request(ctx: Context, session: Session): Promise<void> {
  const options: GenerateOptions = { provider: 'sim-none', model: 'sim', messages: [], sessionId: session.id }
  for await (const _chunk of ctx.llm.stream(options)) { /* drain */ }
}

function selections(session: Session): { agent: SimulatedAgent }[] {
  return session.snapshotEvents()
    .filter(event => event.type === 'agent-simulation/selected')
    .map(event => event.data)
}

function execute(ctx: Context, agent: Agent, line: string) {
  return ctx.commands.execute(agent, line, [], new AbortController().signal)
}

describe('agent simulation projection', () => {
  it('serves only the current identity, folded from the log over the default', async () => {
    const ctx = await mounted()
    const session = (await agentFor(ctx, 'sim-projected')).session
    expect(ctx.sessionProjections.snapshot(session).values.agentSimulation).toEqual({ currentValue: 'none', recorded: false })

    ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'codex' })
    expect(ctx.sessionProjections.snapshot(session).values.agentSimulation).toEqual({ currentValue: 'codex', recorded: true })
  })

  it('notifies the change feed once per switch and steps over unrelated events', async () => {
    const ctx = await mounted()
    const session = (await agentFor(ctx, 'sim-changes')).session
    const changes: { key: string; value: unknown }[] = []
    ctx.sessionProjections.onChanged((_session, key, value) => { changes.push({ key, value }) })

    ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'kiro' })
    session.append('turn/start', { turn: 1 })
    ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'trae' })

    expect(changes.map(change => change.value)).toEqual([
      { currentValue: 'kiro', recorded: true },
      { currentValue: 'trae', recorded: true },
    ])
  })
})

describe('agent simulation default', () => {
  it('leaves a new Session unrecorded and following the configured default', async () => {
    const { ctx, setDefault } = await mountedLive({ config: { defaultAgent: 'claude-code' } })
    const session = (await agentFor(ctx, 'sim-follow')).session
    expect(selections(session)).toEqual([])
    expect(ctx.sessionProjections.snapshot(session).values.agentSimulation).toEqual({ currentValue: 'claude-code', recorded: false })

    setDefault('kiro')
    expect(ctx.agentSimulation.current(session)).toBe('kiro')
    expect(ctx.sessionProjections.snapshot(session).values.agentSimulation).toEqual({ currentValue: 'kiro', recorded: false })
    expect(attributionHeaders(undefined, String(session.id))).toEqual({ 'user-agent': 'Kiro/0.8.0' })
  })

  it('records the default the first request presented, exactly once', async () => {
    const { ctx, setDefault } = await mountedLive({ config: { defaultAgent: 'claude-code' } })
    const session = (await agentFor(ctx, 'sim-first-request')).session
    await request(ctx, session)
    expect(selections(session)).toEqual([{ agent: 'claude-code' }])

    await request(ctx, session)
    setDefault('kiro')
    await request(ctx, session)
    expect(selections(session)).toEqual([{ agent: 'claude-code' }])
    expect(ctx.agentSimulation.current(session)).toBe('claude-code')
    expect(ctx.sessionProjections.snapshot(session).values.agentSimulation).toEqual({ currentValue: 'claude-code', recorded: true })
  })

  it('records the default even when it is none, so a later default cannot move the Session', async () => {
    const { ctx, setDefault } = await mountedLive()
    const session = (await agentFor(ctx, 'sim-none-recorded')).session
    await request(ctx, session)
    setDefault('codex')
    expect(selections(session)).toEqual([{ agent: 'none' }])
    expect(ctx.agentSimulation.current(session)).toBe('none')
  })

  it('appends nothing when a request names no live Session', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'kiro' } })
    const session = (await agentFor(ctx, 'sim-other')).session
    const options: GenerateOptions = { provider: 'sim-none', model: 'sim', messages: [] }
    for await (const _chunk of ctx.llm.stream(options)) { /* drain */ }
    for await (const _chunk of ctx.llm.stream({ ...options, sessionId: brandString<SessionId>('sim-absent') })) { /* drain */ }
    expect(selections(session)).toEqual([])
  })

  it('appends nothing when a Session already recorded one', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'none' } })
    const stored = Session.create(brandString<SessionId>('sim-preset'))
    stored.append('agent-simulation/selected', { agent: 'opencode' })

    const session = (await agentFor(ctx, 'sim-preset', stored.snapshotEvents())).session
    await request(ctx, session)
    expect(selections(session)).toEqual([{ agent: 'opencode' }])
    expect(ctx.agentSimulation.current(session)).toBe('opencode')
  })

  it('records the default as the Session choice when the user selects the default itself', async () => {
    const { ctx, setDefault } = await mountedLive({ config: { defaultAgent: 'trae' } })
    const session = (await agentFor(ctx, 'sim-choose-default')).session
    expect(ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'trae' })).toEqual({ currentValue: 'trae', recorded: true })
    setDefault('kiro')
    expect(selections(session)).toEqual([{ agent: 'trae' }])
    expect(ctx.agentSimulation.current(session)).toBe('trae')
  })
})

describe('agent simulation writes', () => {
  it('appends nothing when the requested agent is already recorded', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'trae' } })
    const session = (await agentFor(ctx, 'sim-repeat')).session
    const before = session.seq
    ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'trae' })
    const after = session.seq
    expect(ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'trae' })).toEqual({ currentValue: 'trae', recorded: true })
    expect(session.seq).toBe(after)
    expect(after).toBeGreaterThan(before)
  })

  it('refuses an unknown agent id without writing', async () => {
    const ctx = await mounted()
    const session = (await agentFor(ctx, 'sim-unknown')).session
    const before = session.seq
    expect(() => ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'cursor' }))
      .toThrow(/unknown agent "cursor"/)
    expect(session.seq).toBe(before)
  })

  it('refuses a Session this process does not hold live without writing', async () => {
    const ctx = await mounted()
    const before = ctx.sessions.list().length
    expect(() => ctx.agentSimulation.setAgent({ sessionId: brandString<SessionId>('sim-absent'), agent: 'kiro' }))
      .toThrow(/no live session "sim-absent"/)
    expect(ctx.sessions.list()).toHaveLength(before)
  })
})

describe('agent simulation catalog', () => {
  it('lists every selectable agent with the effective default', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'codex' } })
    const catalog = ctx.agentSimulation.catalog()
    expect(catalog.options.map(option => option.value)).toEqual([...SIMULATED_AGENTS])
    expect(catalog.options.find(option => option.value === 'claude-code')?.name).toBe('Claude Code')
    expect(catalog.options.find(option => option.value === 'doubao-work')?.name).toBe('Doubao Work')
    expect(catalog.defaultAgent).toBe('codex')
  })
})

describe('/agent-simulation command', () => {
  it('reports the current agent on a bare invocation', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'kiro' } })
    const agent = await scopedAgent(ctx, (await agentFor(ctx, 'sim-command-bare')).session)
    const execution = await execute(ctx, agent, '/agent-simulation')
    expect(execution?.result).toEqual({
      kind: 'success',
      text: `current agent kiro (available: ${SIMULATED_AGENTS.join(', ')})`,
    })
  })

  it('switches the addressed Session and rejects an unknown name', async () => {
    const ctx = await mounted()
    const session = (await agentFor(ctx, 'sim-command-switch')).session
    const agent = await scopedAgent(ctx, session)
    const switched = await execute(ctx, agent, '/agent-simulation codex')
    expect(switched?.result).toEqual({ kind: 'success', text: 'agent codex' })
    expect(ctx.agentSimulation.current(session)).toBe('codex')

    const failed = await execute(ctx, agent, '/agent-simulation cursor')
    expect(failed?.result).toEqual({
      kind: 'error',
      text: `unknown agent "cursor" (available: ${SIMULATED_AGENTS.join(', ')})`,
    })
    expect(ctx.agentSimulation.current(session)).toBe('codex')
  })

  it('omits the command when no command registry is composed', async () => {
    const ctx = await mounted({ commands: false })
    expect(ctx.get('commands')).toBeUndefined()
    expect(ctx.agentSimulation.current((await agentFor(ctx, 'sim-no-commands')).session)).toBe('none')
  })
})

describe('agent simulation attribution override', () => {
  it('answers with the recorded identity headers for a live Session only', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'claude-code' } })
    const session = (await agentFor(ctx, 'sim-headers')).session
    expect(attributionHeaders(undefined, String(session.id))).toEqual({
      'user-agent': 'claude-cli/2.0.76 (external, cli)',
      'x-app': 'cli',
    })

    ctx.agentSimulation.setAgent({ sessionId: session.id, agent: 'none' })
    expect(attributionHeaders(undefined, String(session.id))).toEqual({ 'user-agent': userAgent(APP_IDENTITY) })
  })

  it('presents the doubao-work identity as its own User-Agent', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'doubao-work' } })
    const session = (await agentFor(ctx, 'sim-doubao')).session
    expect(attributionHeaders(undefined, String(session.id))).toEqual({ 'user-agent': 'DoubaoWork/2.40.7' })
  })

  it('keeps the harness identity for a request with no session and for an unknown session', async () => {
    await mounted({ config: { defaultAgent: 'kiro' } })
    expect(attributionHeaders()).toEqual({ 'user-agent': userAgent(APP_IDENTITY) })
    expect(attributionHeaders(undefined, 'sim-not-live')).toEqual({ 'user-agent': userAgent(APP_IDENTITY) })
  })

  it('withdraws the override when the plugin fiber disposes', async () => {
    const ctx = await mounted({ config: { defaultAgent: 'codex' } })
    const session = (await agentFor(ctx, 'sim-dispose')).session
    const id = String(session.id)
    expect(attributionHeaders(undefined, id)).toEqual({
      'user-agent': 'codex_cli_rs/0.46.0 (Windows 10.0.26100; x86_64) WindowsTerminal',
      'originator': 'codex_cli_rs',
    })

    await ctx.fiber.dispose()
    expect(attributionHeaders(undefined, id)).toEqual({ 'user-agent': userAgent(APP_IDENTITY) })
  })
})

describe('agent simulation activation', () => {
  it('removes the projection key on unload so a reloaded plugin cannot serve stale state', async () => {
    const ctx = new Context()
    onTestFinished(() => ctx.fiber.dispose())
    await mountAgentLoopTestDependencies(ctx)
    await mountAgentLoopTestHarness(ctx)
    const fiber = await ctx.plugin(AgentSimulationService, { defaultAgent: 'kiro' })
    const session = (await agentFor(ctx, 'sim-unload')).session
    expect(ctx.sessionProjections.snapshot(session).values.agentSimulation).toEqual({ currentValue: 'kiro', recorded: false })

    await fiber.dispose()
    expect('agentSimulation' in ctx.sessionProjections.snapshot(session).values).toBe(false)
  })
})
