/**
 * Organization hierarchy: a forest of units with parent links.
 * @module @deepseek-ai/dsh-principals/hierarchy
 */

import type { OrgUnitId } from './types.ts'

/** One unit and its optional parent. */
export interface OrgUnit {
  readonly id: OrgUnitId
  readonly parent?: OrgUnitId
}

/** Immutable organization forest with subtree queries. */
export class OrgHierarchy {
  private readonly children = new Map<OrgUnitId, OrgUnitId[]>()
  private readonly units = new Set<OrgUnitId>()

  /**
   * @param units - every unit; parents may be listed after their children.
   * @throws Error naming the offending unit when an id repeats, a parent is not listed, or the parents form a cycle.
   */
  constructor(units: readonly OrgUnit[]) {
    for (const unit of units) {
      if (this.units.has(unit.id)) throw new Error(`org unit ${JSON.stringify(unit.id)} is listed twice`)
      this.units.add(unit.id)
      this.children.set(unit.id, [])
    }
    for (const unit of units) {
      if (unit.parent === undefined) continue
      const siblings = this.children.get(unit.parent)
      if (siblings === undefined) throw new Error(`org unit ${JSON.stringify(unit.id)} names unknown parent ${JSON.stringify(unit.parent)}`)
      siblings.push(unit.id)
    }
    const roots = units.filter(unit => unit.parent === undefined)
    const reached = new Set<OrgUnitId>()
    for (const root of roots) for (const id of this.subtreeOf(root.id)) reached.add(id)
    const cyclic = units.find(unit => !reached.has(unit.id))
    if (cyclic !== undefined) throw new Error(`org unit ${JSON.stringify(cyclic.id)} is part of a parent cycle`)
  }

  /**
   * Whether `id` is a listed unit.
   * @param id - unit id.
   * @returns true when the hierarchy lists the unit.
   */
  has(id: OrgUnitId): boolean {
    return this.units.has(id)
  }

  /**
   * The unit and all its descendants, breadth first.
   * @param id - root of the subtree.
   * @returns the unit followed by its descendants; empty when the unit is not listed.
   */
  subtreeOf(id: OrgUnitId): OrgUnitId[] {
    if (!this.units.has(id)) return []
    const result: OrgUnitId[] = [id]
    for (const current of result) result.push(...(this.children.get(current) as OrgUnitId[]))
    return result
  }
}
