import { describe, expect, it } from 'vitest'
import { resolveConfig } from '../src/config.ts'
import { fitIndex, memoryFile, memoryRevision, validateMemoryFile } from '../src/content.ts'
import { MemoryError } from '../src/error.ts'

const LIMITS = resolveConfig({ mode: 'auto' })

describe('memory file values', () => {
  it('derives hash, byte length, and line count', () => {
    const file = memoryFile('MEMORY.md', 'one\ntwo')
    expect(file.name).toBe('MEMORY.md')
    expect(file.lines).toBe(2)
    expect(file.bytes).toBe(Buffer.byteLength('one\ntwo'))
    expect(file.hash).toHaveLength(64)
    expect(memoryFile('note.md', '').lines).toBe(0)
  })

  it('changes the revision when any stored file changes', () => {
    const base = memoryRevision([memoryFile('MEMORY.md', 'a')])
    expect(memoryRevision([memoryFile('MEMORY.md', 'a')])).toBe(base)
    expect(memoryRevision([memoryFile('MEMORY.md', 'b')])).not.toBe(base)
    expect(memoryRevision([])).not.toBe(base)
  })

  it('enforces the index byte and line caps and the topic byte cap', () => {
    const limits = resolveConfig({ mode: 'auto', indexMaxBytes: 5, indexMaxLines: 1, topicMaxBytes: 3 })
    expect(() => { validateMemoryFile(memoryFile('MEMORY.md', 'ok'), limits) }).not.toThrow()
    expect(() => { validateMemoryFile(memoryFile('MEMORY.md', 'too long'), limits) })
      .toThrow(expect.objectContaining({ code: 'MEMORY_CONSOLIDATION_REQUIRED' }))
    expect(() => { validateMemoryFile(memoryFile('MEMORY.md', 'a\nb'), limits) })
      .toThrow(expect.objectContaining({ code: 'MEMORY_CONSOLIDATION_REQUIRED' }))
    expect(() => { validateMemoryFile(memoryFile('topic.md', 'abcd'), limits) })
      .toThrow(expect.objectContaining({ code: 'MEMORY_CONSOLIDATION_REQUIRED' }))
  })
})

describe('index truncation', () => {
  const notice = (omittedLines: number, firstOmittedLine: number, omittedBytes: number) =>
    `[cut ${String(omittedLines)} from ${String(firstOmittedLine)} about ${String(omittedBytes)}]`

  it('leaves content that fits untouched', () => {
    expect(fitIndex('a\nb', 1000, notice, 'brief')).toEqual({ content: 'a\nb', omitted: false })
  })

  it('cuts at a whole line and names what was omitted', () => {
    const content = Array.from({ length: 50 }, (_, index) => `line ${String(index)}`).join('\n')
    const result = fitIndex(content, 60, notice, 'brief')
    expect(result.omitted).toBe(true)
    expect(Buffer.byteLength(result.content)).toBeLessThanOrEqual(60)
    expect(result.content).toMatch(/^line 0\n(?:line \d+\n)*\[cut \d+ from \d+ about \d+\]$/)
  })

  it('omits a line that does not fit whole', () => {
    const result = fitIndex('short\nthis-line-is-far-longer-than-the-budget', 40, notice, 'brief')
    expect(result.content).not.toContain('this-line-is-far-longer-than-the-budget')
  })

  it('falls back to the brief notice when even the notice cannot fit', () => {
    const result = fitIndex('a\nb\nc', 1, notice, 'brief')
    expect(result).toEqual({ content: 'brief', omitted: true })
  })
})

describe('size caps', () => {
  it('reports a consolidation-required failure', () => {
    expect(new MemoryError('x', 'MEMORY_CONSOLIDATION_REQUIRED').code).toBe('MEMORY_CONSOLIDATION_REQUIRED')
    expect(LIMITS.indexMaxBytes).toBeGreaterThan(0)
  })
})
