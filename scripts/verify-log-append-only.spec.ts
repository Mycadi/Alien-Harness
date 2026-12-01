/** The append-only Session log fence, on synthetic backend files and on the repository itself. */

import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkAppendOnly } from './verify-log-append-only.ts'

const SQL = 'packages/session/session-persistence-sqlite/resources/sql'
const JSONL = 'packages/session/session-persistence-jsonl/src'

const TRIGGERS = `
CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
CREATE TRIGGER events_no_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'events are append-only'); END;
`

function backend(extra: Record<string, string> = {}): Map<string, string> {
  return new Map<string, string>([
    [`${SQL}/schema/v2.sql`, '-- old\nCREATE TABLE events (x);'],
    [`${SQL}/schema/v3.sql`, TRIGGERS],
    [`${SQL}/store/insert-event.sql`, 'INSERT INTO events VALUES (?);'],
    [`${SQL}/cold/evict.sql`, 'UPDATE events SET codec = 254 WHERE segment_id = ?;'],
    [`${JSONL}/index.ts`, 'await truncate(path, offset)\n'],
    [`${JSONL}/format.ts`, '// A torn tail is truncate(path) work for index.ts.\n'],
    ...Object.entries(extra),
  ])
}

describe('append-only Session log fence', () => {
  it('accepts the expected backend shape', () => {
    expect(checkAppendOnly(backend())).toEqual([])
  })

  it('names each statement that rewrites events outside the tiering files', () => {
    const problems = checkAppendOnly(backend({
      [`${SQL}/store/a.sql`]: 'update events set time = 0;',
      [`${SQL}/store/b.sql`]: 'DELETE FROM events WHERE seq = 1;',
      [`${SQL}/cold/c.sql`]: 'INSERT OR REPLACE INTO events VALUES (1);',
      [`${SQL}/derived/d.sql`]: 'DROP TABLE IF EXISTS events;',
      [`${SQL}/store/e.sql`]: 'ALTER TABLE events ADD COLUMN y;',
    }))
    expect(problems).toHaveLength(5)
    expect(problems.join('\n')).toContain('store/a.sql: UPDATE events')
  })

  it('lets the tiering files update events but nothing else', () => {
    expect(checkAppendOnly(backend({ [`${SQL}/cold/restore.sql`]: 'UPDATE events SET data = ?;' }))).toEqual([])
    expect(checkAppendOnly(backend({ [`${SQL}/cold/evict.sql`]: 'DELETE FROM events;' }))).toHaveLength(1)
  })

  it('ignores SQL comments and past releases', () => {
    expect(checkAppendOnly(backend({
      [`${SQL}/store/note.sql`]: '-- never DELETE FROM events\nSELECT 1;',
      [`${SQL}/upgrade/1-to-2/drop.sql`]: 'DROP TABLE events;',
    }))).toEqual([])
  })

  it('requires both triggers in the newest schema', () => {
    const files = backend()
    files.set(`${SQL}/schema/v3.sql`, 'CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT 1; END;')
    expect(checkAppendOnly(files)).toEqual([`${SQL}/schema/v3.sql: missing trigger events_no_delete`])
    files.set(`${SQL}/schema/v10.sql`, '')
    expect(checkAppendOnly(files)).toHaveLength(2)
  })

  it('fails when no schema file is found', () => {
    const files = new Map([[`${SQL}/store/insert-event.sql`, 'SELECT 1;']])
    expect(checkAppendOnly(files)).toHaveLength(1)
  })

  it('confines file shrinking to the JSONL index', () => {
    const problems = checkAppendOnly(backend({ [`${JSONL}/storage.ts`]: 'await handle.truncate(0)\n', [`${JSONL}/other.ts`]: 'ftruncate(fd, 0)' }))
    expect(problems).toHaveLength(2)
    expect(problems[0]).toContain('storage.ts: shrinks a file')
  })

  it('holds for the repository backends', () => {
    const root = resolve(import.meta.dirname, '..')
    const output = execFileSync('node', ['--import', 'tsx/esm', 'scripts/verify-log-append-only.ts'], { cwd: root, encoding: 'utf8' })
    expect(output).toContain('keep events append-only')
  })
})
