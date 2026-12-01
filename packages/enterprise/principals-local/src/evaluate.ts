/**
 * First-match rule evaluation over a compiled policy.
 * @module @deepseek-ai/dsh-principals-local/evaluate
 */

import { matchesAction, matchesTargetId, type Action, type Actor, type Target } from '@deepseek-ai/dsh-principals'
import type { CompiledPolicy, CompiledRule } from './policy.ts'

/** The rule that decided a request. */
export interface RuleHit {
  readonly rule: CompiledRule
  /** `<role>#<index>`, the rule's position in its role. */
  readonly name: string
}

/**
 * Find the first rule that covers a request: the actor's roles in listed order, then each role's rules in
 * listed order. A rule whose `expiresAt` has passed is skipped.
 * @param policy - compiled policy.
 * @param actor - the requesting user.
 * @param action - the requested action.
 * @param target - the requested target.
 * @param nowMs - current time in epoch milliseconds.
 * @returns the deciding rule, or `undefined` when no rule covers the request.
 */
export function firstMatch(policy: CompiledPolicy, actor: Actor, action: Action, target: Target, nowMs: number): RuleHit | undefined {
  for (const role of actor.roles) {
    const rules = policy.roles.get(role) as readonly CompiledRule[]
    for (const [index, rule] of rules.entries()) {
      if (rule.expiresMs !== undefined && nowMs >= rule.expiresMs) continue
      if (!rule.actions.some(pattern => matchesAction(pattern, action))) continue
      if (!rule.targets.some(candidate => candidate.kind === target.kind && matchesTargetId(candidate.id, target.id))) continue
      return { rule, name: `${role}#${String(index)}` }
    }
  }
  return undefined
}
