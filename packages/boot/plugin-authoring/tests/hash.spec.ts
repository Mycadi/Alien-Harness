import { describe, expect, it } from 'vitest'
import { hashFileSet, reviewDigest } from '../src/hash.ts'
import type { AuthoringCandidate } from '../src/types.ts'
import { CandidateId } from '../src/types.ts'

describe('hashFileSet', () => {
  it('is independent of input order', () => {
    const a = hashFileSet([{ path: 'a.ts', content: '1' }, { path: 'b.ts', content: '2' }])
    const b = hashFileSet([{ path: 'b.ts', content: '2' }, { path: 'a.ts', content: '1' }])
    expect(a).toBe(b)
  })

  it('changes with content, path, and membership', () => {
    const base = hashFileSet([{ path: 'a.ts', content: '1' }])
    expect(hashFileSet([{ path: 'a.ts', content: '2' }])).not.toBe(base)
    expect(hashFileSet([{ path: 'b.ts', content: '1' }])).not.toBe(base)
    expect(hashFileSet([{ path: 'a.ts', content: '1' }, { path: 'b.ts', content: '2' }])).not.toBe(base)
  })

  it('distinguishes a path/content boundary shift', () => {
    // A naive concatenation would collide these two; the length-delimited encoding must not.
    expect(hashFileSet([{ path: 'ab', content: 'c' }])).not.toBe(hashFileSet([{ path: 'a', content: 'bc' }]))
  })

  it('tolerates equal paths without crashing the comparator', () => {
    expect(hashFileSet([{ path: 'a', content: '1' }, { path: 'a', content: '1' }])).toMatch(/^[a-f0-9]{64}$/u)
  })
})

describe('reviewDigest', () => {
  const record = (overrides: Partial<AuthoringCandidate> = {}): AuthoringCandidate => ({
    candidateId: CandidateId(`candidate-${'a'.repeat(32)}`),
    packageName: 'example',
    candidateHash: 'c',
    baseHash: null,
    reviewHash: null,
    tests: { hash: 'c', state: 'passed', output: '', completedAt: 'now' },
    origin: { sessionId: 's', agentId: 'a' },
    reviewer: null,
    state: 'review',
    message: '',
    createdAt: 1,
    ...overrides,
  })

  it('is stable for identical evidence', () => {
    expect(reviewDigest(record())).toBe(reviewDigest(record()))
  })

  it('changes when any bound evidence changes', () => {
    const base = reviewDigest(record())
    expect(reviewDigest(record({ packageName: 'other' }))).not.toBe(base)
    expect(reviewDigest(record({ baseHash: 'b' }))).not.toBe(base)
    expect(reviewDigest(record({ candidateHash: 'x' }))).not.toBe(base)
    expect(reviewDigest(record({ tests: { hash: 'z', state: 'passed', output: '', completedAt: 'now' } }))).not.toBe(base)
    expect(reviewDigest(record({ tests: null }))).not.toBe(base)
    expect(reviewDigest(record({ origin: { sessionId: 'other', agentId: 'a' } }))).not.toBe(base)
    expect(reviewDigest(record({ origin: { sessionId: 's', agentId: 'a', toolCallId: 'call' } }))).not.toBe(base)
  })
})
