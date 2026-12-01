import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import SessionStore from '@deepseek-ai/dsh-session'
import { onTestFinished, describe, expect, it } from 'vitest'
import { PluginAuthoringService, type PluginAuthoringCandidateEvent } from '../src/index.ts'
import { CandidateId, type AuthoringCandidate } from '../src/types.ts'
import { candidateFiles, fixture, type Fixture, type FixtureOptions } from './harness.ts'

interface Mounted extends Fixture {
  events: PluginAuthoringCandidateEvent[]
}

async function make(options: FixtureOptions = {}): Promise<Mounted> {
  const fx = await fixture(options)
  onTestFinished(() => fx.dispose())
  const events: PluginAuthoringCandidateEvent[] = []
  fx.ctx.on('session/event', (subject, event) => {
    if (subject === fx.session && event.type === 'plugin-authoring/candidate') events.push(event.data)
  })
  return Object.assign(fx, { events })
}

/** Drive a fresh candidate to `review`, returning its identity and hashes. */
async function toReview(fx: Fixture, name = 'example'): Promise<{ id: CandidateId; hash: string; reviewHash: string }> {
  const created = await fx.service.create(fx.agent, candidateFiles(name))
  const tested = await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
  const reviewed = await fx.service.submit(fx.agent, tested.candidateId, tested.candidateHash)
  if (reviewed.reviewHash === null) throw new Error('submission did not bind a review hash')
  return { id: reviewed.candidateId, hash: reviewed.candidateHash, reviewHash: reviewed.reviewHash }
}

/** Read a stored record, mutate it, and write it back to simulate a disk edit. */
async function tamper(root: string, id: CandidateId, mutate: (record: AuthoringCandidate) => AuthoringCandidate): Promise<void> {
  const path = join(root, id, 'record.json')
  const stored = JSON.parse(await readFile(path, 'utf8')) as AuthoringCandidate
  await writeFile(path, JSON.stringify(mutate(stored)), 'utf8')
}

const code = async (run: () => Promise<unknown>): Promise<string> => {
  try {
    await run()
  } catch (error) {
    return (error as { code?: string }).code ?? 'none'
  }
  return 'no-throw'
}

describe('create', () => {
  it('stages a draft and logs a created event bound to the origin', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example', { 'index.ts': 'export {}' }), 'call-7')
    expect(created.state).toBe('draft')
    expect(created.packageName).toBe('example')
    expect(created.origin).toMatchObject({ sessionId: fx.session.id, agentId: fx.agent.id, toolCallId: 'call-7' })
    expect(fx.events.at(-1)).toMatchObject({ event: 'created', state: 'draft', candidateId: created.candidateId, reviewer: null })
  })

  it('rejects an empty file set', async () => {
    const fx = await make()
    expect(await code(() => fx.service.create(fx.agent, []))).toBe('INVALID_CANDIDATE')
  })

  it('enforces the file-count quota', async () => {
    const fx = await make({ config: { maxFilesPerCandidate: 1 } })
    expect(await code(() => fx.service.create(fx.agent, candidateFiles('example', { 'a.ts': 'a' }, 'true')))).toBe('CANDIDATE_QUOTA_EXCEEDED')
  })

  it('enforces the byte quota', async () => {
    const fx = await make({ config: { maxCandidateBytes: 5 } })
    expect(await code(() => fx.service.create(fx.agent, candidateFiles('example')))).toBe('CANDIDATE_QUOTA_EXCEEDED')
  })

  it('rejects a duplicate path', async () => {
    const fx = await make()
    expect(await code(() => fx.service.create(fx.agent, [
      { path: 'package.json', content: '{"name":"example"}' },
      { path: 'package.json', content: '{"name":"example"}' },
    ]))).toBe('INVALID_CANDIDATE')
  })

  it('rejects a missing, non-JSON, non-object, or unnamed package.json', async () => {
    const fx = await make()
    expect(await code(() => fx.service.create(fx.agent, [{ path: 'index.ts', content: 'x' }]))).toBe('INVALID_CANDIDATE')
    expect(await code(() => fx.service.create(fx.agent, [{ path: 'package.json', content: '{' }]))).toBe('INVALID_CANDIDATE')
    expect(await code(() => fx.service.create(fx.agent, [{ path: 'package.json', content: '[]' }]))).toBe('INVALID_CANDIDATE')
    expect(await code(() => fx.service.create(fx.agent, [{ path: 'package.json', content: '{}' }]))).toBe('INVALID_CANDIDATE')
  })

  it('enforces the candidate-count quota', async () => {
    const fx = await make({ config: { maxCandidates: 1 } })
    await fx.service.create(fx.agent, candidateFiles('one'))
    expect(await code(() => fx.service.create(fx.agent, candidateFiles('two')))).toBe('CANDIDATE_QUOTA_EXCEEDED')
  })

  it('skips an unreadable candidate while selecting the installed base', async () => {
    const fx = await make()
    const broken = await fx.service.create(fx.agent, candidateFiles('broken'))
    await writeFile(join(fx.root, broken.candidateId, 'record.json'), 'not json', 'utf8')
    // A second create scans the store, skips the broken record, and still succeeds.
    const second = await fx.service.create(fx.agent, candidateFiles('second'))
    expect(second.baseHash).toBeNull()
  })

  it('retries an id collision and fails when none is free', async () => {
    class Colliding extends PluginAuthoringService {
      fixed = CandidateId(`candidate-${'b'.repeat(32)}`)
      protected override newCandidateId(): CandidateId {
        return this.fixed
      }
    }
    const fx = await make({ serviceClass: Colliding })
    const first = await fx.service.create(fx.agent, candidateFiles('one'))
    expect(first.candidateId).toBe(`candidate-${'b'.repeat(32)}`)
    expect(await code(() => fx.service.create(fx.agent, candidateFiles('two')))).toBe('INVALID_CANDIDATE')
  })
})

describe('write', () => {
  it('replaces the tree, clears evidence, and returns to draft', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    const tested = await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
    const written = await fx.service.write(fx.agent, created.candidateId, tested.candidateHash, candidateFiles('example', { 'index.ts': 'export const x = 1' }))
    expect(written.state).toBe('draft')
    expect(written.tests).toBeNull()
    expect(written.reviewHash).toBeNull()
    expect(written.candidateHash).not.toBe(tested.candidateHash)
    expect(fx.events.at(-1)?.event).toBe('written')
  })

  it('rejects a stale hash, a changed identity, and an unsafe path', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    expect(await code(() => fx.service.write(fx.agent, created.candidateId, 'wrong', candidateFiles('example')))).toBe('STALE_CANDIDATE')
    expect(await code(() => fx.service.write(fx.agent, created.candidateId, created.candidateHash, candidateFiles('other')))).toBe('INVALID_CANDIDATE')
    expect(await code(() => fx.service.write(fx.agent, created.candidateId, created.candidateHash, [
      { path: 'package.json', content: '{"name":"example"}' },
      { path: '../escape.ts', content: 'x' },
    ]))).toBe('UNSAFE_PATH')
  })

  it('rejects an edit after publication', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    await fx.service.approve(fx.agent, id, hash, reviewHash)
    expect(await code(() => fx.service.write(fx.agent, id, hash, candidateFiles('example')))).toBe('INVALID_CANDIDATE_STATE')
  })
})

describe('test', () => {
  it('moves a passing run to tested with evidence bound to the hash', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    fx.subprocess.behavior = { exitCode: 0, stdout: 'all good', stderr: '' }
    const tested = await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
    expect(tested.state).toBe('tested')
    expect(tested.tests).toMatchObject({ state: 'passed', hash: created.candidateHash, output: 'all good' })
    expect(fx.events.at(-1)?.event).toBe('tested')
  })

  it('moves a failing run to failed and logs the failure', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    fx.subprocess.behavior = { exitCode: 1, stdout: 'boom', stderr: 'err' }
    const failed = await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
    expect(failed.state).toBe('failed')
    expect(failed.tests?.output).toBe('boomerr')
    expect(fx.events.at(-1)?.event).toBe('failed')
  })

  it('tolerates absent collected readers', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    fx.subprocess.behavior = { exitCode: 0, omitReaders: true }
    expect((await fx.service.test(fx.agent, created.candidateId, created.candidateHash)).tests?.output).toBe('')
  })

  it('reports a timeout when the run never exits', async () => {
    const fx = await make({ config: { testTimeoutMs: 10 } })
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    fx.subprocess.behavior = { neverExits: true }
    const failed = await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
    expect(failed).toMatchObject({ state: 'failed' })
    expect(failed.tests?.output).toBe('test run timed out')
  })

  it('propagates a non-abort spawn failure', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    fx.subprocess.behavior = { errorOutsideAbort: true }
    await expect(fx.service.test(fx.agent, created.candidateId, created.candidateHash)).rejects.toThrow('spawn failed')
  })

  it('rejects a non-draft candidate, a stale hash, a missing script, and a missing provider', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
    expect(await code(() => fx.service.test(fx.agent, created.candidateId, created.candidateHash))).toBe('INVALID_CANDIDATE_STATE')

    const stale = await fx.service.create(fx.agent, candidateFiles('stale'))
    expect(await code(() => fx.service.test(fx.agent, stale.candidateId, 'wrong'))).toBe('STALE_CANDIDATE')

    const noScript = await fx.service.create(fx.agent, [{ path: 'package.json', content: '{"name":"noscript"}' }])
    expect(await code(() => fx.service.test(fx.agent, noScript.candidateId, noScript.candidateHash))).toBe('INVALID_CANDIDATE')

    const noProvider = await make({ provide: { subprocess: false } })
    const c = await noProvider.service.create(noProvider.agent, candidateFiles('noprovider'))
    expect(await code(() => noProvider.service.test(noProvider.agent, c.candidateId, c.candidateHash))).toBe('NO_SUBPROCESS')
  })

  it('rejects when the staged tree was edited on disk', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    await writeFile(join(fx.root, created.candidateId, 'tree', 'package.json'), '{"name":"example","scripts":{"test":"true"}} ', 'utf8')
    expect(await code(() => fx.service.test(fx.agent, created.candidateId, created.candidateHash))).toBe('STALE_CANDIDATE')
  })
})

describe('submit', () => {
  it('binds a review digest and moves to review', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
    const reviewed = await fx.service.submit(fx.agent, created.candidateId, created.candidateHash)
    expect(reviewed.state).toBe('review')
    expect(reviewed.reviewHash).toMatch(/^[a-f0-9]{64}$/u)
    expect(fx.events.at(-1)?.event).toBe('submitted')
  })

  it('rejects a non-tested candidate and a stale hash', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    expect(await code(() => fx.service.submit(fx.agent, created.candidateId, created.candidateHash))).toBe('INVALID_CANDIDATE_STATE')
    await fx.service.test(fx.agent, created.candidateId, created.candidateHash)
    expect(await code(() => fx.service.submit(fx.agent, created.candidateId, 'wrong'))).toBe('STALE_CANDIDATE')
  })
})

describe('approve', () => {
  it('publishes through the plugin manager after human approval', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    const published = await fx.service.approve(fx.agent, id, hash, reviewHash, new AbortController().signal)
    expect(published.state).toBe('published')
    expect(published.reviewer).toBe(fx.agent.id)
    expect(fx.manager.installed).toEqual([join(fx.root, id, 'tree')])
    expect(fx.approval.calls).toHaveLength(1)
    expect(fx.events.at(-1)?.event).toBe('approved')
  })

  it('fails and stays in review when the plugin manager is absent', async () => {
    const fx = await make({ provide: { manager: false } })
    const { id, hash, reviewHash } = await toReview(fx)
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('NO_PLUGIN_MANAGER')
    expect((await fx.service.show(id)).state).toBe('review')
    expect(fx.approval.calls).toHaveLength(0)
  })

  it('fails and stays in review when approval is refused or absent', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    fx.approval.outcome = 'rejected'
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('APPROVAL_REQUIRED')
    expect((await fx.service.show(id)).state).toBe('review')

    const noApproval = await make({ provide: { approval: false } })
    const other = await toReview(noApproval)
    expect(await code(() => noApproval.service.approve(noApproval.agent, other.id, other.hash, other.reviewHash))).toBe('APPROVAL_REQUIRED')
  })

  it('fails and stays in review when publication throws or is refused', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    fx.manager.error = new Error('pnpm exploded')
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('PUBLISH_FAILED')
    const restored = await fx.service.show(id)
    expect(restored.state).toBe('review')
    expect(restored.reviewHash).toBe(reviewHash)
    expect(fx.events.at(-1)?.event).toBe('failed')

    fx.manager.error = undefined
    fx.manager.application = 'failed'
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('PUBLISH_FAILED')
    expect((await fx.service.show(id)).state).toBe('review')

    fx.manager.application = 'cancelled'
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('PUBLISH_FAILED')

    // A manager refusing with a non-Error value still yields a typed failure.
    fx.manager.application = 'applied'
    fx.manager.error = 'string failure'
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('PUBLISH_FAILED')
  })

  it('rejects stale reviews for every bound evidence change', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    expect(await code(() => fx.service.approve(fx.agent, id, 'wrong', reviewHash))).toBe('STALE_CANDIDATE')
    expect(await code(() => fx.service.approve(fx.agent, id, hash, 'wrong'))).toBe('STALE_CANDIDATE')

    const noTests = await toReview(fx)
    await tamper(fx.root, noTests.id, record => ({ ...record, tests: null }))
    expect(await code(() => fx.service.approve(fx.agent, noTests.id, noTests.hash, noTests.reviewHash))).toBe('STALE_CANDIDATE')

    const failedTests = await toReview(fx)
    await tamper(fx.root, failedTests.id, record => ({ ...record, tests: { hash: failedTests.hash, state: 'failed', output: '', completedAt: 'now' } }))
    expect(await code(() => fx.service.approve(fx.agent, failedTests.id, failedTests.hash, failedTests.reviewHash))).toBe('STALE_CANDIDATE')

    // Changing the origin leaves the review hash bound to the original digest.
    const tamperedOrigin = await toReview(fx)
    await tamper(fx.root, tamperedOrigin.id, record => ({ ...record, origin: { ...record.origin, sessionId: 'other' } }))
    expect(await code(() => fx.service.approve(fx.agent, tamperedOrigin.id, tamperedOrigin.hash, tamperedOrigin.reviewHash))).toBe('STALE_CANDIDATE')
  })

  it('rejects a review whose staged tree changed on disk', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    await writeFile(join(fx.root, id, 'tree', 'package.json'), '{"name":"example","changed":true}', 'utf8')
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('STALE_CANDIDATE')
  })

  it('rejects a review whose installed base moved', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx, 'example')
    // A separate candidate for the same package is published, moving the base.
    const other = await toReview(fx, 'example')
    await fx.service.approve(fx.agent, other.id, other.hash, other.reviewHash)
    expect(await code(() => fx.service.approve(fx.agent, id, hash, reviewHash))).toBe('STALE_CANDIDATE')
  })

  it('binds the base hash of the latest published candidate', async () => {
    const fx = await make()
    const first = await toReview(fx, 'example')
    await fx.service.approve(fx.agent, first.id, first.hash, first.reviewHash)
    const second = await fx.service.create(fx.agent, candidateFiles('example'))
    expect(second.baseHash).toBe(first.hash)

    // A published candidate for another package does not become this package's base.
    const otherPackage = await toReview(fx, 'other')
    await fx.service.approve(fx.agent, otherPackage.id, otherPackage.hash, otherPackage.reviewHash)
    const third = await fx.service.create(fx.agent, candidateFiles('example'))
    expect(third.baseHash).toBe(first.hash)
  })

  it('selects the newest published base among several candidates', async () => {
    const fx = await make()
    const a = await fx.service.create(fx.agent, candidateFiles('example'))
    const b = await fx.service.create(fx.agent, candidateFiles('example'))
    const c = await fx.service.create(fx.agent, candidateFiles('example'))
    const sorted = [
      { id: a.candidateId, stamp: 100 },
      { id: b.candidateId, stamp: 200 },
      { id: c.candidateId, stamp: 50 },
    ].sort((left, right) => left.id < right.id ? -1 : 1)
    const hashOf = new Map([[a.candidateId, a.candidateHash], [b.candidateId, b.candidateHash], [c.candidateId, c.candidateHash]])
    for (const entry of sorted) {
      await tamper(fx.root, entry.id, record => ({ ...record, state: 'published', createdAt: entry.stamp }))
    }
    // Among sorted ids the stamps are 100, 200, 50: the second is newest and the third older.
    const next = await fx.service.create(fx.agent, candidateFiles('example'))
    expect(next.baseHash).toBe(hashOf.get(sorted[1]!.id))
  })

  it('rejects a non-review candidate', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    expect(await code(() => fx.service.approve(fx.agent, created.candidateId, created.candidateHash, 'x'))).toBe('INVALID_CANDIDATE_STATE')
  })
})

describe('reject', () => {
  it('records a rejection after approval', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    const rejected = await fx.service.reject(fx.agent, id, hash, reviewHash)
    expect(rejected.state).toBe('rejected')
    expect(rejected.reviewer).toBe(fx.agent.id)
    expect(fx.events.at(-1)?.event).toBe('rejected')
  })

  it('refuses when approval is withheld and stale evidence is presented', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    fx.approval.outcome = 'unavailable'
    expect(await code(() => fx.service.reject(fx.agent, id, hash, reviewHash))).toBe('APPROVAL_REQUIRED')
    fx.approval.outcome = 'allowed-once'
    expect(await code(() => fx.service.reject(fx.agent, id, 'wrong', reviewHash))).toBe('STALE_CANDIDATE')
  })
})

describe('list and show', () => {
  it('lists compact rows', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    const rows = await fx.service.list()
    expect(rows).toEqual([{ candidateId: created.candidateId, packageName: 'example', candidateHash: created.candidateHash, state: 'draft' }])
  })

  it('recovers an interrupted publication', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    await tamper(fx.root, created.candidateId, record => ({ ...record, state: 'publishing' }))
    const recovered = await fx.service.show(created.candidateId)
    expect(recovered.state).toBe('interrupted')
  })

  it('resets a candidate whose staged tree changed', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    await writeFile(join(fx.root, created.candidateId, 'tree', 'package.json'), '{"name":"example","x":1}', 'utf8')
    const reset = await fx.service.show(created.candidateId)
    expect(reset.state).toBe('draft')
    expect(reset.message).toContain('candidate changed')
  })

  it('returns a terminal candidate unchanged and propagates an unexpected read failure', async () => {
    const fx = await make()
    const { id, hash, reviewHash } = await toReview(fx)
    await fx.service.reject(fx.agent, id, hash, reviewHash)
    expect((await fx.service.show(id)).state).toBe('rejected')

    // A directory where a record belongs makes the read fail with a non-authoring error.
    const broken = await fx.service.create(fx.agent, candidateFiles('broken'))
    const recordPath = join(fx.root, broken.candidateId, 'record.json')
    await rm(recordPath, { force: true })
    await mkdir(recordPath, { recursive: true })
    await expect(fx.service.list()).rejects.toBeInstanceOf(Error)
  })

  it('skips a malformed candidate while listing', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    await writeFile(join(fx.root, created.candidateId, 'record.json'), 'not json', 'utf8')
    expect(await fx.service.list()).toEqual([])
  })
})

describe('serialization', () => {
  it('serializes concurrent writes so the second sees the first result', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    const [first, second] = await Promise.allSettled([
      fx.service.write(fx.agent, created.candidateId, created.candidateHash, candidateFiles('example', { 'a.ts': 'a' })),
      fx.service.write(fx.agent, created.candidateId, created.candidateHash, candidateFiles('example', { 'b.ts': 'b' })),
    ])
    expect(first.status).toBe('fulfilled')
    expect(second.status).toBe('rejected')
  })

  it('runs queued work after a prior rejection', async () => {
    const fx = await make()
    const created = await fx.service.create(fx.agent, candidateFiles('example'))
    const stale = fx.service.write(fx.agent, created.candidateId, 'wrong', candidateFiles('example'))
    const good = fx.service.write(fx.agent, created.candidateId, created.candidateHash, candidateFiles('example', { 'a.ts': 'a' }))
    await expect(stale).rejects.toMatchObject({ code: 'STALE_CANDIDATE' })
    expect((await good).state).toBe('draft')
  })
})

describe('configuration', () => {
  it('rejects a relative directory without a profile context', async () => {
    const ctx = new Context()
    onTestFinished(() => ctx.fiber.dispose())
    await ctx.plugin(SessionStore)
    await expect(ctx.plugin(PluginAuthoringService, { directory: 'relative-dir' })).rejects.toMatchObject({ code: 'INVALID_CANDIDATE' })
  })

  it('resolves a relative directory under the Harness home', async () => {
    const home = await mkdtemp(join(tmpdir(), 'plugin-authoring-home-'))
    onTestFinished(() => rm(home, { recursive: true, force: true }))
    const ctx = new Context()
    onTestFinished(() => ctx.fiber.dispose())
    await ctx.plugin(SessionStore)
    ctx.provide('profileContext', { home } as never)
    await ctx.plugin(PluginAuthoringService, { directory: 'candidates' })
    const session = ctx.sessions.create()
    const agent = { id: session.id, session } as Agent
    const created = await ctx.pluginAuthoring.create(agent, candidateFiles('example'))
    await expect(readFile(join(home, 'candidates', created.candidateId, 'record.json'), 'utf8')).resolves.toContain('example')
  })
})
