/**
 * Schema version 3 to 4: adds the controlled whole-Session reclamation path —
 * the delete marker table and the two delete guards — without rewriting event,
 * Segment, or cold archive rows. @module
 */
import type { DatabaseSync } from 'node:sqlite'
import type { Migration } from './types.ts'

const V3_TABLES = ['events', 'segment_paths', 'segments', 'sessions', 'cold_segments']

/** Upgrades a version 3 database to version 4 in place. */
export const reclaim: Migration = {
  from: 3,
  to: 4,
  apply(db: DatabaseSync, { sql }): void {
    const present = new Set(db.prepare(sql.text('upgrade/3-to-4/table-names')).all().map(row => row.name))
    if (!V3_TABLES.every(name => present.has(name))) {
      throw new Error('schema version 3 is stored without the event-row and cold tables')
    }
    db.exec(sql.text('upgrade/3-to-4/replace-delete-guards'))
  },
}
