/**
 * File-backed Provider of the `principals` seam. One JSON policy file names the organization units, users,
 * and roles with ordered rules; the first matching rule decides, and no match is a deny.
 * @module @deepseek-ai/dsh-principals-local
 */

import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { brandString } from '@deepseek-ai/dsh-brand'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { inspectJsonData } from '@deepseek-ai/dsh-json-boundary'
import Principals, {
  type Action,
  type Actor,
  type Decision,
  type DecisionId,
  type ExpandedRowScope,
  type OrgUnitId,
  type RowScope,
  type Target,
} from '@deepseek-ai/dsh-principals'
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import type { Principal } from '@deepseek-ai/dsh-typert-protocol'
import { firstMatch } from './evaluate.ts'
import { compilePolicy, type CompiledPolicy } from './policy.ts'

/** Configuration of the local principals Provider. */
export interface Config {
  /** Path of the JSON policy file; relative paths resolve against the process working directory. */
  policyFile: string
  /** Largest accepted policy file size in bytes. */
  maxPolicyBytes: number
  /** Deepest accepted JSON nesting of the policy file. */
  maxPolicyDepth: number
}

const DENY_REASON_NO_GRANT = 'no-grant'
const DENY_REASON_UNKNOWN_PRINCIPAL = 'unknown-principal'

function unreadable(path: string, error: unknown): HarnessError {
  return new HarnessError(`principals policy file ${JSON.stringify(path)} cannot be read`, 'PRINCIPALS_POLICY_UNREADABLE', { cause: error })
}

/**
 * Read, bound-check, parse, and compile one policy file.
 * @param config - file path and size limits.
 * @returns the compiled policy.
 * @throws HarnessError `PRINCIPALS_POLICY_UNREADABLE` when the file cannot be read, `PRINCIPALS_POLICY_INVALID`
 *   when it is oversized, not JSON, too deep, or violates the policy schema.
 */
function loadPolicy(config: Config): CompiledPolicy {
  const path = resolve(config.policyFile)
  let text: string
  try {
    if (statSync(path).size > config.maxPolicyBytes) {
      throw new HarnessError(`principals policy is invalid: file is larger than ${String(config.maxPolicyBytes)} bytes`, 'PRINCIPALS_POLICY_INVALID')
    }
    text = readFileSync(path, 'utf8')
  } catch (error) {
    if (error instanceof HarnessError) throw error
    throw unreadable(path, error)
  }
  let document: unknown
  try {
    document = JSON.parse(text)
  } catch (error) {
    throw new HarnessError('principals policy is invalid: not JSON', 'PRINCIPALS_POLICY_INVALID', { cause: error })
  }
  const inspection = inspectJsonData(document, { maxBytes: config.maxPolicyBytes, maxDepth: config.maxPolicyDepth })
  if (!inspection.ok) {
    throw new HarnessError(`principals policy is invalid: ${inspection.reason}`, 'PRINCIPALS_POLICY_INVALID')
  }
  return compilePolicy(inspection.value)
}

/** Principals Provider that decides from a JSON policy file. */
export class LocalPrincipals extends Principals {
  static Config: z<Config> = z.object({
    policyFile: z.string().required(),
    maxPolicyBytes: z.number().step(1).min(1).default(1024 * 1024),
    maxPolicyDepth: z.number().step(1).min(0).max(256).default(16),
  })

  private policy: CompiledPolicy

  /**
   * @param ctx - owning plugin Context.
   * @param config - policy file and size limits.
   * @throws HarnessError when the policy file is unreadable or invalid; the plugin does not load.
   */
  constructor(ctx: Context, private readonly config: Config) {
    super(ctx)
    this.policy = loadPolicy(config)
  }

  /**
   * Current time for rule expiry. Subclasses may override it for deterministic checks.
   * @returns epoch milliseconds.
   */
  protected now(): number {
    return Date.now()
  }

  /**
   * Re-read the policy file and replace the active policy, then emit `principals/changed`.
   * @throws HarnessError when the file is unreadable or invalid; the previous policy stays active.
   */
  reload(): void {
    this.policy = loadPolicy(this.config)
    this.ctx.emit('principals/changed')
  }

  actorOf(principal: Principal): Actor | undefined {
    if (principal.kind !== 'user') return undefined
    return this.policy.users.get(principal.id)
  }

  authorize(principal: Principal, action: Action, target: Target): Decision {
    const decisionId = brandString<DecisionId>(randomUUID())
    const actor = this.actorOf(principal)
    const decision = actor === undefined
      ? { decisionId, effect: 'deny', reason: DENY_REASON_UNKNOWN_PRINCIPAL } satisfies Decision
      : this.decide(decisionId, actor, action, target)
    this.ctx.emit('principals/decision', principal, action, target, decision)
    return decision
  }

  private decide(decisionId: DecisionId, actor: Actor, action: Action, target: Target): Decision {
    const hit = firstMatch(this.policy, actor, action, target, this.now())
    if (hit === undefined) return { decisionId, effect: 'deny', reason: DENY_REASON_NO_GRANT }
    const { rule } = hit
    return {
      decisionId,
      effect: rule.effect,
      ...rule.rowFilter === undefined ? {} : { rowFilter: rule.rowFilter },
      ...rule.fieldMask === undefined ? {} : { fieldMask: rule.fieldMask },
      ...rule.limits === undefined ? {} : { limits: rule.limits },
      reason: rule.reason ?? hit.name,
      ...rule.expiresAt === undefined ? {} : { expiresAt: rule.expiresAt },
    }
  }

  expandRowScope(actor: Actor, scope: RowScope): ExpandedRowScope {
    switch (scope.kind) {
      case 'all_org': return { kind: 'all' }
      case 'self': return { kind: 'self', userId: actor.userId }
      case 'named_regions': return { kind: 'regions', regions: scope.regions }
      case 'own_dept': return actor.orgUnit === undefined ? { kind: 'none' } : { kind: 'units', units: [actor.orgUnit] }
      case 'dept_subtree': return actor.orgUnit === undefined ? { kind: 'none' } : { kind: 'units', units: this.subtreeOf(actor.orgUnit) }
      /* v8 ignore next -- closed union: every RowScope kind is handled above. */
      default: return assertNever(scope, 'row scope')
    }
  }

  subtreeOf(unit: OrgUnitId): readonly OrgUnitId[] {
    return this.policy.hierarchy.subtreeOf(unit)
  }
}

export default LocalPrincipals
