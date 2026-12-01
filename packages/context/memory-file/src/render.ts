/**
 * Model-context rendering of the workspace memory note.
 * @module @deepseek-ai/dsh-memory-file/render
 */

import type { ContextSnapshotSection } from '@deepseek-ai/dsh-llm'
import type { MemoryMode } from './config.ts'
import { fitIndex, memoryRevision, type MemoryFile } from './content.ts'
import { INDEX_FILE } from './paths.ts'

/** Stand-in shown while nothing is saved yet. */
const EMPTY_INDEX = '(No memory saved yet.)'

/** Short notice substituted when the truncated text cannot carry the full notice. */
const BRIEF_NOTICE = '[Memory truncated at the size limit.]'

/** The rendered model-facing note and the source sections that describe it. */
export interface MemoryNote {
  /** The complete note text. */
  readonly content: string
  /** Named contributions for a `snapshot`-form message source. */
  readonly sections: readonly ContextSnapshotSection[]
  /** Revision over every stored file. */
  readonly revision: string
  /** Whether the index text was truncated for the context budget. */
  readonly omitted: boolean
}

/**
 * Render the note injected for one workspace: a fixed header plus the index text
 * fitted to the context budget. Topic files are read through the ordinary tools,
 * so they are not included here.
 * @param input - the workspace directory, effective mode, stored files, and budget.
 * @returns the note text, source sections, revision, and truncation flag.
 */
export function renderMemoryNote(input: {
  directory: string
  mode: MemoryMode
  files: readonly MemoryFile[]
  tokenBudget: number
}): MemoryNote {
  const index = input.files.find(file => file.name === INDEX_FILE)
  const body = index?.content ?? ''
  const fitted = body.length === 0
    ? { content: EMPTY_INDEX, omitted: false }
    : fitIndex(
      body,
      input.tokenBudget,
      (omittedLines, firstOmittedLine, omittedBytes) =>
        `[Memory truncated at the size limit: ${String(omittedLines)} more `
        + `${omittedLines === 1 ? 'line' : 'lines'} (about ${(omittedBytes / 1024).toFixed(1)} KB) not shown, `
        + `from line ${String(firstOmittedLine)} of ${INDEX_FILE}. Read the file with the read tool when it may matter.]`,
      BRIEF_NOTICE,
    )
  const content = [
    'Agent memory (learned workspace preferences; AGENTS.md and project sources take precedence).',
    `Workspace memory directory: ${input.directory}.`,
    `Policy: ${input.mode}. Consolidate rather than append; never save secrets or one-off details.`,
    fitted.content,
  ].join('\n')
  return {
    content,
    sections: [{ name: 'memory', text: content }],
    revision: memoryRevision(input.files),
    omitted: fitted.omitted,
  }
}
