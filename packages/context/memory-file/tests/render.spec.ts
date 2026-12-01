import { describe, expect, it } from 'vitest'
import { memoryFile } from '../src/content.ts'
import { renderMemoryNote } from '../src/render.ts'

describe('memory note rendering', () => {
  it('renders the empty-index stand-in', () => {
    const note = renderMemoryNote({ directory: '/tmp/mem', mode: 'auto', files: [], tokenBudget: 100 })
    expect(note.content).toContain('(No memory saved yet.)')
    expect(note.omitted).toBe(false)
    expect(note.sections[0]).toEqual({ name: 'memory', text: note.content })
  })

  it('includes a fitting index unchanged', () => {
    const note = renderMemoryNote({
      directory: '/tmp/mem',
      mode: 'ask',
      files: [memoryFile('MEMORY.md', 'short')],
      tokenBudget: 1000,
    })
    expect(note.content).toContain('short')
    expect(note.omitted).toBe(false)
  })

  it('names a single omitted line in the truncation notice', () => {
    const note = renderMemoryNote({
      directory: '/tmp/mem',
      mode: 'auto',
      files: [memoryFile('MEMORY.md', `a\n${'b'.repeat(400)}`)],
      tokenBudget: 200,
    })
    expect(note.omitted).toBe(true)
    expect(note.content).toContain('1 more line (about')
  })
})
