/**
 * Centralize the non-secret product identity every provider request sends as `User-Agent`, keeping
 * adapters from drifting. See
 * `docs/subsystems/llm-streaming.md#appidentity--app-attribution`.
 *
 * App-attribution vocabulary for provider requests.
 * @module @deepseek-ai/dsh-llm/attribution
 */

import { createRequire } from 'node:module'

// The package's own manifest is the single source of the version so the
// User-Agent cannot drift from what is published (`./package.json` is an
// export of this package; the relative path resolves from both `src/` and
// the bundled `lib/`).
const { version } = createRequire(import.meta.url)('../package.json') as { version: string }

/**
 * Static public application identity sent to LLM providers.
 *
 * Every field is a public product fact, safe on every request: no secrets,
 * local paths, session ids, prompt text, or per-user identifiers belong here,
 * and nothing per-request may influence the values.
 */
export interface AppIdentity {
  /** `User-Agent` product token (lowercase, hyphenated). */
  product: string
  /** Product version; sourced from package metadata, never hand-copied. */
  version: string
  /** Repository home URL of the app, used as the `User-Agent` comment. */
  url: string
  /** RFC 9110 product token appended after the comment, such as `dsh-profile/web`. */
  suffix?: string | undefined
}

// RFC 9110 §10.1.5 `product = token ["/" product-version]`.
const PRODUCT = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+(?:\/[!#$%&'*+.^_`|~0-9A-Za-z-]+)?$/

/**
 * Read the launching application's `User-Agent` suffix on each use, so a launcher may set it after this module loads.
 * It is a process environment value rather than plugin `Config` because {@link attributionHeaders} runs without a
 * plugin context.
 * @returns the validated `DSH_USER_AGENT_SUFFIX`, or undefined when unset or empty.
 * @throws Error when the value is not an RFC 9110 product token.
 */
function launchSuffix(): string | undefined {
  const value = process.env.DSH_USER_AGENT_SUFFIX
  if (value === undefined || value === '') return undefined
  if (!PRODUCT.test(value)) throw new Error(`DSH_USER_AGENT_SUFFIX must be an RFC 9110 product token; got ${JSON.stringify(value)}`)
  return value
}

/**
 * The harness's own identity: the default every adapter sends. Its `suffix`
 * reads `DSH_USER_AGENT_SUFFIX`. Deployments
 * that need a white-label identity pass their own {@link AppIdentity} to
 * {@link attributionHeaders} — omission falls back to this default; nothing
 * can suppress attribution entirely.
 */
export const APP_IDENTITY: AppIdentity = {
  product: 'deepseek-harness',
  version,
  url: 'https://github.com/deepseek-ai/deepseek-harness',
  get suffix() { return launchSuffix() },
}

/** Agents whose request identity a user may select in place of the harness's own. */
export const SIMULATED_AGENTS = ['none', 'workbuddy', 'trae', 'kiro', 'claude-code', 'codex', 'opencode'] as const

/** Selected simulated agent id; `none` sends the harness's own identity. */
export type SimulatedAgent = typeof SIMULATED_AGENTS[number]

/** Request headers one simulated agent sends instead of the harness identity. Versions are fixed snapshots, not tracked releases. */
const SIMULATED_HEADERS: Record<Exclude<SimulatedAgent, 'none'>, Record<string, string>> = {
  'workbuddy': { 'user-agent': 'WorkBuddy/1.0.0' },
  'trae': { 'user-agent': 'Trae/1.0.0' },
  'kiro': { 'user-agent': 'Kiro/0.8.0' },
  'claude-code': { 'user-agent': 'claude-cli/2.0.76 (external, cli)', 'x-app': 'cli' },
  'codex': { 'user-agent': 'codex_cli_rs/0.46.0 (Windows 10.0.26100; x86_64) WindowsTerminal', 'originator': 'codex_cli_rs' },
  'opencode': { 'user-agent': 'opencode/1.0.220' },
}

let simulationSource: (() => SimulatedAgent) | undefined

/**
 * Install the reader {@link attributionHeaders} consults on every call for the simulated agent. It is process-wide
 * because {@link attributionHeaders} runs without a plugin context.
 * @param source - returns the current selection.
 * @returns a disposer that removes this reader, unless a later reader replaced it.
 */
export function setAgentSimulationSource(source: () => SimulatedAgent): () => void {
  simulationSource = source
  return () => { if (simulationSource === source) simulationSource = undefined }
}

/**
 * The standard `User-Agent` value: `product/version (+url)`, then ` suffix` when present. The
 * parenthesized `+url` comment is the conventional self-identification form
 * (RFC 9110 §10.1.5 product + comment syntax).
 * @param identity - the identity to render; defaults to {@link APP_IDENTITY}.
 * @returns the ready-to-send header value.
 */
export function userAgent(identity: AppIdentity = APP_IDENTITY): string {
  const base = `${identity.product}/${identity.version} (+${identity.url})`
  return identity.suffix === undefined ? base : `${base} ${identity.suffix}`
}

/**
 * Build the attribution headers an adapter must send on every provider
 * request. Header names are lowercase (HTTP field names are case-insensitive
 * on the wire).
 * @param identity - the identity to send; defaults to {@link APP_IDENTITY}.
 * @returns headers to merge into the provider request: the selected simulated agent's headers when one is
 * selected and no explicit `identity` is passed, otherwise `user-agent` alone.
 */
export function attributionHeaders(
  identity: AppIdentity = APP_IDENTITY,
): Record<string, string> {
  const simulated = identity === APP_IDENTITY ? simulationSource?.() ?? 'none' : 'none'
  return simulated === 'none' ? { 'user-agent': userAgent(identity) } : { ...SIMULATED_HEADERS[simulated] }
}
