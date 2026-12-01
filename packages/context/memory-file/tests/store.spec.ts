import { describe, expect, it } from 'vitest'
import { mkdtempSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveConfig } from '../src/config.ts'
import { memoryFile } from '../src/content.ts'
import { MemoryStore } from '../src/store.ts'

const signal = new AbortController().signal
const LIMITS = resolveConfig({ mode: 'auto' })

function temp(): { store: MemoryStore; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-mem-store-'))
  return { store: new MemoryStore(dir), dir }
}

describe('memory store', () => {
  it('reads a missing file as empty and rejects a bad name', () => {
    const { store } = temp()
    expect(store.read('MEMORY.md').content).toBe('')
    expect(store.list()).toEqual([])
    expect(() => store.read('../evil.md'))
      .toThrow(expect.objectContaining({ code: 'MEMORY_INVALID_PATH' }))
  })

  it('commits a file atomically and lists the index first', async () => {
    const { store, dir } = temp()
    const result = await store.commit(memoryFile('topic.md', 'topic body'), undefined, LIMITS, signal)
    expect(result.previousHash).toBe(memoryFile('topic.md', '').hash)
    await store.commit(memoryFile('MEMORY.md', 'index body'), undefined, LIMITS, signal)
    expect(store.list().map(file => file.name)).toEqual(['MEMORY.md', 'topic.md'])
    expect(readdirSync(dir).some(name => name.endsWith('.tmp'))).toBe(false)
  })

  it('refuses a stale base hash without changing the file', async () => {
    const { store } = temp()
    await store.commit(memoryFile('MEMORY.md', 'first'), undefined, LIMITS, signal)
    const stale = memoryFile('MEMORY.md', 'stale').hash
    await expect(store.commit(memoryFile('MEMORY.md', 'second'), stale, LIMITS, signal))
      .rejects.toMatchObject({ code: 'MEMORY_CONFLICT' })
    expect(store.read('MEMORY.md').content).toBe('first')
    await store.commit(memoryFile('MEMORY.md', 'second'), memoryFile('MEMORY.md', 'first').hash, LIMITS, signal)
    expect(store.read('MEMORY.md').content).toBe('second')
  })

  it('refuses a file over its own cap and over the total cap', async () => {
    const { store } = temp()
    const narrowTopic = resolveConfig({ mode: 'auto', topicMaxBytes: 3 })
    await expect(store.commit(memoryFile('topic.md', 'abcd'), undefined, narrowTopic, signal))
      .rejects.toMatchObject({ code: 'MEMORY_CONSOLIDATION_REQUIRED' })
    const smallTotal = resolveConfig({ mode: 'auto', totalMaxBytes: 8 })
    await store.commit(memoryFile('MEMORY.md', '12345'), undefined, smallTotal, signal)
    await expect(store.commit(memoryFile('topic.md', '67890'), undefined, smallTotal, signal))
      .rejects.toMatchObject({ code: 'MEMORY_CONSOLIDATION_REQUIRED' })
  })

  it('refuses to read an implausibly large file', () => {
    const { store, dir } = temp()
    writeFileSync(join(dir, 'big.md'), 'x'.repeat(1024 * 1024 + 1))
    expect(() => store.read('big.md'))
      .toThrow(expect.objectContaining({ code: 'MEMORY_CONSOLIDATION_REQUIRED' }))
  })

  it('refuses a directory holding too many files', () => {
    const { store, dir } = temp()
    for (let index = 0; index < 129; index += 1) writeFileSync(join(dir, `note-${String(index)}.md`), 'x')
    expect(statSync(dir).isDirectory()).toBe(true)
    expect(() => store.list())
      .toThrow(expect.objectContaining({ code: 'MEMORY_CONSOLIDATION_REQUIRED' }))
  })
})
