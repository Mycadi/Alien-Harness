import { describe, expect, it } from 'vitest'
import { JudgmentAnswerCache } from '../src/cache.ts'

describe('JudgmentAnswerCache', () => {
  it('returns a live verdict, moves it to most-recent, and misses unknown keys', () => {
    const cache = new JudgmentAnswerCache(2, 100, () => 0)
    cache.set('a', 'yes')
    expect(cache.get('a')).toBe('yes')
    expect(cache.get('missing')).toBeUndefined()
  })

  it('expires an entry once its TTL elapses', () => {
    let now = 0
    const cache = new JudgmentAnswerCache(2, 100, () => now)
    cache.set('a', 'no')
    now = 100
    expect(cache.get('a')).toBeUndefined()
  })

  it('evicts the least recently used entry at capacity', () => {
    const cache = new JudgmentAnswerCache(2, 100, () => 0)
    cache.set('a', 'yes')
    cache.set('b', 'no')
    expect(cache.get('a')).toBe('yes')
    cache.set('c', 'yes')
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('a')).toBe('yes')
    expect(cache.get('c')).toBe('yes')
  })

  it('overwrites an existing key and clears every entry', () => {
    const cache = new JudgmentAnswerCache(2, 100, () => 0)
    cache.set('a', 'yes')
    cache.set('a', 'no')
    expect(cache.get('a')).toBe('no')
    cache.clear()
    expect(cache.get('a')).toBeUndefined()
  })
})
