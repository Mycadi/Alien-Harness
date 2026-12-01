import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { RemoteAccessAction } from '@deepseek-ai/dsh-api-remote-access'
import RemoteAccessService from '@deepseek-ai/dsh-api-remote-access'
import { userPrincipal } from '@deepseek-ai/dsh-principals'
import LocalPrincipals from '@deepseek-ai/dsh-principals-local'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import * as bridge from '../src/index.ts'

const dir = mkdtempSync(join(tmpdir(), 'dsh-principals-remote-access-'))
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

const endpoint = (id: string) => ({ kind: 'endpoint' as const, id })

const POLICY = {
  version: 1,
  orgUnits: [],
  users: [
    { id: 'alice', roles: ['notes'] },
    { id: 'bob', roles: [] },
  ],
  roles: [{
    name: 'notes',
    rules: [
      { effect: 'allow', actions: ['execute'], targets: [endpoint('notes/read'), endpoint('event:notes/changed')] },
      { effect: 'deny', actions: ['execute'], targets: [endpoint('notes/write')], reason: 'read-only' },
      { effect: 'require_approval', actions: ['execute'], targets: [endpoint('notes/delete')] },
    ],
  }],
}

const GOVERNED = ['notes/read', 'notes/write', 'notes/delete', 'notes/unlisted', 'event:notes/changed']
const policyPath = join(dir, 'policy.json')
writeFileSync(policyPath, JSON.stringify(POLICY))

const roots: Context[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose())) })

async function setup(governedActions: string[] = GOVERNED) {
  const ctx = new Context()
  roots.push(ctx)
  await ctx.plugin(TypertRegistry)
  await ctx.plugin(RemoteAccessService)
  await ctx.plugin(LocalPrincipals, { policyFile: policyPath, maxPolicyBytes: 1024 * 1024, maxPolicyDepth: 16 })
  const fiber = ctx.plugin(bridge, { governedActions })
  await fiber
  return { ctx, fiber, access: ctx.remoteAccess, principals: ctx.principals as LocalPrincipals }
}

const decide = (access: RemoteAccessService, user: string, action: RemoteAccessAction) =>
  access.decide({ principal: userPrincipal(user), action, resources: [{ kind: 'global' }] })

describe('principals-remote-access', () => {
  it('allows a governed endpoint and event the principals decision allows', async () => {
    const { access } = await setup()
    expect(decide(access, 'alice', 'notes/read')).toEqual({ kind: 'allow' })
    expect(decide(access, 'alice', 'event:notes/changed')).toEqual({ kind: 'allow' })
  })

  it('reports the decision reason of a deny, and approval-required for require_approval', async () => {
    const { access } = await setup()
    expect(decide(access, 'alice', 'notes/write')).toEqual({ kind: 'deny', reason: 'read-only' })
    expect(decide(access, 'alice', 'notes/delete')).toEqual({ kind: 'deny', reason: bridge.APPROVAL_REQUIRED })
    expect(decide(access, 'alice', 'notes/unlisted')).toEqual({ kind: 'deny', reason: 'no-grant' })
  })

  it('denies an endpoint outside the governed list with no-allow', async () => {
    const { access } = await setup()
    expect(decide(access, 'alice', 'notes/other')).toEqual({ kind: 'deny', reason: 'no-allow' })
  })

  it('denies a user the policy does not list, and names the reason', async () => {
    const { access } = await setup()
    expect(decide(access, 'mallory', 'notes/read')).toEqual({ kind: 'deny', reason: bridge.UNKNOWN_PRINCIPAL })
    expect(decide(access, 'bob', 'notes/read')).toEqual({ kind: 'deny', reason: 'no-grant' })
  })

  it('keeps the owner allowed without asking principals', async () => {
    const { access, principals } = await setup()
    const authorize = vi.spyOn(principals, 'authorize')
    expect(access.decide({ principal: { kind: 'owner' }, action: 'notes/write', resources: [{ kind: 'global' }] })).toEqual({ kind: 'allow' })
    expect(authorize).not.toHaveBeenCalled()
  })

  it('invalidates access snapshots when the policy reloads', async () => {
    const { access, principals } = await setup()
    const invalidate = vi.spyOn(access, 'invalidate')
    principals.reload()
    expect(invalidate).toHaveBeenCalledOnce()
  })

  it('removes the user policy when the bridge unloads', async () => {
    const { access, fiber } = await setup()
    await fiber.dispose()
    expect(decide(access, 'alice', 'notes/read')).toEqual({ kind: 'deny', reason: 'no-allow' })
  })

  it('validates the governed action list', () => {
    expect(bridge.Config({ governedActions: ['notes/read', 'event:notes/changed'] })).toEqual({ governedActions: ['notes/read', 'event:notes/changed'] })
    for (const governedActions of [[], ['read'], ['notes/read/extra'], ['a:b/c'], ['event:'], [`n/${'x'.repeat(256)}`]]) {
      expect(() => bridge.Config({ governedActions })).toThrow()
    }
    expect(() => bridge.Config({} as bridge.Config)).toThrow()
  })
})
