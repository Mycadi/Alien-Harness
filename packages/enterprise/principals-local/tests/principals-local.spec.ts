import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { userPrincipal, type Actor, type Decision, type OrgUnitId, type PrincipalUserId, type Target } from '@deepseek-ai/dsh-principals'
import type { Principal } from '@deepseek-ai/dsh-typert-protocol'
import { afterAll, describe, expect, it } from 'vitest'
import LocalPrincipals, { type Config } from '../src/index.ts'

const dir = mkdtempSync(join(tmpdir(), 'dsh-principals-local-'))
afterAll(() => { rmSync(dir, { recursive: true, force: true }) })

let counter = 0
function writePolicy(document: unknown): string {
  counter += 1
  const path = join(dir, `policy-${String(counter)}.json`)
  writeFileSync(path, typeof document === 'string' ? document : JSON.stringify(document))
  return path
}

const POLICY = {
  version: 1,
  orgUnits: [
    { id: 'east-1', parent: 'east' },
    { id: 'hq' },
    { id: 'east', parent: 'hq' },
    { id: 'west', parent: 'hq' },
  ],
  users: [
    { id: 'alice', orgUnit: 'east', roles: ['analyst', 'auditor'] },
    { id: 'bob', roles: [] },
    { id: 'carol', orgUnit: 'east-1', roles: ['expiring'] },
  ],
  roles: [
    {
      name: 'analyst',
      rules: [
        { effect: 'deny', actions: ['export'], targets: [{ kind: 'table', id: 'sales.secret' }], reason: 'secret-data' },
        {
          effect: 'allow',
          actions: ['select', 'export'],
          targets: [{ kind: 'table', id: 'sales.*' }],
          rowFilter: { kind: 'dept_subtree' },
          fieldMask: { visible: ['id'], masked: ['ssn'] },
          limits: { maxRows: 10, exportRequiresGrant: true },
        },
        { effect: 'allow', actions: ['discover'], targets: [{ kind: 'db', id: 'sales' }], reason: 'sales-read' },
        { effect: 'require_approval', actions: ['*'], targets: [{ kind: 'db', id: '*' }] },
      ],
    },
    {
      name: 'auditor',
      rules: [
        { effect: 'allow', actions: ['select', 'admin.audit'], targets: [{ kind: 'table', id: 'hr.*' }], expiresAt: '2030-01-01T00:00:00Z' },
      ],
    },
    {
      name: 'expiring',
      rules: [
        { effect: 'allow', actions: ['select'], targets: [{ kind: 'table', id: 'x' }], expiresAt: '2026-01-01T00:00:00Z', reason: 'temporary' },
        { effect: 'allow', actions: ['select'], targets: [{ kind: 'table', id: 'x' }], reason: 'fallback' },
      ],
    },
  ],
}

const config = (policyFile: string, overrides: Partial<Config> = {}): Config => ({
  policyFile,
  maxPolicyBytes: 1024 * 1024,
  maxPolicyDepth: 16,
  ...overrides,
})

function create(document: unknown = POLICY, overrides: Partial<Config> = {}): LocalPrincipals {
  return new LocalPrincipals(new Context(), config(writePolicy(document), overrides))
}

/** Provider whose clock a test sets. */
class Clocked extends LocalPrincipals {
  at = Date.parse('2026-06-01T00:00:00Z')
  protected override now(): number { return this.at }
}

const ALICE = userPrincipal('alice')
const table = (id: string): Target => ({ kind: 'table', id })
const unit = (id: string): OrgUnitId => brandString<OrgUnitId>(id)

function invalidMessage(document: unknown, overrides: Partial<Config> = {}): string {
  try {
    create(document, overrides)
  } catch (error) {
    expect(error).toBeInstanceOf(HarnessError)
    expect((error as HarnessError).code).toBe('PRINCIPALS_POLICY_INVALID')
    return (error as HarnessError).message
  }
  throw new Error('expected the policy to be rejected')
}

describe('authorize', () => {
  it('returns the first matching rule, with row filter, field mask, and limits of an allow', () => {
    const decision = create().authorize(ALICE, 'select', table('sales.orders'))
    expect(decision).toMatchObject({
      effect: 'allow',
      rowFilter: { kind: 'dept_subtree' },
      fieldMask: { visible: ['id'], masked: ['ssn'] },
      limits: { maxRows: 10, exportRequiresGrant: true },
      reason: 'analyst#1',
    })
    expect(decision).not.toHaveProperty('expiresAt')
  })

  it('lets an earlier deny rule win over a later allow, and reports its reason', () => {
    expect(create().authorize(ALICE, 'export', table('sales.secret'))).toMatchObject({ effect: 'deny', reason: 'secret-data' })
    expect(create().authorize(ALICE, 'export', table('sales.orders'))).toMatchObject({ effect: 'allow' })
  })

  it('reports an explicit rule reason in place of the rule name', () => {
    expect(create().authorize(ALICE, 'discover', { kind: 'db', id: 'sales' })).toMatchObject({ effect: 'allow', reason: 'sales-read' })
  })

  it('returns require_approval without row filter, field mask, or limits', () => {
    const decision = create().authorize(ALICE, 'execute', { kind: 'db', id: 'hr' })
    expect(decision).toMatchObject({ effect: 'require_approval', reason: 'analyst#3' })
    for (const key of ['rowFilter', 'fieldMask', 'limits', 'expiresAt']) expect(decision).not.toHaveProperty(key)
  })

  it('denies with no-grant when no rule covers the request', () => {
    const provider = create()
    expect(provider.authorize(ALICE, 'select', table('finance.ledger'))).toMatchObject({ effect: 'deny', reason: 'no-grant' })
    expect(provider.authorize(ALICE, 'select', { kind: 'field', id: 'sales.orders' })).toMatchObject({ effect: 'deny', reason: 'no-grant' })
    expect(provider.authorize(ALICE, 'admin.other', table('hr.pay'))).toMatchObject({ effect: 'deny', reason: 'no-grant' })
    expect(provider.authorize(userPrincipal('bob'), 'select', table('sales.orders'))).toMatchObject({ effect: 'deny', reason: 'no-grant' })
  })

  it('consults roles in listed order and carries the expiry of the matching rule', () => {
    const decision = create().authorize(ALICE, 'admin.audit', table('hr.pay'))
    expect(decision).toMatchObject({ effect: 'allow', reason: 'auditor#0', expiresAt: '2030-01-01T00:00:00Z' })
  })

  it('denies an unknown user and a principal that is not a user', () => {
    const provider = create()
    expect(provider.authorize(userPrincipal('mallory'), 'select', table('sales.orders'))).toMatchObject({ effect: 'deny', reason: 'unknown-principal' })
    const owner: Principal = { kind: 'owner' }
    expect(provider.authorize(owner, 'select', table('sales.orders'))).toMatchObject({ effect: 'deny', reason: 'unknown-principal' })
  })

  it('skips a rule at and after its expiry and falls through to the next rule', () => {
    const provider = new Clocked(new Context(), config(writePolicy(POLICY)))
    const carol = userPrincipal('carol')
    provider.at = Date.parse('2025-12-31T23:59:59Z')
    expect(provider.authorize(carol, 'select', table('x'))).toMatchObject({ reason: 'temporary', expiresAt: '2026-01-01T00:00:00Z' })
    provider.at = Date.parse('2026-01-01T00:00:00Z')
    expect(provider.authorize(carol, 'select', table('x'))).toMatchObject({ reason: 'fallback' })
  })

  it('uses the wall clock by default', () => {
    expect(create().authorize(ALICE, 'select', table('hr.pay'))).toMatchObject({ effect: 'allow' })
  })

  it('mints a distinct decision id per call and emits each decision', () => {
    const ctx = new Context()
    const provider = new LocalPrincipals(ctx, config(writePolicy(POLICY)))
    const seen: Decision[] = []
    ctx.on('principals/decision', (principal, action, target, decision) => {
      expect(principal).toEqual(ALICE)
      expect(action).toBe('select')
      expect(target).toEqual(table('sales.orders'))
      seen.push(decision)
    })
    const first = provider.authorize(ALICE, 'select', table('sales.orders'))
    const second = provider.authorize(ALICE, 'select', table('sales.orders'))
    expect(seen).toEqual([first, second])
    expect(first.decisionId).not.toBe(second.decisionId)
  })
})

describe('actors and org hierarchy', () => {
  const provider = create()

  it('resolves listed users and nothing else', () => {
    expect(provider.actorOf(ALICE)).toEqual({ userId: 'alice', orgUnit: 'east', roles: ['analyst', 'auditor'] })
    expect(provider.actorOf(userPrincipal('bob'))).toEqual({ userId: 'bob', roles: [] })
    expect(provider.actorOf(userPrincipal('mallory'))).toBeUndefined()
    expect(provider.actorOf({ kind: 'owner' })).toBeUndefined()
  })

  it('lists a unit and its descendants', () => {
    expect(provider.subtreeOf(unit('hq'))).toEqual(['hq', 'east', 'west', 'east-1'])
    expect(provider.subtreeOf(unit('ghost'))).toEqual([])
  })

  it('expands each row scope for an actor', () => {
    const alice = provider.actorOf(ALICE) as Actor
    const bob = provider.actorOf(userPrincipal('bob')) as Actor
    expect(provider.expandRowScope(alice, { kind: 'all_org' })).toEqual({ kind: 'all' })
    expect(provider.expandRowScope(alice, { kind: 'self' })).toEqual({ kind: 'self', userId: 'alice' })
    expect(provider.expandRowScope(alice, { kind: 'named_regions', regions: ['emea'] })).toEqual({ kind: 'regions', regions: ['emea'] })
    expect(provider.expandRowScope(alice, { kind: 'own_dept' })).toEqual({ kind: 'units', units: ['east'] })
    expect(provider.expandRowScope(alice, { kind: 'dept_subtree' })).toEqual({ kind: 'units', units: ['east', 'east-1'] })
    expect(provider.expandRowScope(bob, { kind: 'own_dept' })).toEqual({ kind: 'none' })
    expect(provider.expandRowScope(bob, { kind: 'dept_subtree' })).toEqual({ kind: 'none' })
    expect(bob.userId satisfies PrincipalUserId).toBe('bob')
  })
})

describe('reload', () => {
  it('replaces the policy and emits principals/changed', () => {
    const ctx = new Context()
    const path = writePolicy(POLICY)
    const provider = new LocalPrincipals(ctx, config(path))
    let changes = 0
    ctx.on('principals/changed', () => { changes += 1 })
    expect(provider.authorize(ALICE, 'select', table('sales.orders')).effect).toBe('allow')
    writeFileSync(path, JSON.stringify({ ...POLICY, users: [{ id: 'alice', roles: [] }] }))
    provider.reload()
    expect(changes).toBe(1)
    expect(provider.authorize(ALICE, 'select', table('sales.orders'))).toMatchObject({ effect: 'deny', reason: 'no-grant' })
  })

  it('keeps the previous policy and stays silent when the new file is invalid', () => {
    const ctx = new Context()
    const path = writePolicy(POLICY)
    const provider = new LocalPrincipals(ctx, config(path))
    let changes = 0
    ctx.on('principals/changed', () => { changes += 1 })
    writeFileSync(path, '{')
    expect(() => { provider.reload() }).toThrow(HarnessError)
    expect(changes).toBe(0)
    expect(provider.authorize(ALICE, 'select', table('sales.orders')).effect).toBe('allow')
  })
})

describe('policy loading', () => {
  it('applies Config defaults', () => {
    expect(LocalPrincipals.Config({ policyFile: 'policy.json' } as Config)).toEqual({ policyFile: 'policy.json', maxPolicyBytes: 1024 * 1024, maxPolicyDepth: 16 })
  })

  it('reports an unreadable file with its path', () => {
    const missing = join(dir, 'missing.json')
    try {
      new LocalPrincipals(new Context(), config(missing))
      throw new Error('expected a failure')
    } catch (error) {
      expect(error).toMatchObject({ code: 'PRINCIPALS_POLICY_UNREADABLE' })
      expect((error as HarnessError).message).toContain('missing.json')
    }
  })

  it('rejects an oversized file, malformed JSON, and a too-deep document', () => {
    expect(invalidMessage(POLICY, { maxPolicyBytes: 20 })).toContain('larger than 20 bytes')
    expect(invalidMessage('{')).toContain('not JSON')
    expect(invalidMessage(POLICY, { maxPolicyDepth: 1 })).toContain('principals policy is invalid')
  })

  it('accepts an empty policy', () => {
    const provider = create({ version: 1, orgUnits: [], users: [], roles: [] })
    expect(provider.authorize(ALICE, 'select', table('a'))).toMatchObject({ reason: 'unknown-principal' })
  })

  it('rejects schema violations and names the offending path', () => {
    const withRule = (rule: unknown): unknown => ({ ...POLICY, roles: [{ name: 'r', rules: [rule] }], users: [] })
    const rule = { effect: 'allow', actions: ['select'], targets: [{ kind: 'table', id: 'a' }] }
    expect(invalidMessage({ ...POLICY, version: 2 })).toContain('version')
    expect(invalidMessage({ ...POLICY, extra: true })).toContain('principals policy is invalid')
    expect(invalidMessage(withRule({ ...rule, actions: ['delete'] }))).toContain('an action or *')
    expect(invalidMessage(withRule({ ...rule, actions: [] }))).toContain('roles.0.rules.0.actions')
    expect(invalidMessage(withRule({ ...rule, targets: [{ kind: 'nope', id: 'a' }] }))).toContain('roles.0.rules.0.targets.0.kind')
    expect(invalidMessage(withRule({ ...rule, expiresAt: 'tomorrow' }))).toContain('roles.0.rules.0.expiresAt')
    expect(invalidMessage(withRule({ ...rule, effect: 'deny', rowFilter: { kind: 'self' } }))).toContain('apply to allow rules only')
    expect(invalidMessage(withRule({ ...rule, effect: 'require_approval', limits: { maxRows: 1 } }))).toContain('apply to allow rules only')
    expect(invalidMessage(withRule({ ...rule, rowFilter: { kind: 'named_regions', regions: [] } }))).toContain('rowFilter')
  })

  it('rejects references that cannot be resolved', () => {
    expect(invalidMessage({ ...POLICY, roles: [...POLICY.roles, { name: 'analyst', rules: [] }] })).toContain('role "analyst" is defined twice')
    expect(invalidMessage({ ...POLICY, users: [...POLICY.users, { id: 'bob', roles: [] }] })).toContain('user "bob" is listed twice')
    expect(invalidMessage({ ...POLICY, users: [{ id: 'dave', roles: ['ghost'] }] })).toContain('user "dave" names undefined role "ghost"')
    expect(invalidMessage({ ...POLICY, users: [{ id: 'dave', orgUnit: 'moon', roles: [] }] })).toContain('user "dave" names unlisted org unit "moon"')
    expect(invalidMessage({ ...POLICY, orgUnits: [{ id: 'a', parent: 'ghost' }] })).toContain('"a" names unknown parent "ghost"')
    expect(invalidMessage({ ...POLICY, orgUnits: [{ id: 'a', parent: 'b' }, { id: 'b', parent: 'a' }] })).toContain('parent cycle')
  })
})
