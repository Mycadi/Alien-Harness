/**
 * Configuration for the workspace file-memory plugin.
 * @module @deepseek-ai/dsh-memory-file/config
 */

import z from '@deepseek-ai/schemastery'
import { MemoryError } from './error.ts'

/** How agent access to workspace memory is gated. */
export type MemoryMode = 'off' | 'ask' | 'auto'

/**
 * User-facing configuration. Every field is optional; {@link resolveConfig}
 * fills the documented default for an omitted field.
 */
export interface Config {
  /**
   * Agent access mode. `off` injects no context and registers no write tool;
   * `ask` requires human approval before every write; `auto` writes without
   * approval. Defaults to `off`.
   */
  mode?: MemoryMode
  /** UTF-8 byte cap for the `MEMORY.md` index file. */
  indexMaxBytes?: number
  /** Line cap for the `MEMORY.md` index file. */
  indexMaxLines?: number
  /** UTF-8 byte cap for one topic file. */
  topicMaxBytes?: number
  /** UTF-8 byte cap across every file in one workspace memory directory. */
  totalMaxBytes?: number
  /** UTF-8 byte cap for the index text injected into the model context. */
  tokenBudget?: number
}

/** Documented defaults for every {@link Config} field. */
export const MEMORY_DEFAULTS = Object.freeze({
  mode: 'off',
  indexMaxBytes: 16 * 1024,
  indexMaxLines: 200,
  topicMaxBytes: 32 * 1024,
  totalMaxBytes: 256 * 1024,
  tokenBudget: 8192,
} satisfies Required<Config>)

/** Schemastery validation for {@link Config}. */
export const Config: z<Config> = z.object({
  mode: z.union(['off', 'ask', 'auto'] as const).default(MEMORY_DEFAULTS.mode),
  indexMaxBytes: z.number().step(1).min(1).default(MEMORY_DEFAULTS.indexMaxBytes),
  indexMaxLines: z.number().step(1).min(1).default(MEMORY_DEFAULTS.indexMaxLines),
  topicMaxBytes: z.number().step(1).min(1).default(MEMORY_DEFAULTS.topicMaxBytes),
  totalMaxBytes: z.number().step(1).min(1).default(MEMORY_DEFAULTS.totalMaxBytes),
  tokenBudget: z.number().step(1).min(1).default(MEMORY_DEFAULTS.tokenBudget),
})

/** Validated configuration with every default filled in. */
export interface ResolvedConfig {
  /** Effective agent access mode. */
  readonly mode: MemoryMode
  /** UTF-8 byte cap for the index file. */
  readonly indexMaxBytes: number
  /** Line cap for the index file. */
  readonly indexMaxLines: number
  /** UTF-8 byte cap for one topic file. */
  readonly topicMaxBytes: number
  /** UTF-8 byte cap across every file in one workspace memory directory. */
  readonly totalMaxBytes: number
  /** UTF-8 byte cap for the injected index text. */
  readonly tokenBudget: number
}

/** Largest accepted limit, so a nonsensical cap fails at load rather than at the first write. */
const MAX_LIMIT = 1024 * 1024

/**
 * Fill defaults and reject a configuration that cannot be honored.
 * @param config - user-facing configuration; an omitted value resolves to its default.
 * @returns the validated configuration with every field present.
 * @throws {MemoryError} `MEMORY_INVALID_CONFIG` for an unknown mode or an out-of-range limit.
 */
export function resolveConfig(config: Config = {}): ResolvedConfig {
  const modeInput: unknown = config.mode ?? MEMORY_DEFAULTS.mode
  if (modeInput !== 'off' && modeInput !== 'ask' && modeInput !== 'auto') {
    throw new MemoryError(`invalid memory mode ${JSON.stringify(modeInput)}`, 'MEMORY_INVALID_CONFIG')
  }
  const mode: MemoryMode = modeInput
  const limits = {
    indexMaxBytes: config.indexMaxBytes ?? MEMORY_DEFAULTS.indexMaxBytes,
    indexMaxLines: config.indexMaxLines ?? MEMORY_DEFAULTS.indexMaxLines,
    topicMaxBytes: config.topicMaxBytes ?? MEMORY_DEFAULTS.topicMaxBytes,
    totalMaxBytes: config.totalMaxBytes ?? MEMORY_DEFAULTS.totalMaxBytes,
    tokenBudget: config.tokenBudget ?? MEMORY_DEFAULTS.tokenBudget,
  }
  for (const [key, value] of Object.entries(limits)) {
    if (!Number.isSafeInteger(value) || value < 1 || value > MAX_LIMIT) {
      throw new MemoryError(`invalid memory limit ${key}=${String(value)}`, 'MEMORY_INVALID_CONFIG')
    }
  }
  return Object.freeze({ mode, ...limits })
}
