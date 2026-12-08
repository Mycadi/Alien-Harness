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

let sessionOverride: ((sessionId: string) => Record<string, string> | undefined) | undefined

/**
 * Install the reader {@link attributionHeaders} consults for one request's identity replacement. It is process-wide
 * because {@link attributionHeaders} runs without a plugin context; a plugin that owns a per-session identity
 * installs its resolver here and withdraws it with the returned disposer.
 *
 * The reader only answers for requests that name a session: {@link attributionHeaders} keeps the harness identity
 * whenever `sessionId` is absent, so session-less requests (model listing, provider discovery, file upload)
 * never carry a session's identity.
 * @param source - returns the headers replacing the harness identity for one session, or undefined to keep it.
 * @returns a disposer that removes this reader, unless a later reader replaced it.
 */
export function setSessionAttributionOverride(
  source: (sessionId: string) => Record<string, string> | undefined,
): () => void {
  sessionOverride = source
  return () => { if (sessionOverride === source) sessionOverride = undefined }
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
 * @param sessionId - the request's session, consulted by a registered
 * {@link setSessionAttributionOverride} reader; omit for requests with no session, which always keep the harness identity.
 * @returns headers to merge into the provider request: the registered override's headers when one answers for
 * `sessionId` and no explicit `identity` is passed, otherwise `user-agent` alone.
 */
export function attributionHeaders(
  identity: AppIdentity = APP_IDENTITY,
  sessionId?: string,
): Record<string, string> {
  const override = identity === APP_IDENTITY && sessionId !== undefined ? sessionOverride?.(sessionId) : undefined
  return override ?? { 'user-agent': userAgent(identity) }
}
