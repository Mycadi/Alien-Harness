/**
 * Workspace file memory: learned preferences kept in Markdown files under the
 * harness home, injected into the model context, and written by the agent
 * through an approval-gated tool.
 *
 * The default export is the {@link MemoryService} plugin. Mount it to provide
 * `ctx.memory`, contribute the index as pre-step context, and (unless `mode` is
 * `off`) register the `memory_write` tool.
 * @module @deepseek-ai/dsh-memory-file
 */

export * from './service.ts'
export { default } from './service.ts'
