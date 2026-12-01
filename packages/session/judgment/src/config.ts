/**
 * Judgment configuration schema and load-time validation.
 * @module @deepseek-ai/dsh-judgment/config
 */

import z from '@deepseek-ai/schemastery'
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout'
import type { JudgmentRoute } from './types.ts'

/** Per-use opt-in switches; every use is off by default. */
export interface JudgmentUsesConfig {
  /** Unexpected-stop detection: continue a turn whose final reply promised unfinished work. */
  readonly stop: {
    /** Whether the unexpected-stop check runs. */
    readonly enabled: boolean
  }
  /** Background title-drift checks after a number of operator prompts. */
  readonly title: {
    /** Whether the title-drift check runs. */
    readonly enabled: boolean
    /** Operator prompts counted between checks; zero keeps checks off. */
    readonly refreshAfterPrompts: number
  }
}

/** Complete `@deepseek-ai/dsh-judgment` configuration. */
export interface JudgmentConfig {
  /** Side-model route used by every active use; required when a use is enabled. */
  readonly route: JudgmentRoute | undefined
  /** End-to-end deadline for one auxiliary judgment request, in milliseconds. */
  readonly timeoutMs: number
  /** Maximum UTF-8 bytes in the judged context sent to the side model. */
  readonly maxInputBytes: number
  /** Output-token cap for one judgment request. */
  readonly maxOutputTokens: number
  /** Bounded in-memory answer cache; values live only in the current plugin instance. */
  readonly cache: {
    /** Maximum number of cached verdicts before least-recently-used eviction. */
    readonly maxEntries: number
    /** Entry lifetime in milliseconds. */
    readonly ttlMs: number
  }
  /** Opt-in uses, both off by default. */
  readonly uses: JudgmentUsesConfig
}

/** Loader schema with deployment defaults; every runtime-relevant value comes from here. */
export const judgmentConfigSchema: z<JudgmentConfig> = z.object({
  route: (z.object({
    provider: z.string().required(),
    model: z.string().required(),
  }) as z<JudgmentRoute | undefined>).default(undefined),
  timeoutMs: z.number().step(1).min(1).max(MAX_TIMER_DELAY_MS).default(15000),
  maxInputBytes: z.number().step(1).min(1).default(16000),
  maxOutputTokens: z.number().step(1).min(1).default(32),
  cache: z.object({
    maxEntries: z.number().step(1).min(1).default(2000),
    ttlMs: z.number().step(1).min(1).default(2592000000),
  }).default({}),
  uses: z.object({
    stop: z.object({ enabled: z.boolean().default(false) }).default({}),
    title: z.object({
      enabled: z.boolean().default(false),
      refreshAfterPrompts: z.number().step(1).min(0).default(0),
    }).default({}),
  }).default({}),
})

/**
 * Whether the title use asks its question under these switches.
 *
 * @param uses - The per-use switches from the loaded configuration.
 * @returns True when the title use is enabled with a positive prompt cadence.
 */
export function titleUseActive(uses: JudgmentUsesConfig): boolean {
  return uses.title.enabled && uses.title.refreshAfterPrompts > 0
}

/**
 * Reject a configuration whose enabled use has no side-model route.
 * @param config - configuration with loader defaults applied.
 * @throws {Error} when a use is enabled but no route is configured.
 */
export function assertJudgmentConfig(config: JudgmentConfig): void {
  if ((config.uses.stop.enabled || titleUseActive(config.uses)) && config.route === undefined) {
    throw new Error('judgment: route { provider, model } is required when uses.stop or uses.title is enabled')
  }
}
