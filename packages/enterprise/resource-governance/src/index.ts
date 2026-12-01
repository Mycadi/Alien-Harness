/**
 * Admission rules for customer-authored MCP servers and skill providers. The plugin mounts listeners on
 * `mcp-manager/admit` and `skills/admit`; with no allowlist entry, every stdio executable, HTTP host, and skill
 * provider is refused.
 * @module @deepseek-ai/dsh-resource-governance
 */

import type { Context, VolatileSnapshot } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { HarnessError } from '@deepseek-ai/dsh-error'
import type { McpManagedServerEntry } from '@deepseek-ai/dsh-mcp-manager'
import type { SkillCandidate } from '@deepseek-ai/dsh-skill'
import { checkMcpEntry, checkSkillProvider, executableBasename, isHostPattern, SHELL_EXECUTABLES } from './rules.ts'

export { RESERVED_ENV_NAMES, SHELL_EXECUTABLES } from './rules.ts'

export const name = 'resource-governance'

/** Rules for stdio MCP servers. */
export interface McpStdioRules {
  /** Exact `command` values a stdio server may use. A shell is refused at load. */
  allowedExecutables: string[]
}

/** Rules for streamable-http MCP servers. */
export interface McpHttpRules {
  /** Lowercase host names an HTTP server may connect to; `*.example.com` covers every subdomain but not `example.com`. */
  allowedHosts: string[]
}

/** Rules for MCP servers. */
export interface McpRules {
  /** Rules for servers started as child processes. */
  stdio: McpStdioRules
  /** Rules for servers reached over HTTP. */
  http: McpHttpRules
}

/** Rules for skills. */
export interface SkillRules {
  /** Names of the skill providers whose candidates enter the catalog. */
  allowedProviders: string[]
}

/** Configuration of the admission rules. */
export interface Config {
  /** MCP server rules. */
  mcp: McpRules
  /** Skill rules. */
  skills: SkillRules
}

export const Config: z<Config> = z.object({
  mcp: z.object({
    stdio: z.object({ allowedExecutables: z.array(String).default([]) }).default({}),
    http: z.object({ allowedHosts: z.array(String).default([]) }).default({}),
  }).default({}),
  skills: z.object({ allowedProviders: z.array(String).default([]) }).default({}),
})

/**
 * Refuse allowlists that could not be enforced as written.
 * @param config - the plugin configuration.
 * @throws HarnessError `RESOURCE_GOVERNANCE_INVALID_RULE` for a shell executable or a malformed host pattern.
 */
function validate(config: Config): void {
  for (const executable of config.mcp.stdio.allowedExecutables) {
    if (executable === '') throw new HarnessError('resource governance allows an empty executable', 'RESOURCE_GOVERNANCE_INVALID_RULE')
    if (SHELL_EXECUTABLES.includes(executableBasename(executable))) {
      throw new HarnessError(`resource governance allows the shell ${JSON.stringify(executable)}`, 'RESOURCE_GOVERNANCE_INVALID_RULE')
    }
  }
  for (const host of config.mcp.http.allowedHosts) {
    if (!isHostPattern(host)) {
      throw new HarnessError(`resource governance host pattern ${JSON.stringify(host)} is not a lowercase host name or *.suffix`, 'RESOURCE_GOVERNANCE_INVALID_RULE')
    }
  }
}

/**
 * Mount the admission listeners. Load the plugin before `dsh-mcp-manager`: the manager validates composition-time
 * entries when it loads, and a server it already started is not stopped by a listener that arrives later.
 * @param ctx - owning plugin Context.
 * @param config - allowlists.
 * @throws HarnessError `RESOURCE_GOVERNANCE_INVALID_RULE` when an allowlist could not be enforced as written; the
 *   plugin does not load.
 */
export function apply(ctx: Context, config: Config): void {
  validate(config)
  const allow = { executables: config.mcp.stdio.allowedExecutables, hosts: config.mcp.http.allowedHosts }
  ctx.on('mcp-manager/admit', (_name: string, entry: VolatileSnapshot<McpManagedServerEntry>) => checkMcpEntry(entry, allow))
  ctx.on('skills/admit', (provider: string, _candidate: SkillCandidate) => checkSkillProvider(provider, config.skills.allowedProviders))
}
