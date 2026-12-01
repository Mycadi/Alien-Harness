/**
 * Pure admission rules for customer-authored MCP server entries and skill candidates. Each rule returns a refusal
 * reason, or `undefined` when the resource is allowed.
 * @module @deepseek-ai/dsh-resource-governance/rules
 */

/** Environment variable names a stdio server may not set, because they redirect program loading or lookup. */
export const RESERVED_ENV_NAMES: readonly string[] = [
  'PATH',
  'HOME',
  'SHELL',
  'NODE_OPTIONS',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'DYLD_INSERT_LIBRARIES',
  'DYLD_LIBRARY_PATH',
]

/** Executable names that interpret a command line, compared by lowercase basename without a `.exe` suffix. */
export const SHELL_EXECUTABLES: readonly string[] = [
  'sh', 'bash', 'zsh', 'dash', 'ksh', 'csh', 'tcsh', 'fish', 'cmd', 'powershell', 'pwsh',
]

const HOST_PATTERN = /^(?:\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/

/** The slice of an MCP server entry the rules read. */
export interface McpEntryView {
  /** `stdio` starts a child process; `streamable-http` connects to `url`. */
  transport: 'stdio' | 'streamable-http'
  /** stdio: executable that starts the server. */
  command: string
  /** stdio: child environment; only the names are read. */
  env: Readonly<Record<string, string>>
  /** streamable-http: MCP endpoint URL. */
  url: string
}

/** Allowlists the MCP rules check an entry against. */
export interface McpAllowlists {
  /** Exact `command` values a stdio server may use. */
  executables: readonly string[]
  /** Host patterns an HTTP server may connect to: an exact host name or `*.suffix` for any subdomain. */
  hosts: readonly string[]
}

/**
 * Basename of an executable path in lowercase, without a trailing `.exe`, splitting on both path separators.
 * @param command - executable as written in an entry.
 * @returns the normalized basename.
 */
export function executableBasename(command: string): string {
  const base = command.slice(Math.max(command.lastIndexOf('/'), command.lastIndexOf('\\')) + 1).toLowerCase()
  return base.endsWith('.exe') ? base.slice(0, -4) : base
}

/**
 * Whether a string is a host pattern: a lowercase DNS name, optionally starting with `*.`.
 * @param pattern - candidate pattern.
 * @returns true for a well-formed pattern.
 */
export function isHostPattern(pattern: string): boolean {
  return HOST_PATTERN.test(pattern)
}

/**
 * Whether a host matches a pattern. An exact pattern matches only itself; `*.example.com` matches every
 * subdomain at any depth, and never `example.com` itself.
 * @param pattern - a pattern accepted by {@link isHostPattern}.
 * @param host - lowercase host name of the URL.
 * @returns true when the host is covered.
 */
export function hostMatches(pattern: string, host: string): boolean {
  return pattern.startsWith('*.') ? host.endsWith(pattern.slice(1)) : host === pattern
}

/**
 * Judge a stdio entry: its command must be allowlisted and its environment may not set reserved names.
 * @param entry - the entry.
 * @param executables - allowed `command` values.
 * @returns a refusal reason, or `undefined`.
 */
function checkStdio(entry: McpEntryView, executables: readonly string[]): string | undefined {
  if (!executables.includes(entry.command)) {
    return entry.command === ''
      ? 'a stdio server needs an allowlisted command'
      : `executable ${JSON.stringify(entry.command)} is not in the allowed executables`
  }
  const reserved = Object.keys(entry.env).filter(key => RESERVED_ENV_NAMES.includes(key.toUpperCase()))
  if (reserved.length > 0) return `environment ${reserved.map(key => JSON.stringify(key)).join(', ')} is reserved`
  return undefined
}

/**
 * Judge a streamable-http entry: the URL must parse, carry no credentials, use `https:` and name an allowlisted
 * host.
 * @param entry - the entry.
 * @param hosts - allowed host patterns.
 * @returns a refusal reason, or `undefined`.
 */
function checkHttp(entry: McpEntryView, hosts: readonly string[]): string | undefined {
  let url: URL
  try {
    url = new URL(entry.url)
  } catch {
    // The URL text is customer-authored, so a parse failure is a refusal rather than an error.
    return `url ${JSON.stringify(entry.url)} is not a valid URL`
  }
  if (url.protocol !== 'https:') return `url scheme ${JSON.stringify(url.protocol)} is not https:`
  if (url.username !== '' || url.password !== '') return 'url must not carry credentials; use ${credential:REF} headers'
  if (!hosts.some(pattern => hostMatches(pattern, url.hostname))) return `host ${JSON.stringify(url.hostname)} is not in the allowed hosts`
  return undefined
}

/**
 * Judge one MCP server entry against the allowlists. Everything unlisted is refused.
 * @param entry - the slice of the entry the rules read.
 * @param allow - executable and host allowlists.
 * @returns a refusal reason that names no environment value, or `undefined` when the entry is allowed.
 */
export function checkMcpEntry(entry: McpEntryView, allow: McpAllowlists): string | undefined {
  return entry.transport === 'stdio' ? checkStdio(entry, allow.executables) : checkHttp(entry, allow.hosts)
}

/**
 * Judge a skill provider against the allowlist.
 * @param provider - provider name.
 * @param allowed - allowed provider names.
 * @returns a refusal reason, or `undefined`.
 */
export function checkSkillProvider(provider: string, allowed: readonly string[]): string | undefined {
  return allowed.includes(provider) ? undefined : `skill provider ${JSON.stringify(provider)} is not in the allowed providers`
}
