/**
 * Durable governance decisions per profile. Each profile is one record in a `dsh-storage-domain` domain, so every
 * change publishes as one atomic write, and a per-profile queue makes each change see the result of the previous one.
 * @module @deepseek-ai/dsh-governance-store/store
 */

import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import type { Domain, DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { GovernanceStoreError } from './error.ts'
import {
  emptyGovernance,
  isResourceId,
  PROFILE_NAME,
  profileGovernanceSchema,
  type DesiredState,
  type McpDecision,
  type ProfileGovernance,
  type SkillDecision,
  type SkillGovernance,
  type TrustState,
} from './schema.ts'
import {
  effectiveSkillState,
  mcpDecisionAfterDefinition,
  mcpMayStart,
  skillDecisionsAfterScan,
  type EffectiveSkillState,
  type McpDefinitionChange,
  type ScanInput,
} from './trust.ts'

/** The domain the store keeps its records in: one record per profile, keyed by profile name. */
export const governanceDomain = defineDomain({
  name: 'governance',
  version: 1,
  tables: { profiles: domainTable<string, ProfileGovernance>(profileGovernanceSchema) },
})

/** Which profiles a store serves. */
export interface GovernanceStoreOptions {
  /** Profiles the store may read and write; every other profile name is refused. */
  readonly profiles: readonly string[]
}

/** The result of applying one scan. */
export interface ScanOutcome {
  /** True when the scan changed a stored decision or the discovered set, and so was written. */
  readonly changed: boolean
  /** Skill decisions after the scan. */
  readonly skills: SkillGovernance
}

interface Change<T> {
  /** The record to write; absent when the call changes nothing. */
  readonly next?: ProfileGovernance
  readonly result: T
}

/**
 * Whether two sorted id lists are the same.
 * @param left - first list.
 * @param right - second list.
 * @returns true when both hold the same ids in the same order.
 */
function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

/**
 * Own value of a record, or `undefined`.
 * @param record - lookup table.
 * @param key - id to look up.
 * @returns the value stored under `key`.
 */
function ownValue<V>(record: Readonly<Record<string, V>>, key: string): V | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

/**
 * Copy of a record without one key.
 * @param record - source record.
 * @param key - key to leave out.
 * @returns the remaining entries.
 */
function without<V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key))
}

/**
 * Refuse an id the stored maps cannot key.
 * @param id - Skill or MCP server id.
 * @throws GovernanceStoreError `GOVERNANCE_INVALID_VALUE` when the id does not match the resource id pattern.
 */
function requireId(id: string): void {
  if (!isResourceId(id)) {
    throw new GovernanceStoreError(`id ${JSON.stringify(id)} is not a valid resource id`, 'GOVERNANCE_INVALID_VALUE')
  }
}

/** Governance decisions for the profiles of one deployment. Open it with {@link GovernanceStore.open}. */
export class GovernanceStore {
  private readonly tails = new Map<string, Promise<void>>()

  private constructor(
    private readonly domain: Domain<typeof governanceDomain>,
    private readonly profiles: ReadonlySet<string>,
  ) {}

  /**
   * Open the governance domain and give each served profile a record.
   * @param domains - the `ctx.storageDomain` facility; a domain opens once per process, so a second store over the
   *   same facility fails with `already-open`.
   * @param options - the profiles to serve.
   * @returns the open store; the caller owns it and releases it with {@link GovernanceStore.close}.
   * @throws GovernanceStoreError `GOVERNANCE_INVALID_SCOPE` when no profile is named or a name is malformed.
   * @throws DomainError `invalid-record` when a stored record fails its schema.
   */
  static async open(domains: Pick<DomainFacility, 'open'>, options: GovernanceStoreOptions): Promise<GovernanceStore> {
    if (options.profiles.length === 0) {
      throw new GovernanceStoreError('a governance store needs at least one profile', 'GOVERNANCE_INVALID_SCOPE')
    }
    for (const profile of options.profiles) {
      if (!PROFILE_NAME.test(profile)) {
        throw new GovernanceStoreError(
          `profile ${JSON.stringify(profile)} is not a lowercase profile name`,
          'GOVERNANCE_INVALID_SCOPE',
        )
      }
    }
    const domain = await domains.open(governanceDomain)
    const table = domain.table('profiles')
    for (const profile of options.profiles) {
      if (table.get(profile) === undefined) await table.put(profile, emptyGovernance())
    }
    return new GovernanceStore(domain, new Set(options.profiles))
  }

  /**
   * Stop accepting changes, finish the queued ones, and release the domain.
   * @returns resolution once the domain has closed.
   */
  async close(): Promise<void> {
    await Promise.all(this.tails.values())
    await this.domain.close()
  }

  /**
   * Current record of a profile, read from memory.
   * @param profile - served profile.
   * @returns the record; it is shared state and must not be mutated.
   * @throws GovernanceStoreError `GOVERNANCE_PROFILE_SCOPE` for a profile the store does not serve.
   */
  snapshot(profile: string): ProfileGovernance {
    this.assertProfile(profile)
    // `open` wrote a record for every served profile and nothing deletes one.
    return this.domain.table('profiles').get(profile) as ProfileGovernance
  }

  /**
   * Apply a Skill scan to the stored decisions, as one atomic change.
   * @param profile - served profile.
   * @param scan - what the scan found.
   * @returns whether anything was written, and the Skill decisions after the scan.
   * @throws GovernanceStoreError `GOVERNANCE_INVALID_VALUE` when the scan carries an id or hash the record cannot hold.
   */
  applyScan(profile: string, scan: ScanInput): Promise<ScanOutcome> {
    return this.transact<ScanOutcome>(profile, (current) => {
      for (const item of [...scan.current, ...scan.observed]) requireId(item.resourceId)
      const decisions = skillDecisionsAfterScan(current.skills, scan)
      const discovered = [...new Set(scan.current.map(item => item.resourceId))]
        .filter(id => !current.skills.removed.includes(id))
        .sort()
      if (!decisions.changed && sameIds(current.skills.discovered, discovered)) {
        return { result: { changed: false, skills: current.skills } }
      }
      const skills: SkillGovernance = { ...current.skills, discovered, trust: decisions.trust, desired: decisions.desired }
      return { next: { ...current, skills }, result: { changed: true, skills } }
    })
  }

  /**
   * Record an operator's verdict on a discovered Skill.
   * @param profile - served profile.
   * @param resourceId - id of the Skill.
   * @param decision - the verdict, with the revision and capability hash the operator reviewed.
   * @returns resolution once the verdict is durable.
   * @throws GovernanceStoreError `GOVERNANCE_NOT_FOUND` when the Skill is not discovered or was removed.
   */
  setSkillTrust(profile: string, resourceId: string, decision: SkillDecision): Promise<void> {
    return this.transact(profile, (current) => {
      this.requireLiveSkill(current, resourceId)
      const trust = { ...current.skills.trust, [resourceId]: decision }
      return { next: { ...current, skills: { ...current.skills, trust } }, result: undefined }
    })
  }

  /**
   * Enable or disable a discovered Skill.
   * @param profile - served profile.
   * @param resourceId - id of the Skill.
   * @param desired - the enable decision.
   * @returns resolution once the decision is durable.
   * @throws GovernanceStoreError `GOVERNANCE_NOT_FOUND` when the Skill is not discovered or was removed.
   */
  setSkillDesired(profile: string, resourceId: string, desired: DesiredState): Promise<void> {
    return this.transact(profile, (current) => {
      this.requireLiveSkill(current, resourceId)
      const next = { ...current.skills.desired, [resourceId]: desired }
      return { next: { ...current, skills: { ...current.skills, desired: next } }, result: undefined }
    })
  }

  /**
   * Record that an operator deleted a Skill. Its decisions are dropped and later scans do not trust it on first sight.
   * @param profile - served profile.
   * @param resourceId - id of the Skill.
   * @returns resolution once the removal is durable; removing a removed Skill writes nothing.
   */
  markSkillRemoved(profile: string, resourceId: string): Promise<void> {
    return this.transact(profile, (current) => {
      const { skills } = current
      if (skills.removed.includes(resourceId)) return { result: undefined }
      const next: SkillGovernance = {
        ...skills,
        removed: [...skills.removed, resourceId],
        discovered: skills.discovered.filter(id => id !== resourceId),
        trust: without(skills.trust, resourceId),
        desired: without(skills.desired, resourceId),
      }
      return { next: { ...current, skills: next }, result: undefined }
    })
  }

  /**
   * Allow a removed Skill to be discovered and decided on again.
   * @param profile - served profile.
   * @param resourceId - id of the Skill.
   * @returns resolution once the change is durable; clearing a Skill that is not removed writes nothing.
   */
  clearSkillRemoved(profile: string, resourceId: string): Promise<void> {
    return this.transact(profile, (current) => {
      const { skills } = current
      if (!skills.removed.includes(resourceId)) return { result: undefined }
      const next: SkillGovernance = { ...skills, removed: skills.removed.filter(id => id !== resourceId) }
      return { next: { ...current, skills: next }, result: undefined }
    })
  }

  /**
   * What a Skill may do now: a verdict made for another revision or capability hash does not apply.
   * @param profile - served profile.
   * @param resourceId - id of the Skill.
   * @param current - the Skill's current revision and capability hash.
   * @returns the effective trust and enable state.
   */
  skillState(
    profile: string,
    resourceId: string,
    current: { readonly revision: string; readonly capabilityHash: string },
  ): EffectiveSkillState {
    return effectiveSkillState(this.snapshot(profile).skills, resourceId, current)
  }

  /**
   * Record a created or edited MCP server definition. A new or changed definition starts untrusted and disabled.
   * @param profile - served profile.
   * @param serverId - id of the server.
   * @param revision - revision of the definition.
   * @param change - set `preservesBehavior` for an edit that changes neither what runs nor where it connects.
   * @returns the stored decision.
   */
  defineMcp(profile: string, serverId: string, revision: string, change: McpDefinitionChange = {}): Promise<McpDecision> {
    return this.transact(profile, (current) => {
      requireId(serverId)
      const prior = ownValue(current.mcp, serverId)
      const decision = mcpDecisionAfterDefinition(prior, revision, change)
      if (prior !== undefined && prior.revision === decision.revision && prior.trust === decision.trust
        && prior.desired === decision.desired) {
        return { result: prior }
      }
      return { next: { ...current, mcp: { ...current.mcp, [serverId]: decision } }, result: decision }
    })
  }

  /**
   * Record an operator's verdict on an MCP server definition.
   * @param profile - served profile.
   * @param serverId - id of the server.
   * @param expectedRevision - the revision the operator reviewed.
   * @param trust - the verdict.
   * @returns resolution once the verdict is durable.
   * @throws GovernanceStoreError `GOVERNANCE_NOT_FOUND` for an unknown server, `GOVERNANCE_STALE_REVISION` when the
   *   definition changed after the operator reviewed it.
   */
  setMcpTrust(profile: string, serverId: string, expectedRevision: string, trust: TrustState): Promise<void> {
    return this.transact(profile, (current) => {
      const prior = this.requireMcp(current, serverId, expectedRevision)
      return { next: { ...current, mcp: { ...current.mcp, [serverId]: { ...prior, trust } } }, result: undefined }
    })
  }

  /**
   * Enable or disable an MCP server definition. Enabling does not trust it: a server starts only when trusted.
   * @param profile - served profile.
   * @param serverId - id of the server.
   * @param expectedRevision - the revision the operator reviewed.
   * @param desired - the enable decision.
   * @returns resolution once the decision is durable.
   * @throws GovernanceStoreError `GOVERNANCE_NOT_FOUND` for an unknown server, `GOVERNANCE_STALE_REVISION` when the
   *   definition changed after the operator reviewed it.
   */
  setMcpDesired(profile: string, serverId: string, expectedRevision: string, desired: DesiredState): Promise<void> {
    return this.transact(profile, (current) => {
      const prior = this.requireMcp(current, serverId, expectedRevision)
      return { next: { ...current, mcp: { ...current.mcp, [serverId]: { ...prior, desired } } }, result: undefined }
    })
  }

  /**
   * Forget an MCP server.
   * @param profile - served profile.
   * @param serverId - id of the server.
   * @returns resolution once the removal is durable; removing an unknown server writes nothing.
   */
  removeMcp(profile: string, serverId: string): Promise<void> {
    return this.transact(profile, (current) => {
      if (ownValue(current.mcp, serverId) === undefined) return { result: undefined }
      return { next: { ...current, mcp: without(current.mcp, serverId) }, result: undefined }
    })
  }

  /**
   * Whether an MCP server may start: trusted, enabled, and decided for exactly this definition revision.
   * @param profile - served profile.
   * @param serverId - id of the server.
   * @param revision - revision of the definition about to start.
   * @returns true when the server may start.
   */
  mcpMayStart(profile: string, serverId: string, revision: string): boolean {
    return mcpMayStart(ownValue(this.snapshot(profile).mcp, serverId), revision)
  }

  private assertProfile(profile: string): void {
    if (!this.profiles.has(profile)) {
      throw new GovernanceStoreError(`profile ${JSON.stringify(profile)} is not served by this store`, 'GOVERNANCE_PROFILE_SCOPE')
    }
  }

  private requireLiveSkill(current: ProfileGovernance, resourceId: string): void {
    const { discovered, removed } = current.skills
    if (!discovered.includes(resourceId) || removed.includes(resourceId)) {
      throw new GovernanceStoreError(`skill ${JSON.stringify(resourceId)} is not a discovered skill`, 'GOVERNANCE_NOT_FOUND')
    }
  }

  private requireMcp(current: ProfileGovernance, serverId: string, expectedRevision: string): McpDecision {
    const prior = ownValue(current.mcp, serverId)
    if (prior === undefined) {
      throw new GovernanceStoreError(`mcp server ${JSON.stringify(serverId)} has no definition`, 'GOVERNANCE_NOT_FOUND')
    }
    if (prior.revision !== expectedRevision) {
      throw new GovernanceStoreError(
        `mcp server ${JSON.stringify(serverId)} changed after it was reviewed`,
        'GOVERNANCE_STALE_REVISION',
      )
    }
    return prior
  }

  /**
   * Run one change after every earlier change of the same profile has finished.
   * @param profile - served profile.
   * @param change - synchronous change over the current record.
   * @returns the change's result, after its record is durable.
   */
  private async transact<T>(profile: string, change: (current: ProfileGovernance) => Change<T>): Promise<T> {
    this.assertProfile(profile)
    const run = (this.tails.get(profile) ?? Promise.resolve()).then(async () => {
      const outcome = change(this.snapshot(profile))
      if (outcome.next !== undefined) {
        const checked = profileGovernanceSchema.safeParse(outcome.next)
        if (!checked.success) {
          throw new GovernanceStoreError(`governance record refused: ${checked.error.message}`, 'GOVERNANCE_INVALID_VALUE')
        }
        await this.domain.table('profiles').put(profile, outcome.next)
      }
      return outcome.result
    })
    // The queue only orders changes; the caller sees this change's own failure through `run`.
    this.tails.set(profile, run.then(() => undefined, () => undefined))
    return await run
  }
}
