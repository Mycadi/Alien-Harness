/**
 * Redaction rules for the `session-telemetry/record` waterfall. Each exported record is either reduced to its
 * identity attributes (`metadata`) or kept with a redacted, length-bounded body (`content`). The canonical
 * session log is never rewritten; only the exported copy changes.
 * @module @deepseek-ai/dsh-session-telemetry-redaction
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { redactText, type RedactRules } from '@deepseek-ai/dsh-error-sanitization'
import type { SessionTelemetryRecord } from '@deepseek-ai/dsh-session-telemetry'

export const name = 'session-telemetry-redaction'

/** Body that replaces the original payload of every record in `metadata` mode. */
export const WITHHELD_BODY = '[WITHHELD:metadata-mode]'

/** What an exported record keeps. */
export type RedactionMode = 'metadata' | 'content'

/** Local locations that redaction replaces. */
export interface RedactionPaths {
  /** Home directory, replaced by `~`. */
  home?: string
  /** Workspace root, replaced by `<workspace>` before the home rule runs. */
  workspaceRoot?: string
  /** User name whose `/Users/<name>` and `/home/<name>` directories are replaced by `~`. */
  username?: string
}

/** One caller-defined redaction pattern. */
export interface CustomRedaction {
  /** Regular expression source. */
  pattern: string
  /** Regular expression flags; `g` is always added. */
  flags?: string
  /** Replacement text. */
  replace: string
}

/** Configuration of the redaction rules. */
export interface Config {
  /** `metadata` replaces every body with {@link WITHHELD_BODY}; `content` keeps the body after redaction and truncation. */
  mode: RedactionMode
  /** Mask secret-reference assignments and well-known vendor key shapes. */
  secrets: boolean
  /** Mask email addresses, mainland China phone numbers, and national ID numbers. */
  pii: boolean
  /** Local locations replaced by `<workspace>` and `~`. */
  paths: RedactionPaths
  /** Caller patterns applied after the built-in groups. */
  custom: CustomRedaction[]
  /** Longest string kept in `content` mode, in UTF-16 code units, counted after redaction. */
  maxStringLength: number
}

export const Config: z<Config> = z.object({
  mode: z.union(['metadata', 'content'] as const).default('metadata'),
  secrets: z.boolean().default(true),
  pii: z.boolean().default(true),
  paths: z.object({
    home: z.string(),
    workspaceRoot: z.string(),
    username: z.string(),
  }).default({}),
  custom: z.array(z.object({
    pattern: z.string().required(),
    flags: z.string(),
    replace: z.string().required(),
  })).default([]),
  maxStringLength: z.number().step(1).min(16).default(4096),
})

/**
 * Cut a string to at most `max` code units without splitting a surrogate pair, and say how much was dropped.
 * @param text - redacted text.
 * @param max - length limit in UTF-16 code units.
 * @returns `text` unchanged when it fits, otherwise its prefix followed by a truncation marker.
 */
function bound(text: string, max: number): string {
  if (text.length <= max) return text
  const high = text.charCodeAt(max - 1)
  const cut = high >= 0xd800 && high <= 0xdbff ? max - 1 : max
  return `${text.slice(0, cut)}…[truncated ${String(text.length - cut)} chars]`
}

/**
 * Apply a string transform to every string value of a JSON-shaped value. Object keys are identifiers and stay.
 * @param value - JSON-shaped value; not mutated.
 * @param map - transform for one string value.
 * @returns a copy of `value`.
 */
function mapStrings(value: unknown, map: (text: string) => string): unknown {
  if (typeof value === 'string') return map(value)
  if (Array.isArray(value)) return value.map((item: unknown) => mapStrings(item, map))
  if (value !== null && typeof value === 'object') {
    const entries: Array<[string, unknown]> = Object.entries(value)
    return Object.fromEntries(entries.map(([key, item]) => [key, mapStrings(item, map)]))
  }
  return value
}

/**
 * Mount the redaction rules on the `session-telemetry/record` waterfall as the outermost listener, so it transforms
 * whatever the other listeners return regardless of plugin load order. A listener that is also `prepend` and loads
 * later sits outside it.
 * @param ctx - owning plugin Context.
 * @param config - mode, redaction groups, and limits.
 * @throws HarnessError `SESSION_TELEMETRY_REDACTION_INVALID_RULE` when a custom pattern is not a valid regular
 *   expression; the plugin does not load, so no record is exported unredacted.
 */
export function apply(ctx: Context, config: Config): void {
  const rules: RedactRules = { secrets: config.secrets, paths: config.paths, pii: config.pii, custom: config.custom }
  try {
    redactText('', rules)
  } catch (error) {
    throw new HarnessError('session telemetry redaction has an invalid custom pattern', 'SESSION_TELEMETRY_REDACTION_INVALID_RULE', { cause: error })
  }
  const clean = (text: string): string => redactText(text, rules).text
  ctx.on('session-telemetry/record', (_record, next): SessionTelemetryRecord => {
    const record = next()
    const attributes = Object.fromEntries(
      Object.entries(record.attributes).map(([key, value]) => [key, typeof value === 'string' ? clean(value) : value]),
    )
    const body = config.mode === 'metadata'
      ? WITHHELD_BODY
      : mapStrings(record.body, text => bound(clean(text), config.maxStringLength))
    return { ...record, attributes, body }
  }, { prepend: true })
}
