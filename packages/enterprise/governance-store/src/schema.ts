/**
 * Durable record of one profile's governance decisions, and the schema that validates it when the domain opens.
 * @module @deepseek-ai/dsh-governance-store/schema
 */

import { z } from 'zod'

/** Resource ids start with a letter or digit, which keeps `__proto__` and similar names out of the stored maps. */
const RESOURCE_ID = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,255}$/

/** Profile names the store accepts; the first character is a lowercase letter. */
export const PROFILE_NAME = /^[a-z][a-z0-9._-]{0,127}$/

const resourceId = z.string().regex(RESOURCE_ID)

/**
 * Whether an id can key the stored maps.
 * @param id - Skill or MCP server id.
 * @returns true when the id matches the resource id pattern.
 */
export function isResourceId(id: string): boolean {
  return RESOURCE_ID.test(id)
}

/** An operator's verdict on a resource. `rejected` is an explicit refusal; `untrusted` is no verdict yet. */
export type TrustState = 'trusted' | 'untrusted' | 'rejected'

/** Whether a resource is meant to run. */
export type DesiredState = 'enabled' | 'disabled'

const trustState = z.enum(['trusted', 'untrusted', 'rejected'])
const desiredState = z.enum(['enabled', 'disabled'])

const skillDecision = z.object({
  revision: z.string().min(1),
  capabilityHash: z.string().min(1),
  state: trustState,
})

const mcpDecision = z.object({
  revision: z.string().min(1),
  trust: trustState,
  desired: desiredState,
})

/** A Skill decision, bound to the revision and capability hash the operator reviewed. */
export type SkillDecision = z.infer<typeof skillDecision>

/** An MCP server decision, bound to the definition revision the operator reviewed. */
export type McpDecision = z.infer<typeof mcpDecision>

/** Everything the store records about Skills of one profile. */
export interface SkillGovernance {
  /** Ids that stayed discovered after the latest scan. */
  readonly discovered: readonly string[]
  /** Ids an operator deleted; a removed id is never trusted on first sight again until it is cleared. */
  readonly removed: readonly string[]
  /** Trust decision per id. */
  readonly trust: Readonly<Record<string, SkillDecision>>
  /** Enable or disable decision per id. */
  readonly desired: Readonly<Record<string, DesiredState>>
}

/** Everything the store records about one profile. */
export interface ProfileGovernance {
  /** Skill decisions. */
  readonly skills: SkillGovernance
  /** MCP server decisions per server id. */
  readonly mcp: Readonly<Record<string, McpDecision>>
}

/** Validates one stored profile record. */
export const profileGovernanceSchema: z.ZodType<ProfileGovernance> = z.object({
  skills: z.object({
    discovered: z.array(resourceId),
    removed: z.array(resourceId),
    trust: z.record(resourceId, skillDecision),
    desired: z.record(resourceId, desiredState),
  }),
  mcp: z.record(resourceId, mcpDecision),
})

/**
 * A profile record with no decisions.
 * @returns a fresh empty record.
 */
export function emptyGovernance(): ProfileGovernance {
  return { skills: { discovered: [], removed: [], trust: {}, desired: {} }, mcp: {} }
}
