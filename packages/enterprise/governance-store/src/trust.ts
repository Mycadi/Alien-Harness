/**
 * Pure trust rules for Skills and MCP servers. The store applies them inside one profile transaction; they read and
 * return plain data and never touch storage. Design credit: agnes-harness (Apache-2.0) `skillDecisionsAfterScan`.
 * @module @deepseek-ai/dsh-governance-store/trust
 */

import type { DesiredState, McpDecision, SkillDecision, SkillGovernance, TrustState } from './schema.ts'

/** One Skill as a scan reports it. */
export interface ScannedSkill {
  /** Id of the Skill. */
  readonly resourceId: string
  /** Revision of the Skill content the scan read. */
  readonly revision: string
  /** True for a Skill that needs a person's review before it runs, such as a complete import from outside. */
  readonly reviewRequired?: boolean
}

/** What one scan found. */
export interface ScanInput {
  /** Every Skill that stays discovered after this scan. */
  readonly current: readonly ScannedSkill[]
  /** The Skills this scan observed; a partial scan observes fewer Skills than are current. */
  readonly observed: readonly ScannedSkill[]
  /** Capability hash per Skill id: a digest of what the Skill is allowed to do. */
  readonly capability: Readonly<Record<string, string>>
}

/** The decisions a scan leaves behind. */
export interface ScanDecisions {
  /** Trust decisions after the scan. */
  readonly trust: Readonly<Record<string, SkillDecision>>
  /** Enable decisions after the scan. */
  readonly desired: Readonly<Record<string, DesiredState>>
  /** True when a decision was rebound to an edited revision or a first-sight decision was made. */
  readonly changed: boolean
}

/**
 * Own value of a record, or `undefined`; ids such as `constructor` never resolve to inherited members.
 * @param record - lookup table.
 * @param key - id to look up.
 * @returns the value stored under `key`.
 */
function ownValue<V>(record: Readonly<Record<string, V>>, key: string): V | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

/**
 * Every Skill id the governance record knows: discovered once, or given a trust or enable decision.
 * @param skills - the stored Skill record.
 * @returns the set of known ids.
 */
export function knownSkillIds(skills: SkillGovernance): ReadonlySet<string> {
  return new Set([...skills.discovered, ...Object.keys(skills.trust), ...Object.keys(skills.desired)])
}

/**
 * Apply one scan to the stored decisions.
 *
 * A recorded decision follows its Skill across edits: it is rebound to the scanned revision and capability hash
 * instead of being dropped, so an edited Skill keeps its trust or rejection. A Skill seen for the first time is trusted
 * and enabled; any record of it, or its removal, wins over that. A Skill that requires review is the exception: it
 * starts untrusted and disabled, and any edit to its revision or capability returns it to untrusted. Decisions of
 * Skills that are no longer current, or that have no capability hash, are dropped.
 * @param skills - the stored Skill record before the scan.
 * @param scan - what the scan found.
 * @returns the decisions after the scan.
 */
export function skillDecisionsAfterScan(skills: SkillGovernance, scan: ScanInput): ScanDecisions {
  let changed = false
  const known = knownSkillIds(skills)
  const currentById = new Map(scan.current.map(item => [item.resourceId, item]))
  const trust: Record<string, SkillDecision> = {}
  for (const [id, decision] of Object.entries(skills.trust)) {
    const descriptor = currentById.get(id)
    const capabilityHash = ownValue(scan.capability, id)
    if (descriptor === undefined || capabilityHash === undefined) continue
    const edited = decision.revision !== descriptor.revision || decision.capabilityHash !== capabilityHash
    changed ||= edited
    trust[id] = {
      ...decision,
      revision: descriptor.revision,
      capabilityHash,
      ...descriptor.reviewRequired === true && edited ? { state: 'untrusted' as const } : {},
    }
  }
  const desired: Record<string, DesiredState> = Object.fromEntries(
    Object.entries(skills.desired).filter(([id]) => currentById.has(id)),
  )
  for (const item of scan.observed) {
    const capabilityHash = ownValue(scan.capability, item.resourceId)
    if (known.has(item.resourceId) || skills.removed.includes(item.resourceId) || capabilityHash === undefined) continue
    const review = item.reviewRequired === true
    trust[item.resourceId] = { revision: item.revision, capabilityHash, state: review ? 'untrusted' : 'trusted' }
    desired[item.resourceId] = review ? 'disabled' : 'enabled'
    changed = true
  }
  return { trust, desired, changed }
}

/** What a Skill is allowed to do right now. */
export interface EffectiveSkillState {
  /** `trusted` only when the stored decision matches the Skill's current revision and capability hash. */
  readonly trust: TrustState
  /** The stored enable decision; a Skill with none is disabled. */
  readonly desired: DesiredState
}

/**
 * Judge one Skill against its stored decision. A decision made for another revision or capability hash does not apply.
 * @param skills - the stored Skill record.
 * @param resourceId - id of the Skill.
 * @param current - the Skill's current revision and capability hash.
 * @returns the effective trust and enable state.
 */
export function effectiveSkillState(
  skills: SkillGovernance,
  resourceId: string,
  current: { readonly revision: string; readonly capabilityHash: string },
): EffectiveSkillState {
  const decision = ownValue(skills.trust, resourceId)
  const matches = decision !== undefined
    && decision.revision === current.revision
    && decision.capabilityHash === current.capabilityHash
  return {
    trust: matches ? decision.state : 'untrusted',
    desired: ownValue(skills.desired, resourceId) ?? 'disabled',
  }
}

/** How an MCP definition changed. */
export interface McpDefinitionChange {
  /**
   * True when what runs and where it connects are unchanged, such as a preference about tool loading. Trust and the
   * enable decision then carry over to the new revision; any other edit needs review again.
   */
  readonly preservesBehavior?: boolean
}

/**
 * Decision for an MCP server definition that was created or edited. A definition at the revision already decided keeps
 * its decision. A new or changed definition starts untrusted and disabled, so an edit cannot run on the strength of an
 * earlier approval.
 * @param prior - the stored decision, when the server already exists.
 * @param revision - revision of the new definition.
 * @param change - how the definition changed.
 * @returns the decision to store.
 */
export function mcpDecisionAfterDefinition(
  prior: McpDecision | undefined,
  revision: string,
  change: McpDefinitionChange,
): McpDecision {
  if (prior?.revision === revision) return prior
  if (prior !== undefined && change.preservesBehavior === true) return { ...prior, revision }
  return { revision, trust: 'untrusted', desired: 'disabled' }
}

/**
 * Whether an MCP server may start: trusted, enabled, and decided for exactly this definition revision.
 * @param decision - the stored decision, when the server has one.
 * @param revision - revision of the definition about to start.
 * @returns true when the server may start.
 */
export function mcpMayStart(decision: McpDecision | undefined, revision: string): boolean {
  return decision !== undefined
    && decision.revision === revision
    && decision.trust === 'trusted'
    && decision.desired === 'enabled'
}
