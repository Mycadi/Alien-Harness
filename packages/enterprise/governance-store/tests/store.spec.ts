import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Storage from '@deepseek-ai/dsh-storage'
import * as JsonStorage from '@deepseek-ai/dsh-storage-json'
import * as Domains from '@deepseek-ai/dsh-storage-domain'
import { afterEach, describe, expect, it } from 'vitest'
import { GovernanceStore, GovernanceStoreError, governanceDomain } from '../src/index.ts'

const roots: string[] = []
const contexts: Context[] = []
afterEach(async () => {
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

async function fixture(): Promise<{ root: string; open: (profiles?: string[]) => Promise<{ ctx: Context; store: GovernanceStore }> }> {
  const root = await mkdtemp(join(tmpdir(), 'governance-store-'))
  roots.push(root)
  const open = async (profiles = ['main']): Promise<{ ctx: Context; store: GovernanceStore }> => {
    const ctx = new Context()
    contexts.push(ctx)
    await ctx.plugin(Storage)
    await ctx.plugin(JsonStorage, { root })
    await ctx.plugin(Domains, { backend: 'json' })
    return { ctx, store: await GovernanceStore.open(ctx.storageDomain, { profiles }) }
  }
  return { root, open }
}

async function expectRefusal(promise: Promise<unknown> | (() => unknown), code: string): Promise<void> {
  let thrown: unknown
  try {
    await (typeof promise === 'function' ? promise() : promise)
  } catch (error) {
    thrown = error
  }
  expect(thrown).toBeInstanceOf(GovernanceStoreError)
  expect((thrown as GovernanceStoreError).code).toBe(code)
}

const scan = (ids: string[], review: string[] = []) => ({
  current: ids.map(resourceId => ({ resourceId, revision: `${resourceId}-r1`, reviewRequired: review.includes(resourceId) })),
  observed: ids.map(resourceId => ({ resourceId, revision: `${resourceId}-r1`, reviewRequired: review.includes(resourceId) })),
  capability: Object.fromEntries(ids.map(id => [id, `${id}-cap`])),
})

describe('opening', () => {
  it('gives every served profile an empty record', async () => {
    const { open } = await fixture()
    const { store } = await open(['main', 'staging'])
    expect(store.snapshot('main')).toEqual({ skills: { discovered: [], removed: [], trust: {}, desired: {} }, mcp: {} })
    expect(store.snapshot('staging').mcp).toEqual({})
  })

  it('refuses an empty scope and a malformed profile name', async () => {
    const { open } = await fixture()
    await expectRefusal(open([]), 'GOVERNANCE_INVALID_SCOPE')
    await expectRefusal(open(['Main']), 'GOVERNANCE_INVALID_SCOPE')
  })

  it('refuses profiles the store does not serve', async () => {
    const { open } = await fixture()
    const { store } = await open()
    expect(() => store.snapshot('other')).toThrow(GovernanceStoreError)
    await expectRefusal(store.applyScan('other', scan([])), 'GOVERNANCE_PROFILE_SCOPE')
    await expectRefusal(() => store.mcpMayStart('other', 'srv', 'r1'), 'GOVERNANCE_PROFILE_SCOPE')
  })

  it('opens the governance domain once per process', async () => {
    const { open } = await fixture()
    const { ctx } = await open()
    await expect(GovernanceStore.open(ctx.storageDomain, { profiles: ['main'] })).rejects.toMatchObject({ code: 'already-open' })
  })
})

describe('skills', () => {
  it('records first-sight decisions and writes nothing for an identical scan', async () => {
    const { open } = await fixture()
    const { ctx, store } = await open()
    const changes: unknown[] = []
    ctx.on('domain/changed', (change) => { changes.push(change) })
    const first = await store.applyScan('main', scan(['a', 'b'], ['b']))
    expect(first.changed).toBe(true)
    expect(store.snapshot('main').skills.discovered).toEqual(['a', 'b'])
    expect(store.skillState('main', 'a', { revision: 'a-r1', capabilityHash: 'a-cap' })).toEqual({ trust: 'trusted', desired: 'enabled' })
    expect(store.skillState('main', 'b', { revision: 'b-r1', capabilityHash: 'b-cap' })).toEqual({ trust: 'untrusted', desired: 'disabled' })
    const writes = changes.length
    const second = await store.applyScan('main', scan(['a', 'b'], ['b']))
    expect(second.changed).toBe(false)
    expect(second.skills).toBe(store.snapshot('main').skills)
    expect(changes).toHaveLength(writes)
  })

  it('records a vanished Skill by shrinking the discovered set', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await store.applyScan('main', scan(['a', 'b']))
    const outcome = await store.applyScan('main', scan(['a']))
    expect(outcome.changed).toBe(true)
    expect(outcome.skills.discovered).toEqual(['a'])
    expect(outcome.skills.trust.b).toBeUndefined()
  })

  it('records an operator verdict and an enable decision, and keeps them across a scan', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await store.applyScan('main', scan(['a']))
    await store.setSkillTrust('main', 'a', { revision: 'a-r1', capabilityHash: 'a-cap', state: 'rejected' })
    await store.setSkillDesired('main', 'a', 'disabled')
    await store.applyScan('main', scan(['a']))
    expect(store.skillState('main', 'a', { revision: 'a-r1', capabilityHash: 'a-cap' })).toEqual({ trust: 'rejected', desired: 'disabled' })
  })

  it('refuses a verdict or enable decision for a Skill that was not discovered or was removed', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await store.applyScan('main', scan(['a']))
    const decision = { revision: 'r', capabilityHash: 'c', state: 'trusted' as const }
    await expectRefusal(store.setSkillTrust('main', 'ghost', decision), 'GOVERNANCE_NOT_FOUND')
    await expectRefusal(store.setSkillDesired('main', 'ghost', 'enabled'), 'GOVERNANCE_NOT_FOUND')
    await store.markSkillRemoved('main', 'a')
    await expectRefusal(store.setSkillDesired('main', 'a', 'enabled'), 'GOVERNANCE_NOT_FOUND')
  })

  it('drops the decisions of a removed Skill and does not trust it again until it is cleared', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await store.applyScan('main', scan(['a']))
    await store.markSkillRemoved('main', 'a')
    await store.markSkillRemoved('main', 'a')
    expect(store.snapshot('main').skills).toMatchObject({ removed: ['a'], trust: {}, desired: {} })
    await store.applyScan('main', scan(['a']))
    expect(store.snapshot('main').skills.trust).toEqual({})
    await store.clearSkillRemoved('main', 'a')
    await store.clearSkillRemoved('main', 'a')
    await store.applyScan('main', scan(['a']))
    expect(store.snapshot('main').skills.trust.a?.state).toBe('trusted')
  })

  it('refuses a scan the record cannot hold, without writing', async () => {
    const { open } = await fixture()
    const { store } = await open()
    const bad = { current: [{ resourceId: '_bad', revision: 'r' }], observed: [{ resourceId: '_bad', revision: 'r' }], capability: { _bad: 'c' } }
    await expectRefusal(store.applyScan('main', bad), 'GOVERNANCE_INVALID_VALUE')
    expect(store.snapshot('main').skills.discovered).toEqual([])
  })

  it('refuses an empty revision in a verdict', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await store.applyScan('main', scan(['a']))
    await expectRefusal(store.setSkillTrust('main', 'a', { revision: '', capabilityHash: 'c', state: 'trusted' }), 'GOVERNANCE_INVALID_VALUE')
    expect(store.snapshot('main').skills.trust.a?.state).toBe('trusted')
  })
})

describe('mcp', () => {
  it('walks a server from new, to trusted and enabled, to edited', async () => {
    const { open } = await fixture()
    const { store } = await open()
    expect(await store.defineMcp('main', 'srv', 'r1')).toEqual({ revision: 'r1', trust: 'untrusted', desired: 'disabled' })
    expect(store.mcpMayStart('main', 'srv', 'r1')).toBe(false)
    await store.setMcpTrust('main', 'srv', 'r1', 'trusted')
    await store.setMcpDesired('main', 'srv', 'r1', 'enabled')
    expect(store.mcpMayStart('main', 'srv', 'r1')).toBe(true)
    expect(store.mcpMayStart('main', 'srv', 'r2')).toBe(false)
    expect(store.mcpMayStart('main', 'other', 'r1')).toBe(false)
    expect(await store.defineMcp('main', 'srv', 'r2')).toEqual({ revision: 'r2', trust: 'untrusted', desired: 'disabled' })
    expect(store.mcpMayStart('main', 'srv', 'r2')).toBe(false)
  })

  it('keeps an approval across an edit that preserves behavior, and writes nothing when the definition is unchanged', async () => {
    const { open } = await fixture()
    const { ctx, store } = await open()
    await store.defineMcp('main', 'srv', 'r1')
    await store.setMcpTrust('main', 'srv', 'r1', 'trusted')
    await store.setMcpDesired('main', 'srv', 'r1', 'enabled')
    const carried = await store.defineMcp('main', 'srv', 'r2', { preservesBehavior: true })
    expect(carried).toEqual({ revision: 'r2', trust: 'trusted', desired: 'enabled' })
    const changes: unknown[] = []
    ctx.on('domain/changed', (change) => { changes.push(change) })
    expect(await store.defineMcp('main', 'srv', 'r2', { preservesBehavior: true })).toBe(store.snapshot('main').mcp.srv)
    expect(changes).toHaveLength(0)
  })

  it('refuses a verdict on an unknown server or on a definition that changed after review', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await expectRefusal(store.setMcpTrust('main', 'srv', 'r1', 'trusted'), 'GOVERNANCE_NOT_FOUND')
    await expectRefusal(store.setMcpDesired('main', 'srv', 'r1', 'enabled'), 'GOVERNANCE_NOT_FOUND')
    await store.defineMcp('main', 'srv', 'r2')
    await expectRefusal(store.setMcpTrust('main', 'srv', 'r1', 'trusted'), 'GOVERNANCE_STALE_REVISION')
    await expectRefusal(store.setMcpDesired('main', 'srv', 'r1', 'enabled'), 'GOVERNANCE_STALE_REVISION')
    expect(store.snapshot('main').mcp.srv?.trust).toBe('untrusted')
  })

  it('removes a server and ignores removing an unknown one', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await store.defineMcp('main', 'srv', 'r1')
    await store.removeMcp('main', 'srv')
    await store.removeMcp('main', 'srv')
    expect(store.snapshot('main').mcp).toEqual({})
  })

  it('refuses a server id the record cannot hold', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await expectRefusal(store.defineMcp('main', '__proto__', 'r1'), 'GOVERNANCE_INVALID_VALUE')
    await expectRefusal(store.defineMcp('main', 'srv', ''), 'GOVERNANCE_INVALID_VALUE')
    expect(store.snapshot('main').mcp).toEqual({})
  })
})

describe('serial changes', () => {
  it('runs concurrent changes of one profile in call order, each seeing the previous result', async () => {
    const { open } = await fixture()
    const { store } = await open()
    await store.defineMcp('main', 'srv', 'r1')
    const results = await Promise.all([
      store.setMcpTrust('main', 'srv', 'r1', 'trusted'),
      store.setMcpDesired('main', 'srv', 'r1', 'enabled'),
      store.defineMcp('main', 'srv', 'r1'),
      store.setMcpTrust('main', 'srv', 'r1', 'rejected'),
    ])
    expect(results[2]).toEqual({ revision: 'r1', trust: 'trusted', desired: 'enabled' })
    expect(store.snapshot('main').mcp.srv).toEqual({ revision: 'r1', trust: 'rejected', desired: 'enabled' })
  })

  it('lets a later change run after an earlier one failed', async () => {
    const { open } = await fixture()
    const { store } = await open()
    const failed = store.setMcpTrust('main', 'srv', 'r1', 'trusted')
    const after = store.defineMcp('main', 'srv', 'r1')
    await expectRefusal(failed, 'GOVERNANCE_NOT_FOUND')
    expect(await after).toMatchObject({ revision: 'r1' })
  })

  it('keeps profiles independent', async () => {
    const { open } = await fixture()
    const { store } = await open(['main', 'staging'])
    await store.defineMcp('main', 'srv', 'r1')
    expect(store.snapshot('staging').mcp).toEqual({})
  })
})

describe('durability', () => {
  it('restores decisions after the process restarts', async () => {
    const { root, open } = await fixture()
    const first = await open()
    await first.store.applyScan('main', scan(['a']))
    await first.store.defineMcp('main', 'srv', 'r1')
    await first.store.setMcpTrust('main', 'srv', 'r1', 'trusted')
    await first.store.close()
    await first.ctx.fiber.dispose()
    const second = await open()
    expect(second.store.skillState('main', 'a', { revision: 'a-r1', capabilityHash: 'a-cap' }).trust).toBe('trusted')
    expect(second.store.snapshot('main').mcp.srv?.trust).toBe('trusted')
    expect(await readdir(root)).toContain(`${governanceDomain.name}.json`)
  })

  it('writes the record as readable JSON and fails loud on a record that no longer validates', async () => {
    const { root, open } = await fixture()
    const first = await open()
    await first.store.defineMcp('main', 'srv', 'r1')
    await first.store.close()
    await first.ctx.fiber.dispose()
    const file = join(root, `${governanceDomain.name}.json`)
    expect(await readFile(file, 'utf8')).toContain('"srv"')
    const stored = JSON.parse(await readFile(file, 'utf8')) as { tables: { profiles: { main: { mcp: Record<string, unknown> } } } }
    stored.tables.profiles.main.mcp.srv = { revision: '', trust: 'trusted', desired: 'enabled' }
    await writeFile(file, JSON.stringify(stored))
    await expect(open()).rejects.toMatchObject({ code: 'invalid-record' })
  })

  it('finishes queued changes before closing and refuses changes afterwards', async () => {
    const { open } = await fixture()
    const { store } = await open()
    const pending = store.defineMcp('main', 'srv', 'r1')
    await store.close()
    expect(await pending).toMatchObject({ revision: 'r1' })
    await expect(store.defineMcp('main', 'srv', 'r2')).rejects.toMatchObject({ code: 'closed' })
  })
})
