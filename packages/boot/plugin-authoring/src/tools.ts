/**
 * Model-facing candidate authoring tools. These tools expose only staging
 * steps — create, write, test, and submit — so an agent can never approve or
 * reject its own candidate. Approval and rejection are service-only methods
 * invoked by a human through the UI or RPC.
 * @module @deepseek-ai/dsh-plugin-authoring/tools
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { defineTool, ToolContextUnavailableError, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from './index.ts'
import { CandidateId, type AuthoringCandidate, type AuthoringFile } from './types.ts'

/** Cordis plugin name used by Loader diagnostics. */
export const name = 'tool-plugin-authoring'

/** Capability services the model-facing consumer requires. */
export const inject = ['tools', 'pluginAuthoring']

/** Deployment-owned switch that registers the authoring tools. */
export interface Config {
  /** Whether to register the candidate authoring tools. Defaults to false. */
  enabled?: boolean
}

/** Schemastery config for Loader defaults and generated configuration docs. */
export const Config: z<Config> = z.object({
  enabled: z.boolean().default(false),
})

const FILE_ITEM = {
  type: 'object',
  additionalProperties: false,
  properties: {
    path: { type: 'string', required: true, description: 'Candidate-relative file path using forward slashes; absolute paths and ".." segments are rejected.' },
    content: { type: 'string', required: true, description: 'Complete UTF-8 file content.' },
  },
} as const

const FILES_PARAMETER = {
  type: 'array',
  required: true,
  items: FILE_ITEM,
  description: 'The candidate\'s complete file set. The write tool replaces the whole tree, and it must include package.json with a name.',
} as const

const TEXT_OUTPUT = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }],
}

/** The calling agent, which the authoring tools require for attribution. */
function requireAgent(exec: ToolRunContext): Agent {
  if (exec.agent === undefined) {
    throw new ToolContextUnavailableError('plugin authoring tools require a calling agent')
  }
  return exec.agent
}

/** Serialize one candidate for a tool result. */
function toJson(candidate: AuthoringCandidate): string {
  return JSON.stringify(candidate)
}

/**
 * Register the four staging tools when the plugin is enabled.
 * @param ctx - the context whose tools registry and authoring service are used.
 * @param config - the enable switch.
 */
export function apply(ctx: Context, config: Config): void {
  if (config.enabled !== true) return
  const service = ctx.pluginAuthoring

  ctx.tools.register(defineTool({
    name: 'plugin_authoring_create',
    description: 'Stage a new plugin-bundle candidate in draft. Provide its complete initial file set, including package.json with a name. Content is staged under the Harness home and is not installed. Report the returned candidateId and candidateHash; every later edit needs the hash you last observed. A human must review and approve before anything is published.',
    parameters: { files: FILES_PARAMETER },
    output: TEXT_OUTPUT,
    async execute(args, exec): Promise<string> {
      const files = args.files as readonly AuthoringFile[]
      return toJson(await service.create(requireAgent(exec), files, exec.callId))
    },
    presentCall: args => ({ card: 'generic', title: 'Stage plugin candidate', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'plugin_authoring_write',
    description: 'Replace a draft candidate\'s staged file set. Pass the candidateHash you last observed; a mismatch means the candidate changed and the write is refused. Any write clears the candidate\'s test and review evidence and returns it to draft. The package name in package.json cannot change.',
    parameters: {
      candidateId: { type: 'string', required: true, description: 'The candidate to edit, as returned by plugin_authoring_create.' },
      expectedHash: { type: 'string', required: true, description: 'The candidateHash you last observed for this candidate.' },
      files: FILES_PARAMETER,
    },
    output: TEXT_OUTPUT,
    async execute(args, exec): Promise<string> {
      const files = args.files as readonly AuthoringFile[]
      return toJson(await service.write(requireAgent(exec), CandidateId(args.candidateId), args.expectedHash, files))
    },
    presentCall: args => ({ card: 'generic', title: 'Edit plugin candidate', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'plugin_authoring_test',
    description: 'Run a draft candidate\'s own scripts.test in a private copy of its staged tree. A passing run moves the candidate to tested with evidence bound to its exact content hash; a failing run moves it to failed. The candidate must be in draft and the expectedHash must match.',
    parameters: {
      candidateId: { type: 'string', required: true, description: 'The candidate to test.' },
      expectedHash: { type: 'string', required: true, description: 'The candidateHash you last observed for this candidate.' },
    },
    output: TEXT_OUTPUT,
    async execute(args, exec): Promise<string> {
      return toJson(await service.test(requireAgent(exec), CandidateId(args.candidateId), args.expectedHash))
    },
    presentCall: args => ({ card: 'generic', title: 'Test plugin candidate', kind: 'other', rawInput: args }),
  }))

  ctx.tools.register(defineTool({
    name: 'plugin_authoring_submit',
    description: 'Submit a tested candidate for human review. The candidate must be in tested with passing evidence bound to its exact content hash. Submission binds a review digest; a human reviewer then approves or rejects after a human approval. This tool cannot approve or reject a candidate.',
    parameters: {
      candidateId: { type: 'string', required: true, description: 'The candidate to submit.' },
      expectedHash: { type: 'string', required: true, description: 'The candidateHash you last observed for this candidate.' },
    },
    output: TEXT_OUTPUT,
    async execute(args, exec): Promise<string> {
      return toJson(await service.submit(requireAgent(exec), CandidateId(args.candidateId), args.expectedHash))
    },
    presentCall: args => ({ card: 'generic', title: 'Submit plugin candidate for review', kind: 'other', rawInput: args }),
  }))
}
