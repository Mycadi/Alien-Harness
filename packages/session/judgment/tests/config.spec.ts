import { describe, expect, it } from 'vitest'
import { assertJudgmentConfig, judgmentConfigSchema, titleUseActive } from '../src/config.ts'
import type { JudgmentConfig } from '../src/config.ts'
import { config } from './harness.ts'

/** Parse a partial loader document the way Cordis resolves a plugin's config. */
function parse(source: unknown): JudgmentConfig {
  return judgmentConfigSchema(source as JudgmentConfig)
}

describe('judgmentConfigSchema', () => {
  it('fills every tunable default and leaves the route optional', () => {
    const parsed = parse({})
    expect(parsed).toMatchObject({
      timeoutMs: 15000,
      maxInputBytes: 16000,
      maxOutputTokens: 32,
      cache: { maxEntries: 2000, ttlMs: 2592000000 },
      uses: { stop: { enabled: false }, title: { enabled: false, refreshAfterPrompts: 0 } },
    })
    expect(parsed.route).toBeUndefined()
  })

  it('keeps an explicit route and use switch', () => {
    const parsed = parse({
      route: { provider: 'p', model: 'm' },
      uses: { title: { enabled: true, refreshAfterPrompts: 3 } },
    })
    expect(parsed.route).toEqual({ provider: 'p', model: 'm' })
    expect(parsed.uses.title).toEqual({ enabled: true, refreshAfterPrompts: 3 })
  })
})

describe('titleUseActive', () => {
  it('requires both the switch and a positive cadence', () => {
    expect(titleUseActive({ stop: { enabled: false }, title: { enabled: false, refreshAfterPrompts: 5 } })).toBe(false)
    expect(titleUseActive({ stop: { enabled: false }, title: { enabled: true, refreshAfterPrompts: 0 } })).toBe(false)
    expect(titleUseActive({ stop: { enabled: false }, title: { enabled: true, refreshAfterPrompts: 2 } })).toBe(true)
  })
})

describe('assertJudgmentConfig', () => {
  it('rejects an enabled use without a route and accepts a route or a disabled use', () => {
    expect(() => {
      assertJudgmentConfig(config({
        route: undefined,
        uses: { stop: { enabled: true }, title: { enabled: false, refreshAfterPrompts: 0 } },
      }))
    }).toThrow(/route \{ provider, model \} is required/)
    expect(() => {
      assertJudgmentConfig(config({
        route: undefined,
        uses: { stop: { enabled: false }, title: { enabled: true, refreshAfterPrompts: 2 } },
      }))
    }).toThrow(/route \{ provider, model \} is required/)
    expect(() => {
      assertJudgmentConfig(config({
        route: undefined,
        uses: { stop: { enabled: false }, title: { enabled: true, refreshAfterPrompts: 0 } },
      }))
    }).not.toThrow()
    expect(() => { assertJudgmentConfig(config()) }).not.toThrow()
  })
})
