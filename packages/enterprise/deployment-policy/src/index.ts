/**
 * Operator-owned grant ceiling. A deployment directory is written by the customer and requests grants for its
 * sources; the ceiling comes from a policy file the operator controls and decides how much of each request is
 * honored. The policy file must live outside the deployment directory, otherwise the deployment could raise its
 * own ceiling.
 * @module @deepseek-ai/dsh-deployment-policy
 */

import { readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { inspectJsonData } from '@deepseek-ai/dsh-json-boundary'
import { z as zod } from 'zod'
import { covers, isGrant, MAX_GRANT_LENGTH } from './grants.ts'

export { covers, isGrant, MAX_GRANT_LENGTH } from './grants.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Operator-owned grant ceiling per deployment source. */
    deploymentPolicy: DeploymentPolicy
  }
  interface Events {
    /**
     * The ceiling was reloaded from the policy file, or emptied because the reload failed. Consumers that cache
     * granted capabilities recompute.
     * @mode emit
     */
    'deployment-policy/changed'(): void
  }
}

/** Result of checking one source's requested grants against its ceiling. */
export interface GrantCheck {
  /** Requested grants covered by the ceiling, in request order and without duplicates. */
  granted: string[]
  /** Requested grants the ceiling does not cover, including malformed ones, in request order and without duplicates. */
  refused: string[]
}

/** Configuration of the deployment policy. */
export interface Config {
  /** Path of the operator-owned JSON policy file; relative paths resolve against the process working directory. */
  policyFile: string
  /** Customer-authored deployment directory. The policy file must not resolve to a path inside it. */
  deploymentDir: string
  /** Largest accepted policy file size in bytes. */
  maxPolicyBytes: number
  /** Deepest accepted JSON nesting of the policy file. */
  maxPolicyDepth: number
}

const MAX_SOURCES = 256
const MAX_GRANTS_PER_SOURCE = 64

const grantText = zod.string().refine(isGrant, `a grant of at most ${String(MAX_GRANT_LENGTH)} characters such as notes/read or notes/*`)

const policySchema = zod.strictObject({
  version: zod.literal(1),
  sources: zod.record(zod.string().regex(/^[a-z][a-z0-9-]{0,63}$/), zod.array(grantText).max(MAX_GRANTS_PER_SOURCE))
    .refine(sources => Object.keys(sources).length <= MAX_SOURCES, `at most ${String(MAX_SOURCES)} sources`),
})

function invalid(reason: string, cause?: unknown): HarnessError {
  return new HarnessError(`deployment policy is invalid: ${reason}`, 'DEPLOYMENT_POLICY_INVALID', cause === undefined ? {} : { cause })
}

function unreadable(path: string, error: unknown): HarnessError {
  return new HarnessError(`deployment policy path ${JSON.stringify(path)} cannot be read`, 'DEPLOYMENT_POLICY_UNREADABLE', { cause: error })
}

/**
 * Resolve the policy file and refuse one inside the deployment directory, comparing real paths so a symlink or a
 * `..` segment cannot smuggle the file in.
 * @param config - policy file and deployment directory.
 * @returns the real path of the policy file.
 * @throws HarnessError `DEPLOYMENT_POLICY_UNREADABLE` when either path cannot be resolved,
 *   `DEPLOYMENT_POLICY_SELF_AUTHORIZATION` when the file is inside the deployment directory.
 */
function locatePolicy(config: Config): string {
  let file: string
  let directory: string
  try {
    file = realpathSync.native(resolve(config.policyFile))
    directory = realpathSync.native(resolve(config.deploymentDir))
  } catch (error) {
    throw unreadable(`${config.policyFile} / ${config.deploymentDir}`, error)
  }
  const rel = relative(directory, file)
  if (rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))) {
    throw new HarnessError(
      `deployment policy file ${JSON.stringify(file)} is inside the deployment directory ${JSON.stringify(directory)}; the ceiling must be operator-owned`,
      'DEPLOYMENT_POLICY_SELF_AUTHORIZATION',
    )
  }
  return file
}

/**
 * Read, bound-check, parse, and validate the policy file.
 * @param config - paths and limits.
 * @returns the ceiling per source id.
 * @throws HarnessError `DEPLOYMENT_POLICY_UNREADABLE`, `DEPLOYMENT_POLICY_SELF_AUTHORIZATION`, or
 *   `DEPLOYMENT_POLICY_INVALID` when the file is oversized, not JSON, too deep, or violates the schema.
 */
function loadCeiling(config: Config): ReadonlyMap<string, readonly string[]> {
  const file = locatePolicy(config)
  let text: string
  try {
    if (statSync(file).size > config.maxPolicyBytes) throw invalid(`file is larger than ${String(config.maxPolicyBytes)} bytes`)
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error instanceof HarnessError) throw error
    throw unreadable(file, error)
  }
  let document: unknown
  try {
    document = JSON.parse(text)
  } catch (error) {
    throw invalid('not JSON', error)
  }
  const inspection = inspectJsonData(document, { maxBytes: config.maxPolicyBytes, maxDepth: config.maxPolicyDepth })
  if (!inspection.ok) throw invalid(inspection.reason)
  const parsed = policySchema.safeParse(inspection.value)
  if (!parsed.success) throw invalid(parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; '))
  return new Map(Object.entries(parsed.data.sources).map(([source, grants]) => [source, Object.freeze([...new Set(grants)])]))
}

/**
 * Operator-owned grant ceiling (`ctx.deploymentPolicy`). A source the operator never mentioned has an empty ceiling,
 * so every grant it requests is refused.
 */
export class DeploymentPolicy extends Service {
  static Config: z<Config> = z.object({
    policyFile: z.string().required(),
    deploymentDir: z.string().required(),
    maxPolicyBytes: z.number().step(1).min(1).default(1024 * 1024),
    maxPolicyDepth: z.number().step(1).min(0).max(256).default(8),
  })

  private ceiling: ReadonlyMap<string, readonly string[]>

  /**
   * @param ctx - owning plugin Context.
   * @param config - policy file, deployment directory, and limits.
   * @throws HarnessError when the policy file is unreadable, invalid, or inside the deployment directory; the
   *   plugin does not load.
   */
  constructor(ctx: Context, private readonly config: Config) {
    super(ctx, 'deploymentPolicy')
    this.ceiling = loadCeiling(config)
  }

  /**
   * The grants the operator allows one source.
   * @param sourceId - deployment source id.
   * @returns the ceiling entries; empty for a source the policy does not list.
   */
  ceilingFor(sourceId: string): readonly string[] {
    return this.ceiling.get(sourceId) ?? []
  }

  /**
   * Split a source's requested grants into those the ceiling covers and those it does not. The request comes from
   * a customer-authored descriptor, so a malformed entry is refused instead of throwing.
   * @param sourceId - deployment source id.
   * @param requested - grants the source asks for.
   * @returns granted and refused grants.
   */
  check(sourceId: string, requested: readonly string[]): GrantCheck {
    const ceiling = this.ceilingFor(sourceId)
    const granted = new Set<string>()
    const refused = new Set<string>()
    for (const grant of requested) {
      if (isGrant(grant) && ceiling.some(entry => covers(entry, grant))) granted.add(grant)
      else refused.add(grant)
    }
    return { granted: [...granted], refused: [...refused] }
  }

  /**
   * Re-read the policy file and replace the ceiling, then emit `deployment-policy/changed`. When the file can no
   * longer be loaded, the ceiling becomes empty so every grant is refused, `deployment-policy/changed` is emitted,
   * and the failure is rethrown.
   * @throws HarnessError when the file is unreadable, invalid, or inside the deployment directory.
   */
  reload(): void {
    try {
      this.ceiling = loadCeiling(this.config)
    } catch (error) {
      this.ceiling = new Map()
      this.ctx.emit('deployment-policy/changed')
      throw error
    }
    this.ctx.emit('deployment-policy/changed')
  }
}

export default DeploymentPolicy
