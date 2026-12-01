import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import DeploymentPolicy, { covers, isGrant, MAX_GRANT_LENGTH, type Config } from '../src/index.ts'

const root = mkdtempSync(join(tmpdir(), 'dsh-deployment-policy-'))
afterAll(() => { rmSync(root, { recursive: true, force: true }) })

const deployDir = join(root, 'deploy')
const operatorDir = join(root, 'operator')
mkdirSync(deployDir)
mkdirSync(operatorDir)

const POLICY = {
  version: 1,
  sources: {
    'crm-sync': ['notes/read', 'notes/read', 'files/*'],
    'empty-source': [],
  },
}

let counter = 0
function writePolicy(document: unknown, dir = operatorDir): string {
  counter += 1
  const path = join(dir, `policy-${String(counter)}.json`)
  writeFileSync(path, typeof document === 'string' ? document : JSON.stringify(document))
  return path
}

function config(overrides: Partial<Config> = {}): Config {
  return { policyFile: writePolicy(POLICY), deploymentDir: deployDir, maxPolicyBytes: 1024 * 1024, maxPolicyDepth: 8, ...overrides }
}

const roots: Context[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose())) })

async function load(overrides: Partial<Config> = {}) {
  const ctx = new Context()
  roots.push(ctx)
  const settings = config(overrides)
  await ctx.plugin(DeploymentPolicy, settings)
  return { ctx, service: ctx.deploymentPolicy, settings }
}

function failure(overrides: Partial<Config>): HarnessError {
  try {
    new DeploymentPolicy(new Context(), config(overrides))
  } catch (error) {
    expect(error).toBeInstanceOf(HarnessError)
    return error as HarnessError
  }
  throw new Error('expected the policy to fail to load')
}

describe('grants', () => {
  it('accepts exact and prefix grants and rejects malformed text', () => {
    for (const grant of ['notes', 'notes/read', 'a.b_c-d/e/*', 'x']) expect(isGrant(grant), grant).toBe(true)
    for (const grant of ['', '/', 'notes/', '/notes', 'notes//read', 'notes/*/read', '*', 'a b', 'notes/re*', '.x', 'a/.b'])
      expect(isGrant(grant), grant).toBe(false)
    expect(isGrant('a'.repeat(MAX_GRANT_LENGTH))).toBe(true)
    expect(isGrant('a'.repeat(MAX_GRANT_LENGTH + 1))).toBe(false)
  })

  it('lets a prefix entry cover only what lies beneath it', () => {
    expect(covers('notes/read', 'notes/read')).toBe(true)
    expect(covers('notes/read', 'notes/write')).toBe(false)
    expect(covers('notes/read', 'notes/read/more')).toBe(false)
    expect(covers('notes/*', 'notes/read')).toBe(true)
    expect(covers('notes/*', 'notes/a/b')).toBe(true)
    expect(covers('notes/*', 'notes/a/*')).toBe(true)
    expect(covers('notes/*', 'notes/*')).toBe(true)
    expect(covers('notes/*', 'notes')).toBe(false)
    expect(covers('notes/*', 'notes-extra/read')).toBe(false)
    expect(covers('notes/a/*', 'notes/*')).toBe(false)
  })
})

describe('deployment-policy', () => {
  it('registers ctx.deploymentPolicy and answers from the ceiling', async () => {
    const { service } = await load()
    expect(service.ceilingFor('crm-sync')).toEqual(['notes/read', 'files/*'])
    expect(service.ceilingFor('empty-source')).toEqual([])
    expect(service.ceilingFor('never-mentioned')).toEqual([])
  })

  it('has operator-friendly defaults for the limits', () => {
    expect(DeploymentPolicy.Config({ policyFile: 'p', deploymentDir: 'd' } as Config)).toMatchObject({ maxPolicyBytes: 1024 * 1024, maxPolicyDepth: 8 })
  })

  it('splits requests into granted and refused without duplicates', async () => {
    const { service } = await load()
    expect(service.check('crm-sync', ['notes/read', 'notes/write', 'files/a/b', 'files/*', 'files', 'notes/read', 'notes/write', 'bad grant', '']))
      .toEqual({ granted: ['notes/read', 'files/a/b', 'files/*'], refused: ['notes/write', 'files', 'bad grant', ''] })
  })

  it('refuses every grant of a source the operator never mentioned or left empty', async () => {
    const { service } = await load()
    expect(service.check('never-mentioned', ['notes/read'])).toEqual({ granted: [], refused: ['notes/read'] })
    expect(service.check('empty-source', ['notes/read'])).toEqual({ granted: [], refused: ['notes/read'] })
    expect(service.check('crm-sync', [])).toEqual({ granted: [], refused: [] })
  })

  it('accepts a policy file next to, not inside, the deployment directory', async () => {
    const file = writePolicy(POLICY)
    const { service } = await load({ policyFile: join(deployDir, '..', 'operator', file.slice(operatorDir.length + 1)) })
    expect(service.ceilingFor('crm-sync')).toHaveLength(2)
  })
})

describe('self-authorization', () => {
  it('refuses a policy file inside the deployment directory', () => {
    const inside = writePolicy(POLICY, deployDir)
    expect(failure({ policyFile: inside }).code).toBe('DEPLOYMENT_POLICY_SELF_AUTHORIZATION')
  })

  it('refuses a policy file inside a subdirectory of the deployment directory', () => {
    const nested = join(deployDir, 'a', 'b')
    mkdirSync(nested, { recursive: true })
    expect(failure({ policyFile: writePolicy(POLICY, nested) }).code).toBe('DEPLOYMENT_POLICY_SELF_AUTHORIZATION')
  })

  it('refuses a path that reaches the deployment directory through ..', () => {
    const inside = writePolicy(POLICY, deployDir)
    const sneaky = join(operatorDir, '..', 'deploy', inside.slice(deployDir.length + 1))
    expect(failure({ policyFile: sneaky }).code).toBe('DEPLOYMENT_POLICY_SELF_AUTHORIZATION')
  })

  it('refuses the deployment directory itself as the policy file', () => {
    expect(failure({ policyFile: deployDir }).code).toBe('DEPLOYMENT_POLICY_SELF_AUTHORIZATION')
  })

  it('compares real paths, so a link into the deployment directory is refused', () => {
    const inside = writePolicy(POLICY, deployDir)
    const link = join(operatorDir, `link-${String(counter)}`)
    symlinkSync(deployDir, link, 'junction')
    expect(failure({ policyFile: join(link, inside.slice(deployDir.length + 1)) }).code).toBe('DEPLOYMENT_POLICY_SELF_AUTHORIZATION')
  })

  it('accepts a file whose link target is outside the deployment directory', async () => {
    const link = join(deployDir, `ops-link-${String(counter)}`)
    symlinkSync(operatorDir, link, 'junction')
    const file = writePolicy(POLICY)
    const { service } = await load({ policyFile: join(link, file.slice(operatorDir.length + 1)) })
    expect(service.ceilingFor('crm-sync')).toHaveLength(2)
  })
})

describe('loading', () => {
  it('reports a missing policy file or deployment directory as unreadable', () => {
    expect(failure({ policyFile: join(operatorDir, 'missing.json') }).code).toBe('DEPLOYMENT_POLICY_UNREADABLE')
    expect(failure({ deploymentDir: join(root, 'missing-dir') }).code).toBe('DEPLOYMENT_POLICY_UNREADABLE')
  })

  it('reports a policy path that is not a file as unreadable', () => {
    expect(failure({ policyFile: operatorDir }).code).toBe('DEPLOYMENT_POLICY_UNREADABLE')
  })

  it('rejects an oversized file, malformed JSON, and a too-deep document', () => {
    const oversized = failure({ policyFile: writePolicy(POLICY), maxPolicyBytes: 10 })
    expect(oversized).toMatchObject({ code: 'DEPLOYMENT_POLICY_INVALID' })
    expect(oversized.message).toContain('larger than 10 bytes')
    expect(failure({ policyFile: writePolicy('{') }).message).toContain('not JSON')
    expect(failure({ maxPolicyDepth: 1 }).code).toBe('DEPLOYMENT_POLICY_INVALID')
  })

  it('rejects documents that violate the schema', () => {
    const cases: unknown[] = [
      [],
      { version: 2, sources: {} },
      { version: 1 },
      { version: 1, sources: {}, extra: true },
      { version: 1, sources: { 'Bad_Id': [] } },
      { version: 1, sources: { ok: 'notes/read' } },
      { version: 1, sources: { ok: ['bad grant'] } },
      { version: 1, sources: { ok: ['*'] } },
      { version: 1, sources: { ok: Array.from({ length: 65 }, (_, i) => `g/${String(i)}`) } },
      { version: 1, sources: Object.fromEntries(Array.from({ length: 257 }, (_, i) => [`s${String(i)}`, []])) },
    ]
    for (const document of cases) {
      const error = failure({ policyFile: writePolicy(document), maxPolicyBytes: 1024 * 1024 })
      expect(error.code, JSON.stringify(document).slice(0, 60)).toBe('DEPLOYMENT_POLICY_INVALID')
    }
  })
})

describe('reload', () => {
  it('replaces the ceiling and announces the change', async () => {
    const { ctx, service, settings } = await load()
    const changed = vi.fn()
    ctx.on('deployment-policy/changed', changed)
    writeFileSync(settings.policyFile, JSON.stringify({ version: 1, sources: { 'crm-sync': ['notes/*'] } }))
    service.reload()
    expect(service.ceilingFor('crm-sync')).toEqual(['notes/*'])
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('empties the ceiling, announces it, and rethrows when the file no longer loads', async () => {
    const { ctx, service, settings } = await load()
    const changed = vi.fn()
    ctx.on('deployment-policy/changed', changed)
    writeFileSync(settings.policyFile, '{')
    expect(() => { service.reload() }).toThrow(expect.objectContaining({ code: 'DEPLOYMENT_POLICY_INVALID' }))
    expect(service.ceilingFor('crm-sync')).toEqual([])
    expect(service.check('crm-sync', ['notes/read'])).toEqual({ granted: [], refused: ['notes/read'] })
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('recovers when the file becomes valid again', async () => {
    const { service, settings } = await load()
    writeFileSync(settings.policyFile, '{')
    expect(() => { service.reload() }).toThrow()
    writeFileSync(settings.policyFile, JSON.stringify(POLICY))
    service.reload()
    expect(service.ceilingFor('crm-sync')).toEqual(['notes/read', 'files/*'])
  })
})
