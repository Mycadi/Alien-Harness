/**
 * The `memory_write` model-facing tool over {@link MemoryService}.
 * @module @deepseek-ai/dsh-memory-file/tool
 */

import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { MemoryError } from './error.ts'
import type { MemoryService, MemoryWriteResult } from './service.ts'

/** Model-facing tool name. */
export const MEMORY_WRITE_TOOL = 'memory_write'

const PARAMETERS = {
  path: {
    type: 'string',
    required: true,
    description: 'MEMORY.md for the index, or a bare topic name such as conventions.md; an absolute path inside the memory directory is also accepted.',
  },
  content: {
    type: 'string',
    required: true,
    description: 'The complete new file text; existing content is replaced, not appended.',
  },
  base_hash: {
    type: 'string',
    description: 'The current file hash returned by an earlier write; omit for a new file. A mismatch fails and reports the stored file changed.',
  },
} as const

/**
 * Build the `memory_write` tool bound to one service.
 * @param service - the memory service the tool writes through.
 * @returns a registry-ready tool definition.
 */
export function createMemoryWriteTool(service: MemoryService): ToolDefinition {
  return defineTool({
    name: MEMORY_WRITE_TOOL,
    description: 'Create or replace one workspace memory Markdown file (MEMORY.md or a topic file). Memory holds durable learned preferences; consolidate rather than append, and never store secrets, one-off details, or transcripts.',
    parameters: PARAMETERS,
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          path: { type: 'string', required: true, description: 'Bare name of the written memory file.' },
          hash: { type: 'string', required: true, description: 'Hash of the committed content.' },
          bytes: { type: 'integer', required: true, description: 'UTF-8 byte length of the committed content.' },
          approval: { type: 'string', enum: ['auto', 'approved'], required: true, description: 'How the write was authorized.' },
        },
      },
      render: (_args, value) =>
        [{ type: 'text', text: `Wrote ${value.path} (${String(value.bytes)} bytes, ${value.approval} approval).` }],
    },
    async execute(args, exec): Promise<MemoryWriteResult> {
      const { agent, signal } = exec
      if (agent === undefined) {
        throw new MemoryError('memory_write needs an agent to attribute the write to', 'MEMORY_NO_AGENT')
      }
      return service.write(
        agent,
        { path: args.path, content: args.content, ...args.base_hash === undefined ? {} : { baseHash: args.base_hash } },
        exec.rootCallId,
        signal,
      )
    },
  })
}
