import { describe, expect, it } from 'vitest'
import { MEMORY_DEFAULTS, resolveConfig, type MemoryMode } from '../src/config.ts'

describe('memory configuration', () => {
  it('applies the safe defaults', () => {
    const resolved = resolveConfig()
    expect(resolved.mode).toBe('off')
    expect(resolved.indexMaxBytes).toBe(MEMORY_DEFAULTS.indexMaxBytes)
    expect(resolved.tokenBudget).toBe(MEMORY_DEFAULTS.tokenBudget)
    expect(resolveConfig({ mode: 'auto' }).mode).toBe('auto')
  })

  it('rejects an unknown mode or an out-of-range limit', () => {
    expect(() => resolveConfig({ mode: 'sometimes' as MemoryMode }))
      .toThrow(expect.objectContaining({ code: 'MEMORY_INVALID_CONFIG' }))
    expect(() => resolveConfig({ indexMaxBytes: 0 }))
      .toThrow(expect.objectContaining({ code: 'MEMORY_INVALID_CONFIG' }))
    expect(() => resolveConfig({ tokenBudget: 1.5 }))
      .toThrow(expect.objectContaining({ code: 'MEMORY_INVALID_CONFIG' }))
    expect(() => resolveConfig({ totalMaxBytes: 2 * 1024 * 1024 }))
      .toThrow(expect.objectContaining({ code: 'MEMORY_INVALID_CONFIG' }))
  })
})
