import { describe, expect, it } from 'vitest'
import { emptyGovernance, type McpDecision, type SkillGovernance } from '../src/index.ts'
import {
  effectiveSkillState,
  knownSkillIds,
  mcpDecisionAfterDefinition,
  mcpMayStart,
  skillDecisionsAfterScan,
} from '../src/trust.ts'

function skills(overrides: Partial<SkillGovernance> = {}): SkillGovernance {
  return { ...emptyGovernance().skills, ...overrides }
}

const capability = { a: 'cap-a', b: 'cap-b', review: 'cap-r', constructor: 'cap-c' }

describe('skillDecisionsAfterScan', () => {
  it('trusts and enables a Skill seen for the first time', () => {
    const result = skillDecisionsAfterScan(skills(), {
      current: [{ resourceId: 'a', revision: 'r1' }],
      observed: [{ resourceId: 'a', revision: 'r1' }],
      capability,
    })
    expect(result).toEqual({
      trust: { a: { revision: 'r1', capabilityHash: 'cap-a', state: 'trusted' } },
      desired: { a: 'enabled' },
      changed: true,
    })
  })

  it('starts a Skill that requires review untrusted and disabled', () => {
    const result = skillDecisionsAfterScan(skills(), {
      current: [{ resourceId: 'review', revision: 'r1', reviewRequired: true }],
      observed: [{ resourceId: 'review', revision: 'r1', reviewRequired: true }],
      capability,
    })
    expect(result.trust.review?.state).toBe('untrusted')
    expect(result.desired.review).toBe('disabled')
  })

  it('does not decide for a Skill the store already knows, a removed Skill, or a Skill with no capability hash', () => {
    const known = skills({ discovered: ['a'], removed: ['b'] })
    const result = skillDecisionsAfterScan(known, {
      current: [{ resourceId: 'a', revision: 'r1' }, { resourceId: 'b', revision: 'r1' }, { resourceId: 'c', revision: 'r1' }],
      observed: [{ resourceId: 'a', revision: 'r1' }, { resourceId: 'b', revision: 'r1' }, { resourceId: 'c', revision: 'r1' }],
      capability,
    })
    expect(result).toEqual({ trust: {}, desired: {}, changed: false })
  })

  it('treats a Skill with a trust or enable record as known even when it was never discovered', () => {
    const trustOnly = skills({ trust: { a: { revision: 'r1', capabilityHash: 'cap-a', state: 'rejected' } } })
    const desiredOnly = skills({ desired: { b: 'disabled' } })
    expect([...knownSkillIds(trustOnly)]).toEqual(['a'])
    expect([...knownSkillIds(desiredOnly)]).toEqual(['b'])
    const result = skillDecisionsAfterScan(desiredOnly, {
      current: [{ resourceId: 'b', revision: 'r1' }],
      observed: [{ resourceId: 'b', revision: 'r1' }],
      capability,
    })
    expect(result.trust).toEqual({})
    expect(result.desired).toEqual({ b: 'disabled' })
  })

  it('keeps a decision across an edit by rebinding it to the scanned revision and capability hash', () => {
    const stored = skills({
      discovered: ['a'],
      trust: { a: { revision: 'old', capabilityHash: 'old-cap', state: 'rejected' } },
      desired: { a: 'disabled' },
    })
    const result = skillDecisionsAfterScan(stored, {
      current: [{ resourceId: 'a', revision: 'r2' }],
      observed: [],
      capability,
    })
    expect(result.trust.a).toEqual({ revision: 'r2', capabilityHash: 'cap-a', state: 'rejected' })
    expect(result.desired.a).toBe('disabled')
    expect(result.changed).toBe(true)
  })

  it('returns a reviewed Skill to untrusted when its revision or capability hash changes, and only then', () => {
    const stored = skills({
      discovered: ['review'],
      trust: { review: { revision: 'r1', capabilityHash: 'cap-r', state: 'trusted' } },
    })
    const unchanged = skillDecisionsAfterScan(stored, {
      current: [{ resourceId: 'review', revision: 'r1', reviewRequired: true }],
      observed: [],
      capability,
    })
    expect(unchanged.trust.review?.state).toBe('trusted')
    expect(unchanged.changed).toBe(false)
    const edited = skillDecisionsAfterScan(stored, {
      current: [{ resourceId: 'review', revision: 'r2', reviewRequired: true }],
      observed: [],
      capability,
    })
    expect(edited.trust.review).toEqual({ revision: 'r2', capabilityHash: 'cap-r', state: 'untrusted' })
    const capabilityEdited = skillDecisionsAfterScan(stored, {
      current: [{ resourceId: 'review', revision: 'r1', reviewRequired: true }],
      observed: [],
      capability: { ...capability, review: 'cap-new' },
    })
    expect(capabilityEdited.trust.review?.state).toBe('untrusted')
  })

  it('drops decisions of Skills that are gone or have no capability hash', () => {
    const stored = skills({
      discovered: ['a', 'b'],
      trust: {
        a: { revision: 'r1', capabilityHash: 'cap-a', state: 'trusted' },
        b: { revision: 'r1', capabilityHash: 'cap-b', state: 'trusted' },
      },
      desired: { a: 'enabled', b: 'enabled' },
    })
    const result = skillDecisionsAfterScan(stored, {
      current: [{ resourceId: 'a', revision: 'r1' }],
      observed: [],
      capability: { b: 'cap-b' },
    })
    expect(result.trust).toEqual({})
    expect(result.desired).toEqual({ a: 'enabled' })
  })

  it('never reads inherited members of the capability map', () => {
    const result = skillDecisionsAfterScan(skills(), {
      current: [{ resourceId: 'toString', revision: 'r1' }],
      observed: [{ resourceId: 'toString', revision: 'r1' }],
      capability: {},
    })
    expect(result.trust).toEqual({})
  })
})

describe('effectiveSkillState', () => {
  const stored = skills({
    trust: { a: { revision: 'r1', capabilityHash: 'cap-a', state: 'trusted' } },
    desired: { a: 'enabled' },
  })

  it('applies a decision only to the revision and capability hash it was made for', () => {
    expect(effectiveSkillState(stored, 'a', { revision: 'r1', capabilityHash: 'cap-a' }))
      .toEqual({ trust: 'trusted', desired: 'enabled' })
    expect(effectiveSkillState(stored, 'a', { revision: 'r2', capabilityHash: 'cap-a' }).trust).toBe('untrusted')
    expect(effectiveSkillState(stored, 'a', { revision: 'r1', capabilityHash: 'other' }).trust).toBe('untrusted')
  })

  it('reports an unknown Skill as untrusted and disabled', () => {
    expect(effectiveSkillState(stored, 'missing', { revision: 'r1', capabilityHash: 'x' }))
      .toEqual({ trust: 'untrusted', desired: 'disabled' })
  })
})

describe('MCP rules', () => {
  const approved: McpDecision = { revision: 'r1', trust: 'trusted', desired: 'enabled' }

  it('starts a new or edited definition untrusted and disabled', () => {
    expect(mcpDecisionAfterDefinition(undefined, 'r1', {})).toEqual({ revision: 'r1', trust: 'untrusted', desired: 'disabled' })
    expect(mcpDecisionAfterDefinition(approved, 'r2', {})).toEqual({ revision: 'r2', trust: 'untrusted', desired: 'disabled' })
    expect(mcpDecisionAfterDefinition(approved, 'r2', { preservesBehavior: false }).trust).toBe('untrusted')
  })

  it('carries an approval over an edit that preserves behavior, but not over a new definition', () => {
    expect(mcpDecisionAfterDefinition(approved, 'r2', { preservesBehavior: true })).toEqual({ ...approved, revision: 'r2' })
    expect(mcpDecisionAfterDefinition(undefined, 'r1', { preservesBehavior: true }).trust).toBe('untrusted')
  })

  it('starts a server only when it is trusted, enabled, and decided for this revision', () => {
    expect(mcpMayStart(approved, 'r1')).toBe(true)
    expect(mcpMayStart(undefined, 'r1')).toBe(false)
    expect(mcpMayStart(approved, 'r2')).toBe(false)
    expect(mcpMayStart({ ...approved, trust: 'rejected' }, 'r1')).toBe(false)
    expect(mcpMayStart({ ...approved, desired: 'disabled' }, 'r1')).toBe(false)
  })
})
