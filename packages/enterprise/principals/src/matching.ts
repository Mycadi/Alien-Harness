/**
 * Pure matching of actions and target ids against rule patterns.
 * @module @deepseek-ai/dsh-principals/matching
 */

import { MAX_TARGET_ID_LENGTH, TARGET_KINDS, type Action, type Target, type TargetKind } from './types.ts'

const ACTION_PATTERN = /^(?:select|export|execute|discover|admin\.[a-z_]{1,32})$/u

/**
 * Whether `value` is an {@link Action}.
 * @param value - candidate text.
 * @returns true for `select`, `export`, `execute`, `discover`, and `admin.<name>` with `<name>` of 1 to 32 lowercase letters or
 *   underscores.
 */
export function isAction(value: string): value is Action {
  return ACTION_PATTERN.test(value)
}

/**
 * Whether `value` is a {@link TargetKind}.
 * @param value - candidate text.
 * @returns true when `value` is a member of `TARGET_KINDS`.
 */
export function isTargetKind(value: string): value is TargetKind {
  return (TARGET_KINDS as readonly string[]).includes(value)
}

/**
 * Whether `target` is a well-formed {@link Target}.
 * @param target - candidate target.
 * @returns true when the kind is known and the id is 1 to `MAX_TARGET_ID_LENGTH` code units.
 */
export function isTarget(target: { readonly kind: string; readonly id: string }): target is Target {
  return isTargetKind(target.kind) && target.id.length >= 1 && target.id.length <= MAX_TARGET_ID_LENGTH
}

/**
 * Whether a rule's action pattern covers `action`.
 * @param pattern - an {@link Action}, or `*` for every action.
 * @param action - the requested action.
 * @returns true on `*` or equality.
 */
export function matchesAction(pattern: string, action: Action): boolean {
  return pattern === '*' || pattern === action
}

/**
 * Whether a rule's id pattern covers `id`.
 * @param pattern - `*` for every id, `prefix*` for a prefix, otherwise an exact id.
 * @param id - the requested target id.
 * @returns true when the pattern covers the id.
 */
export function matchesTargetId(pattern: string, id: string): boolean {
  if (pattern === '*') return true
  if (pattern.endsWith('*')) return id.startsWith(pattern.slice(0, -1))
  return pattern === id
}
