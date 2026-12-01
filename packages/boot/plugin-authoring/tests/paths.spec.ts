import { describe, expect, it } from 'vitest'
import { PluginAuthoringError } from '../src/error.ts'
import { assertCandidateId, assertSafeRelativePath, CANDIDATE_ID_PATTERN } from '../src/paths.ts'

describe('assertSafeRelativePath', () => {
  it.each(['index.ts', 'a/b/c.ts', 'package.json', 'src/deep/nested.ts'])('accepts %j', (path) => {
    expect(() => { assertSafeRelativePath(path) }).not.toThrow()
  })

  it.each([
    ['', 'empty'],
    ['a\0b', 'NUL byte'],
    ['a\\b', 'backslash'],
    ['C:/x', 'drive colon'],
    ['C:x', 'drive-relative colon'],
    ['/absolute', 'absolute'],
    ['../escape', 'parent segment'],
    ['a/../b', 'interior parent segment'],
    ['a/./b', 'current segment'],
    ['a//b', 'empty segment'],
    ['./a', 'leading current segment'],
  ])('rejects %j (%s)', (path) => {
    expect(() => { assertSafeRelativePath(path) }).toThrow(PluginAuthoringError)
    try {
      assertSafeRelativePath(path)
    } catch (error) {
      expect((error as PluginAuthoringError).code).toBe('UNSAFE_PATH')
    }
  })
})

describe('assertCandidateId', () => {
  it('accepts a generated id', () => {
    expect(() => { assertCandidateId(`candidate-${'a'.repeat(32)}`) }).not.toThrow()
    expect(CANDIDATE_ID_PATTERN.test(`candidate-${'0123456789abcdef'.repeat(2)}`)).toBe(true)
  })

  it.each(['candidate-', 'candidate-zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz', 'candidate-abc', ''])(
    'rejects malformed id %j',
    (id) => {
      expect(() => { assertCandidateId(id) }).toThrow(PluginAuthoringError)
      try {
        assertCandidateId(id)
      } catch (error) {
        expect((error as PluginAuthoringError).code).toBe('INVALID_CANDIDATE_ID')
      }
    },
  )
})
