/**
 * Principals Service Definition (`ctx.principals`): who a user is in the organization and what
 * data-level decision applies to one action on one target. A Provider owns the policy; Consumers
 * ask `authorize()` and honor the returned row filter, field mask, limits, and expiry.
 * @module @deepseek-ai/dsh-principals
 */

import { Context, Service } from '@deepseek-ai/cordis'
import type { Principal } from '@deepseek-ai/dsh-typert-protocol'
import type { Action, Actor, Decision, ExpandedRowScope, OrgUnitId, RowScope, Target } from './types.ts'

export { OrgHierarchy } from './hierarchy.ts'
export type { OrgUnit } from './hierarchy.ts'
export { isAction, isTarget, isTargetKind, matchesAction, matchesTargetId } from './matching.ts'
export { userPrincipal } from './principal.ts'
export type { UserPrincipal } from './principal.ts'
export { MAX_TARGET_ID_LENGTH, TARGET_KINDS } from './types.ts'
export type * from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Organization hierarchy and data-level authorization decisions. */
    principals: Principals
  }
  interface Events {
    /**
     * One `authorize()` call was answered. Audit and observability listeners subscribe here; the decision is
     * already final.
     * @param principal - the caller the decision is about.
     * @param action - the requested action.
     * @param target - the requested target.
     * @param decision - the answer returned to the caller.
     * @mode emit
     */
    'principals/decision'(principal: Principal, action: Action, target: Target, decision: Decision): void
    /**
     * The policy behind the Provider changed. Consumers that cache decisions or derived access, such as the
     * Remote access snapshots, recompute.
     * @mode emit
     */
    'principals/changed'(): void
  }
}

/** Service Definition of the principals capability seam; Providers implement every member. */
export abstract class Principals extends Service {
  /** @param ctx - owning plugin Context. */
  constructor(ctx: Context) {
    super(ctx, 'principals')
  }

  /**
   * Resolve a Peer's principal to the user the policy knows.
   * @param principal - caller identity of a Peer.
   * @returns the actor, or `undefined` for a principal that is not a listed `user`.
   */
  abstract actorOf(principal: Principal): Actor | undefined

  /**
   * Decide one action on one target. Never throws for a well-formed request; an unknown principal and a
   * missing grant are deny decisions. Emits `principals/decision` before returning.
   * @param principal - caller identity of a Peer.
   * @param action - the requested action.
   * @param target - the requested target.
   * @returns the decision, with a fresh `decisionId`.
   */
  abstract authorize(principal: Principal, action: Action, target: Target): Decision

  /**
   * Resolve a row scope for one actor.
   * @param actor - the actor the scope applies to.
   * @param scope - the scope a decision carried.
   * @returns concrete users, units, or regions a Consumer can filter rows by.
   */
  abstract expandRowScope(actor: Actor, scope: RowScope): ExpandedRowScope

  /**
   * The unit and all its descendants.
   * @param unit - root of the subtree.
   * @returns the unit followed by its descendants; empty when the unit is not listed.
   */
  abstract subtreeOf(unit: OrgUnitId): readonly OrgUnitId[]
}

export default Principals
