import { describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  INDEX_FILE,
  canonicalPath,
  isMemoryFileName,
  memoryRoot,
  sha256Hex,
  workspaceMemoryDir,
} from '../src/paths.ts'

describe('memory paths', () => {
  it('hashes a canonical workspace path deterministically and isolates workspaces', () => {
    const home = mkdtempSync(join(tmpdir(), 'dsh-mem-home-'))
    const first = mkdtempSync(join(tmpdir(), 'dsh-mem-ws-a-'))
    const second = mkdtempSync(join(tmpdir(), 'dsh-mem-ws-b-'))
    const directory = workspaceMemoryDir(home, first)
    expect(directory).toBe(workspaceMemoryDir(home, first))
    expect(directory).not.toBe(workspaceMemoryDir(home, second))
    expect(directory).toBe(join(memoryRoot(home), 'workspaces', sha256Hex(canonicalPath(first))))
  })

  it('canonicalizes a missing suffix to the same directory the created path resolves to', () => {
    const home = mkdtempSync(join(tmpdir(), 'dsh-mem-home-'))
    const target = join(home, 'workspaces', 'not-yet')
    const before = canonicalPath(target)
    mkdirSync(target, { recursive: true })
    expect(canonicalPath(target)).toBe(before)
  })

  it('propagates a resolution error that is not absence', () => {
    expect(() => canonicalPath('\u0000bad')).toThrow()
  })

  it('accepts only bare memory file names', () => {
    expect(INDEX_FILE).toBe('MEMORY.md')
    expect(isMemoryFileName('MEMORY.md')).toBe(true)
    expect(isMemoryFileName('conventions-2.md')).toBe(true)
    expect(isMemoryFileName('sub/notes.md')).toBe(false)
    expect(isMemoryFileName('.hidden.md')).toBe(false)
    expect(isMemoryFileName('notes.txt')).toBe(false)
  })
})
