/**
 * Durable Skill and MCP trust decisions per profile, with serial per-profile changes and atomic writes through
 * `dsh-storage-domain`. A library: it registers no plugin, service, or event; the host opens a store over its
 * `ctx.storageDomain`.
 * @module @deepseek-ai/dsh-governance-store
 */

export { GovernanceStoreError } from './error.ts'
export type { GovernanceStoreErrorCode } from './error.ts'
export { emptyGovernance, profileGovernanceSchema } from './schema.ts'
export type {
  DesiredState, McpDecision, ProfileGovernance, SkillDecision, SkillGovernance, TrustState,
} from './schema.ts'
export { governanceDomain, GovernanceStore } from './store.ts'
export type { GovernanceStoreOptions, ScanOutcome } from './store.ts'
export {
  effectiveSkillState, knownSkillIds, mcpDecisionAfterDefinition, mcpMayStart, skillDecisionsAfterScan,
} from './trust.ts'
export type {
  EffectiveSkillState, McpDefinitionChange, ScanDecisions, ScanInput, ScannedSkill,
} from './trust.ts'
