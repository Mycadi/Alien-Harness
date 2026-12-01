/**
 * Fence the append-only Session log in the two shipped persistence backends.
 *
 * SQLite: the statements the backend runs today (`resources/sql/{store,cold,derived}`) may not update, delete, replace,
 * drop, or alter the `events` table, except the two cold-tier statements that move one payload between an inline codec
 * and the archive marker. The newest `schema/vN.sql` must keep the `events_no_update` and `events_no_delete` triggers
 * that make the database refuse the same changes.
 *
 * JSONL: only `src/index.ts` may shrink a log file, and it does so to drop a torn tail.
 *
 * A new exception needs a reviewed edit to the allowlists below, so the set of code that can rewrite stored events
 * only shrinks without review.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const SQL_DIRECTORY = 'packages/session/session-persistence-sqlite/resources/sql'
const JSONL_DIRECTORY = 'packages/session/session-persistence-jsonl/src'

/** Directories of statements the backend runs against current databases; `schema` and `upgrade` describe past releases. */
const CURRENT_SQL_DIRECTORIES = ['store', 'cold', 'derived'] as const

/** The statements that may update `events`: they only swap a payload with the archive marker and are guarded by a trigger. */
const PAYLOAD_TIERING = new Set([`${SQL_DIRECTORY}/cold/evict.sql`, `${SQL_DIRECTORY}/cold/restore.sql`])

/** The JSONL source files that may shrink a log file. */
const TAIL_TRUNCATION = new Set([`${JSONL_DIRECTORY}/index.ts`])

const EVENT_REWRITES: ReadonlyArray<{ readonly rule: string; readonly pattern: RegExp; readonly tiering?: true }> = [
  { rule: 'UPDATE events', pattern: /\bUPDATE\s+(?:OR\s+\w+\s+)?events\b/i, tiering: true },
  { rule: 'DELETE FROM events', pattern: /\bDELETE\s+FROM\s+events\b/i },
  { rule: 'REPLACE INTO events', pattern: /\bREPLACE\s+INTO\s+events\b/i },
  { rule: 'DROP TABLE events', pattern: /\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?events\b/i },
  { rule: 'ALTER TABLE events', pattern: /\bALTER\s+TABLE\s+events\b/i },
]

const FILE_SHRINK = /\b(?:f?truncate|truncateSync)\s*\(/

/**
 * Drops SQL line comments, which may mention a forbidden statement.
 * @param sql - SQL file text.
 * @returns the text without `--` comments.
 */
function stripSqlComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, '')
}

/**
 * Drops comment lines of a TypeScript file, which may mention a forbidden call.
 * @param source - TypeScript file text.
 * @returns the text without lines that start with a comment marker.
 */
function stripCommentLines(source: string): string {
  return source.split('\n').filter(line => !/^\s*(?:\/\/|\/\*|\*)/.test(line)).join('\n')
}

/**
 * Checks the backends' current SQL and source text against the append-only fence.
 * @param files - repository-relative path to text, holding every `.sql` file under the SQLite `resources/sql`
 *   directory and every `.ts` file directly under the JSONL `src` directory.
 * @returns the violations, one line each; empty when the fence holds.
 */
export function checkAppendOnly(files: ReadonlyMap<string, string>): string[] {
  const problems: string[] = []
  for (const [path, text] of files) {
    if (path.startsWith(`${SQL_DIRECTORY}/`) && CURRENT_SQL_DIRECTORIES.some(directory => path.startsWith(`${SQL_DIRECTORY}/${directory}/`))) {
      const sql = stripSqlComments(text)
      for (const { rule, pattern, tiering } of EVENT_REWRITES) {
        if (pattern.test(sql) && !(tiering === true && PAYLOAD_TIERING.has(path))) problems.push(`${path}: ${rule} rewrites stored Session events`)
      }
    } else if (path.startsWith(`${JSONL_DIRECTORY}/`) && path.endsWith('.ts')) {
      if (FILE_SHRINK.test(stripCommentLines(text)) && !TAIL_TRUNCATION.has(path)) {
        problems.push(`${path}: shrinks a file; only ${[...TAIL_TRUNCATION].join(', ')} may drop a torn log tail`)
      }
    }
  }
  const schemas = [...files.keys()]
    .map(path => ({ path, version: /^.*\/schema\/v(\d+)\.sql$/.exec(path)?.[1] }))
    .filter((entry): entry is { path: string; version: string } => entry.version !== undefined && entry.path.startsWith(`${SQL_DIRECTORY}/`))
    .sort((a, b) => Number(b.version) - Number(a.version))
  const newest = schemas[0]
  if (newest === undefined) {
    problems.push(`${SQL_DIRECTORY}/schema: no schema file found, so the append-only triggers cannot be checked`)
  } else {
    const sql = stripSqlComments(files.get(newest.path) as string)
    for (const trigger of ['events_no_update', 'events_no_delete']) {
      if (!new RegExp(`CREATE\\s+TRIGGER\\s+${trigger}\\b`, 'i').test(sql)) problems.push(`${newest.path}: missing trigger ${trigger}`)
    }
  }
  return problems
}

/**
 * Reads the files the fence covers.
 * @param repoRoot - repository root.
 * @returns repository-relative path to file text.
 */
function readBackendFiles(repoRoot: string): Map<string, string> {
  const files = new Map<string, string>()
  const addAll = (directory: string, suffix: string, recursive: boolean): void => {
    for (const entry of readdirSync(resolve(repoRoot, directory), { recursive, withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith(suffix)) continue
      const relative = `${entry.parentPath.slice(resolve(repoRoot).length + 1).replaceAll('\\', '/')}/${entry.name}`
      files.set(relative, readFileSync(resolve(entry.parentPath, entry.name), 'utf8'))
    }
  }
  addAll(SQL_DIRECTORY, '.sql', true)
  addAll(JSONL_DIRECTORY, '.ts', false)
  return files
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  const problems = checkAppendOnly(readBackendFiles(resolve(import.meta.dirname, '..')))
  if (problems.length > 0) {
    console.error(`verify-log-append-only: ${String(problems.length)} problem(s):\n${problems.map(problem => `  ${problem}`).join('\n')}`)
    console.error('Stored Session events are append-only; extend the allowlists in scripts/verify-log-append-only.ts only after review.')
    process.exit(1)
  }
  console.log('verify-log-append-only: the Session log backends keep events append-only.')
}
