import { describe, expect, it } from 'vitest'
import { parseVerdict } from '../src/parse.ts'

describe('parseVerdict', () => {
  it('reads a leading yes or no regardless of case and trailing text', () => {
    expect(parseVerdict('yes')).toBe('yes')
    expect(parseVerdict('  Yes, it promised more.')).toBe('yes')
    expect(parseVerdict('NO.')).toBe('no')
    expect(parseVerdict('\n no\n')).toBe('no')
  })

  it('rejects a malformed answer instead of guessing', () => {
    expect(() => parseVerdict('maybe')).toThrow(/unparseable side-model answer/)
    expect(() => parseVerdict('')).toThrow(/unparseable side-model answer/)
    expect(() => parseVerdict('?"')).toThrow(/unparseable side-model answer/)
  })
})
