import type { Agent } from '@deepseek-ai/dsh-agent'
import { brandString } from '@deepseek-ai/dsh-brand'
import SessionProjections from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import { executeToolFixture } from '@deepseek-ai/dsh-tool-testkit'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import ToolRuntime, { type ToolExecutionResult } from '@deepseek-ai/dsh-tools'
import type { ToolCallId } from '@deepseek-ai/dsh-llm/types'
import { onTestFinished, describe, expect, it } from 'vitest'
import * as tool from '../src/tools.ts'
import { candidateFiles, fixture, type Fixture } from './harness.ts'

const CALL = brandString<ToolCallId>('authoring-call')

async function mountTools(): Promise<Fixture & { call: (name: string, args: unknown, agent?: Agent) => Promise<ToolExecutionResult> }> {
  const fx = await fixture()
  onTestFinished(() => fx.dispose())
  await fx.ctx.plugin(SessionProjections)
  await fx.ctx.plugin(SystemPrompt)
  await fx.ctx.plugin(ToolRuntime)
  await fx.ctx.plugin(NativeToolRegistry)
  await fx.ctx.plugin(tool, { enabled: true })
  const call = (name: string, args: unknown, agent?: Agent): Promise<ToolExecutionResult> =>
    executeToolFixture(fx.ctx, {
      name,
      arguments: args,
      callId: CALL,
      signal: new AbortController().signal,
      ...agent === undefined ? {} : { agent },
    })
  return Object.assign(fx, { call })
}

function value(result: ToolExecutionResult): { candidateId: string; candidateHash: string; state: string } {
  expect(result.isError).toBe(false)
  return JSON.parse(result.value as string) as { candidateId: string; candidateHash: string; state: string }
}

describe('tool registration', () => {
  it('registers only the four staging tools, never approve or reject', async () => {
    const fx = await mountTools()
    const names = ['plugin_authoring_create', 'plugin_authoring_write', 'plugin_authoring_test', 'plugin_authoring_submit']
    for (const name of names) expect(fx.ctx.tools.get(name)).toBeDefined()
    expect(fx.ctx.tools.get('plugin_authoring_approve')).toBeUndefined()
    expect(fx.ctx.tools.get('plugin_authoring_reject')).toBeUndefined()
  })

  it('registers nothing when disabled by default', async () => {
    const fx = await fixture()
    onTestFinished(() => fx.dispose())
    await fx.ctx.plugin(SessionProjections)
    await fx.ctx.plugin(SystemPrompt)
    await fx.ctx.plugin(ToolRuntime)
    await fx.ctx.plugin(NativeToolRegistry)
    await fx.ctx.plugin(tool, {})
    expect(fx.ctx.tools.get('plugin_authoring_create')).toBeUndefined()
  })
})

describe('tool presentation', () => {
  it('renders a call card for each tool with valid arguments', async () => {
    const fx = await mountTools()
    const argsByName: Record<string, unknown> = {
      plugin_authoring_create: { files: candidateFiles('example') },
      plugin_authoring_write: { candidateId: 'x', expectedHash: 'y', files: candidateFiles('example') },
      plugin_authoring_test: { candidateId: 'x', expectedHash: 'y' },
      plugin_authoring_submit: { candidateId: 'x', expectedHash: 'y' },
    }
    for (const [name, args] of Object.entries(argsByName)) {
      const view = fx.ctx.tools.get(name)?.presentCall?.(args)
      expect(view?.card).toBe('generic')
      expect(typeof view?.title).toBe('string')
    }
  })
})

describe('tool execution', () => {
  it('drives create, write, test, and submit', async () => {
    const fx = await mountTools()
    const created = value(await fx.call('plugin_authoring_create', { files: candidateFiles('example') }, fx.agent))
    expect(created.state).toBe('draft')

    const written = value(await fx.call('plugin_authoring_write', {
      candidateId: created.candidateId,
      expectedHash: created.candidateHash,
      files: candidateFiles('example', { 'index.ts': 'export {}' }),
    }, fx.agent))
    expect(written.state).toBe('draft')

    const tested = value(await fx.call('plugin_authoring_test', { candidateId: written.candidateId, expectedHash: written.candidateHash }, fx.agent))
    expect(tested.state).toBe('tested')

    const submitted = value(await fx.call('plugin_authoring_submit', { candidateId: tested.candidateId, expectedHash: tested.candidateHash }, fx.agent))
    expect(submitted.state).toBe('review')
  })

  it('rejects a call with no calling agent', async () => {
    const fx = await mountTools()
    const result = await fx.call('plugin_authoring_create', { files: candidateFiles('example') })
    expect(result.isError).toBe(true)
  })
})
