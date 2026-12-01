import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { Principal } from '@deepseek-ai/dsh-typert-protocol'
import { describe, expect, it } from 'vitest'
import Principals, {
  MAX_TARGET_ID_LENGTH,
  OrgHierarchy,
  isAction,
  isTarget,
  isTargetKind,
  matchesAction,
  matchesTargetId,
  userPrincipal,
  type Actor,
  type Decision,
  type OrgUnit,
  type OrgUnitId,
} from '../src/index.ts'

const unit = (id: string, parent?: string): OrgUnit => ({
  id: brandString<OrgUnitId>(id),
  ...parent === undefined ? {} : { parent: brandString<OrgUnitId>(parent) },
})
const id = (value: string): OrgUnitId => brandString<OrgUnitId>(value)

describe('OrgHierarchy', () => {
  const hierarchy = new OrgHierarchy([unit('leaf', 'mid'), unit('root'), unit('mid', 'root'), unit('other')])

  it('lists a unit and its descendants breadth first, parents declared in any order', () => {
    expect(hierarchy.subtreeOf(id('root'))).toEqual(['root', 'mid', 'leaf'])
    expect(hierarchy.subtreeOf(id('leaf'))).toEqual(['leaf'])
  })

  it('answers membership and returns nothing for an unlisted unit', () => {
    expect(hierarchy.has(id('mid'))).toBe(true)
    expect(hierarchy.has(id('ghost'))).toBe(false)
    expect(hierarchy.subtreeOf(id('ghost'))).toEqual([])
  })

  it('rejects a duplicate id, an unknown parent, and a cycle', () => {
    expect(() => new OrgHierarchy([unit('a'), unit('a')])).toThrow('"a" is listed twice')
    expect(() => new OrgHierarchy([unit('a', 'ghost')])).toThrow('"a" names unknown parent "ghost"')
    expect(() => new OrgHierarchy([unit('a', 'b'), unit('b', 'a')])).toThrow('is part of a parent cycle')
    expect(() => new OrgHierarchy([unit('root'), unit('a', 'a')])).toThrow('"a" is part of a parent cycle')
  })
})

describe('matching', () => {
  it('accepts the four data verbs and bounded admin actions only', () => {
    for (const action of ['select', 'export', 'execute', 'discover', 'admin.reload', 'admin.a_b']) expect(isAction(action)).toBe(true)
    for (const action of ['admin.', 'admin.Reload', 'admin.1', `admin.${'a'.repeat(33)}`, 'delete', 'Select', 'select ']) {
      expect(isAction(action)).toBe(false)
    }
  })

  it('accepts known target kinds and ids of 1 to 256 units', () => {
    expect(isTargetKind('table')).toBe(true)
    expect(isTargetKind('tables')).toBe(false)
    expect(isTarget({ kind: 'table', id: 'orders' })).toBe(true)
    expect(isTarget({ kind: 'table', id: '' })).toBe(false)
    expect(isTarget({ kind: 'table', id: 'x'.repeat(MAX_TARGET_ID_LENGTH) })).toBe(true)
    expect(isTarget({ kind: 'table', id: 'x'.repeat(MAX_TARGET_ID_LENGTH + 1) })).toBe(false)
    expect(isTarget({ kind: 'nope', id: 'orders' })).toBe(false)
  })

  it('matches actions by equality or wildcard', () => {
    expect(matchesAction('*', 'export')).toBe(true)
    expect(matchesAction('select', 'select')).toBe(true)
    expect(matchesAction('select', 'export')).toBe(false)
  })

  it('matches target ids exactly, by prefix, or by wildcard', () => {
    expect(matchesTargetId('*', 'anything')).toBe(true)
    expect(matchesTargetId('sales.*', 'sales.orders')).toBe(true)
    expect(matchesTargetId('sales.*', 'hr.orders')).toBe(false)
    expect(matchesTargetId('sales.orders', 'sales.orders')).toBe(true)
    expect(matchesTargetId('sales.orders', 'sales.orders2')).toBe(false)
  })
})

describe('userPrincipal', () => {
  it('builds a credential-free user principal', () => {
    expect(userPrincipal('u1')).toEqual({ kind: 'user', id: 'u1' })
  })
})

describe('Principals', () => {
  class Stub extends Principals {
    actorOf(): Actor | undefined { return undefined }
    authorize(): Decision { throw new Error('unused') }
    expandRowScope(): { kind: 'all' } { return { kind: 'all' } }
    subtreeOf(unitId: OrgUnitId): OrgUnitId[] { return [unitId] }
  }

  it('registers itself as ctx.principals', () => {
    const ctx = new Context()
    const stub: Principals = new Stub(ctx)
    expect(ctx.principals.subtreeOf(id('z'))).toEqual(['z'])
    expect(stub.actorOf(userPrincipal('u1') satisfies Principal)).toBeUndefined()
    expect(stub.expandRowScope({ userId: userPrincipal('u1').id, roles: [] }, { kind: 'all_org' })).toEqual({ kind: 'all' })
    expect(stub.subtreeOf(id('a'))).toEqual(['a'])
    expect(() => stub.authorize(userPrincipal('u1'), 'select', { kind: 'table', id: 't' })).toThrow('unused')
  })
})
