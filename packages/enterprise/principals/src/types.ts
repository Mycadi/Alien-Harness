/**
 * Authorization vocabulary: targets, actions, row scopes, and decisions.
 * @module @deepseek-ai/dsh-principals/types
 */

import type { Branded } from '@deepseek-ai/dsh-brand'

/** Opaque identity of one enterprise user as the policy names it. */
export type PrincipalUserId = Branded<'PrincipalUserId'>

/** Opaque identity of one organization unit, such as a department. */
export type OrgUnitId = Branded<'OrgUnitId'>

/** Opaque identity of one authorization decision; unique per `authorize()` call. */
export type DecisionId = Branded<'DecisionId'>

/** Kinds of resource a decision can be about. `endpoint` names one Remote endpoint or forwarded event. */
export const TARGET_KINDS = [
  'datasource', 'db', 'table', 'field', 'model', 'skill', 'mcp', 'kb', 'menu', 'button', 'endpoint',
] as const

/** One member of {@link TARGET_KINDS}. */
export type TargetKind = typeof TARGET_KINDS[number]

/** Longest accepted target id, in UTF-16 code units. */
export const MAX_TARGET_ID_LENGTH = 256

/** One resource a decision is about. */
export interface Target {
  readonly kind: TargetKind
  /** 1 to {@link MAX_TARGET_ID_LENGTH} code units. */
  readonly id: string
}

/** An operation on a target: a data verb or an `admin.<name>` operation. */
export type Action = 'select' | 'export' | 'execute' | 'discover' | `admin.${string}`

/** Which rows of a target the actor may see. */
export type RowScope =
  | { readonly kind: 'all_org' }
  | { readonly kind: 'self' }
  | { readonly kind: 'own_dept' }
  | { readonly kind: 'dept_subtree' }
  | { readonly kind: 'named_regions'; readonly regions: readonly string[] }

/** Which fields of a target the actor sees in the clear and which are masked. */
export interface FieldMask {
  readonly visible: readonly string[]
  readonly masked: readonly string[]
}

/** Result-size limits attached to an allow decision. */
export interface DecisionLimits {
  /** Largest row count one call may return. */
  readonly maxRows?: number
  /** Whether an `export` needs its own grant on top of `select`. */
  readonly exportRequiresGrant?: boolean
}

/** What the decision orders the caller to do. */
export type DecisionEffect = 'allow' | 'deny' | 'require_approval'

/** The answer to one `authorize()` call. */
export interface Decision {
  readonly decisionId: DecisionId
  readonly effect: DecisionEffect
  /** Present on allow decisions whose rule narrows rows. */
  readonly rowFilter?: RowScope
  /** Present on allow decisions whose rule masks fields. */
  readonly fieldMask?: FieldMask
  /** Present on allow decisions whose rule limits results. */
  readonly limits?: DecisionLimits
  /** Rule name or default-deny code; never user data. */
  readonly reason: string
  /** ISO instant after which the grant behind an allow no longer holds; callers must not cache past it. */
  readonly expiresAt?: string
}

/** A user as the policy knows them. */
export interface Actor {
  readonly userId: PrincipalUserId
  /** The unit the user belongs to, when the policy assigns one. */
  readonly orgUnit?: OrgUnitId
  /** Role names in the order rules are evaluated. */
  readonly roles: readonly string[]
}

/** A {@link RowScope} resolved against one actor and the hierarchy. */
export type ExpandedRowScope =
  | { readonly kind: 'all' }
  | { readonly kind: 'self'; readonly userId: PrincipalUserId }
  | { readonly kind: 'units'; readonly units: readonly OrgUnitId[] }
  | { readonly kind: 'regions'; readonly regions: readonly string[] }
  /** The actor has no org unit, so a unit-based scope matches nothing. */
  | { readonly kind: 'none' }
