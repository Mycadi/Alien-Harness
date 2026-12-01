/**
 * Comparison of in-tree baseline files with their copies at a protected Git base.
 *
 * A baseline that lives in the working tree can be raised in the same change that adds the code it excuses.
 * Comparing it with the protected base makes that growth visible. The CLI is `scripts/verify-baseline-ratchet.ts`.
 */

/** How a baseline file is compared with its protected copy. */
export type RatchetKind =
  /** Nested objects whose numeric leaves count recorded violations; the total must not grow. */
  | 'inventory'
  /** A flat object of numeric ceilings; no existing ceiling may rise. */
  | 'ceilings'

/** One baseline file and how to compare it. */
export interface RatchetTarget {
  path: string
  kind: RatchetKind
}

/** Baseline files compared by `verify-baseline-ratchet`. */
export const RATCHET_TARGETS: readonly RatchetTarget[] = [
  { path: 'scripts/empty-catch.baseline.json', kind: 'inventory' },
  { path: 'scripts/no-unknown-casts.baseline.json', kind: 'inventory' },
  { path: 'scripts/cordis-root.baseline.json', kind: 'inventory' },
  { path: 'scripts/css-selectors.baseline.json', kind: 'inventory' },
  { path: 'scripts/doc-budgets.manifest.json', kind: 'ceilings' },
]

/**
 * Sums every numeric leaf of a nested JSON object.
 * @param value - Parsed baseline.
 * @returns The sum of all numbers found.
 */
export function inventoryTotal(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value !== 'object' || value === null) return 0
  return Object.values(value).reduce<number>((total, child) => total + inventoryTotal(child), 0)
}

/**
 * Compares a baseline with its protected copy.
 * @param target - File path and comparison kind.
 * @param current - Parsed working-tree baseline.
 * @param base - Parsed baseline at the protected base.
 * @returns One message per growth; empty when the baseline did not grow.
 */
export function ratchetGrowth(target: RatchetTarget, current: unknown, base: unknown): string[] {
  if (target.kind === 'inventory') {
    const now = inventoryTotal(current)
    const before = inventoryTotal(base)
    return now > before ? [`${target.path}: recorded violations grew from ${String(before)} to ${String(now)}`] : []
  }
  const currentCeilings = current as Record<string, number>
  const baseCeilings = base as Record<string, number>
  return Object.entries(baseCeilings).flatMap(([key, before]) => {
    const now = currentCeilings[key]
    return now !== undefined && now > before ? [`${target.path}: ceiling for ${key} rose from ${String(before)} to ${String(now)}`] : []
  })
}
