/**
 * Policy file schema and its compiled form.
 * @module @deepseek-ai/dsh-principals-local/policy
 */

import { brandString } from '@deepseek-ai/dsh-brand'
import { HarnessError } from '@deepseek-ai/dsh-error'
import {
  OrgHierarchy,
  TARGET_KINDS,
  isAction,
  type Actor,
  type DecisionEffect,
  type DecisionLimits,
  type FieldMask,
  type OrgUnitId,
  type PrincipalUserId,
  type RowScope,
  type TargetKind,
} from '@deepseek-ai/dsh-principals'
import { z } from 'zod'

const text = z.string().min(1).max(256)

const rowScopeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('all_org') }),
  z.strictObject({ kind: z.literal('self') }),
  z.strictObject({ kind: z.literal('own_dept') }),
  z.strictObject({ kind: z.literal('dept_subtree') }),
  z.strictObject({ kind: z.literal('named_regions'), regions: z.array(text).min(1) }),
])

const ruleSchema = z.strictObject({
  effect: z.enum(['allow', 'deny', 'require_approval']),
  actions: z.array(z.string().refine(action => action === '*' || isAction(action), 'an action or *')).min(1),
  targets: z.array(z.strictObject({ kind: z.enum(TARGET_KINDS), id: text })).min(1),
  rowFilter: rowScopeSchema.optional(),
  fieldMask: z.strictObject({ visible: z.array(text), masked: z.array(text) }).optional(),
  limits: z.strictObject({
    maxRows: z.number().int().positive().optional(),
    exportRequiresGrant: z.boolean().optional(),
  }).optional(),
  expiresAt: z.iso.datetime({ offset: true }).optional(),
  reason: z.string().min(1).max(128).optional(),
}).refine(
  rule => rule.effect === 'allow' || (rule.rowFilter === undefined && rule.fieldMask === undefined && rule.limits === undefined),
  'rowFilter, fieldMask, and limits apply to allow rules only',
)

const policySchema = z.strictObject({
  version: z.literal(1),
  orgUnits: z.array(z.strictObject({ id: text, parent: text.optional() })),
  users: z.array(z.strictObject({ id: text, orgUnit: text.optional(), roles: z.array(text) })),
  roles: z.array(z.strictObject({ name: text, rules: z.array(ruleSchema) })),
})

/** One rule after validation. */
export interface CompiledRule {
  readonly effect: DecisionEffect
  readonly actions: readonly string[]
  readonly targets: readonly { readonly kind: TargetKind; readonly id: string }[]
  readonly rowFilter?: RowScope
  readonly fieldMask?: FieldMask
  readonly limits?: DecisionLimits
  /** Epoch milliseconds from `expiresAt`. */
  readonly expiresMs?: number
  readonly expiresAt?: string
  readonly reason?: string
}

/** A validated policy ready for evaluation. */
export interface CompiledPolicy {
  readonly hierarchy: OrgHierarchy
  readonly users: ReadonlyMap<PrincipalUserId, Actor>
  readonly roles: ReadonlyMap<string, readonly CompiledRule[]>
}

function invalid(message: string, cause?: unknown): HarnessError {
  return new HarnessError(`principals policy is invalid: ${message}`, 'PRINCIPALS_POLICY_INVALID', cause === undefined ? undefined : { cause })
}

function compileRule(rule: z.infer<typeof ruleSchema>): CompiledRule {
  return {
    effect: rule.effect,
    actions: rule.actions,
    targets: rule.targets,
    ...rule.rowFilter === undefined ? {} : { rowFilter: rule.rowFilter },
    ...rule.fieldMask === undefined ? {} : { fieldMask: rule.fieldMask },
    // An absent optional key is absent at run time, so the parsed value already satisfies exactOptionalPropertyTypes.
    ...rule.limits === undefined ? {} : { limits: rule.limits as DecisionLimits },
    ...rule.expiresAt === undefined ? {} : { expiresAt: rule.expiresAt, expiresMs: Date.parse(rule.expiresAt) },
    ...rule.reason === undefined ? {} : { reason: rule.reason },
  }
}

/**
 * Validate a parsed policy document and compile it.
 * @param document - JSON value of the policy file.
 * @returns the compiled policy.
 * @throws HarnessError `PRINCIPALS_POLICY_INVALID` naming the first schema or reference problem: a duplicate
 *   user or role, a user naming an undefined role or unlisted org unit, or an org unit parent that is unlisted or cyclic.
 */
export function compilePolicy(document: unknown): CompiledPolicy {
  const parsed = policySchema.safeParse(document)
  if (!parsed.success) {
    const issue = parsed.error.issues[0] as z.core.$ZodIssue
    throw invalid(`${issue.path.join('.')}: ${issue.message}`, parsed.error)
  }
  const policy = parsed.data
  let hierarchy: OrgHierarchy
  try {
    hierarchy = new OrgHierarchy(policy.orgUnits.map(unit => ({
      id: brandString<OrgUnitId>(unit.id),
      ...unit.parent === undefined ? {} : { parent: brandString<OrgUnitId>(unit.parent) },
    })))
  } catch (error) {
    throw invalid((error as Error).message, error)
  }
  const roles = new Map<string, readonly CompiledRule[]>()
  for (const role of policy.roles) {
    if (roles.has(role.name)) throw invalid(`role ${JSON.stringify(role.name)} is defined twice`)
    roles.set(role.name, role.rules.map(compileRule))
  }
  const users = new Map<PrincipalUserId, Actor>()
  for (const user of policy.users) {
    const userId = brandString<PrincipalUserId>(user.id)
    if (users.has(userId)) throw invalid(`user ${JSON.stringify(user.id)} is listed twice`)
    for (const role of user.roles) {
      if (!roles.has(role)) throw invalid(`user ${JSON.stringify(user.id)} names undefined role ${JSON.stringify(role)}`)
    }
    const orgUnit = user.orgUnit === undefined ? undefined : brandString<OrgUnitId>(user.orgUnit)
    if (orgUnit !== undefined && !hierarchy.has(orgUnit)) {
      throw invalid(`user ${JSON.stringify(user.id)} names unlisted org unit ${JSON.stringify(user.orgUnit)}`)
    }
    users.set(userId, { userId, ...orgUnit === undefined ? {} : { orgUnit }, roles: user.roles })
  }
  return { hierarchy, users, roles }
}
