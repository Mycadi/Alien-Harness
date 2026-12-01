import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PluginAuthoringError } from '../src/error.ts'
import { CandidateStore, parseRecord } from '../src/store.ts'
import { CandidateId, type AuthoringCandidate } from '../src/types.ts'

const roots: string[] = []

async function root(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'plugin-authoring-store-'))
  roots.push(directory)
  return directory
}

afterEach(async () => {
  for (const directory of roots.splice(0)) await rm(directory, { recursive: true, force: true })
})

const ID = CandidateId(`candidate-${'a'.repeat(32)}`)

function record(overrides: Partial<AuthoringCandidate> = {}): AuthoringCandidate {
  return {
    candidateId: ID,
    packageName: 'example',
    candidateHash: 'hash',
    baseHash: null,
    reviewHash: null,
    tests: null,
    origin: { sessionId: 's', agentId: 'a' },
    reviewer: null,
    state: 'draft',
    message: '',
    createdAt: 1,
    ...overrides,
  }
}

describe('parseRecord', () => {
  it('round-trips a complete record, including an optional tool call id', () => {
    const parsed = parseRecord({
      ...record({ tests: { hash: 'h', state: 'passed', output: 'ok', completedAt: 'now' } }),
      origin: { sessionId: 's', agentId: 'a', toolCallId: 'call-1' },
    })
    expect(parsed.candidateId).toBe(ID)
    expect(parsed.origin.toolCallId).toBe('call-1')
    expect(parsed.tests?.state).toBe('passed')
  })

  it('rejects a malformed record', () => {
    expect(() => parseRecord({ candidateId: 'not-an-id' })).toThrow(PluginAuthoringError)
    try {
      parseRecord({ candidateId: 'not-an-id' })
    } catch (error) {
      expect((error as PluginAuthoringError).code).toBe('INVALID_CANDIDATE')
    }
  })
})

describe('CandidateStore', () => {
  it('rejects an ungenerated id', async () => {
    const store = new CandidateStore(await root())
    expect(() => store.directoryOf(CandidateId('nope'))).toThrow(PluginAuthoringError)
  })

  it('reports absence, then round-trips a written record', async () => {
    const store = new CandidateStore(await root())
    expect(await store.has(ID)).toBe(false)
    await expect(store.readRecord(ID)).rejects.toMatchObject({ code: 'CANDIDATE_NOT_FOUND' })
    await store.writeRecord(record())
    expect(await store.has(ID)).toBe(true)
    expect(await store.readRecord(ID)).toEqual(record())
  })

  it('rejects an unparseable stored record', async () => {
    const store = new CandidateStore(await root())
    await mkdir(store.directoryOf(ID), { recursive: true })
    await writeFile(join(store.directoryOf(ID), 'record.json'), '{ not json', 'utf8')
    await expect(store.readRecord(ID)).rejects.toMatchObject({ code: 'INVALID_CANDIDATE' })
  })

  it('propagates a non-missing read failure from has() and readRecord()', async () => {
    const store = new CandidateStore(await root())
    // A directory where the record file belongs makes readFile fail with a non-ENOENT error.
    await mkdir(store.treePath(ID).replace(/tree$/, 'record.json'), { recursive: true })
    await expect(store.has(ID)).rejects.toBeInstanceOf(Error)
    await expect(store.readRecord(ID)).rejects.toBeInstanceOf(Error)
  })

  it('writes and reads a staged tree', async () => {
    const store = new CandidateStore(await root())
    await store.writeTree(ID, [
      { path: 'package.json', content: '{}' },
      { path: 'src/index.ts', content: 'export {}' },
    ])
    const files = await store.readTree(ID)
    expect(files.map(file => file.path).sort()).toEqual(['package.json', 'src/index.ts'])
  })

  it('rejects an unsafe path before writing anything', async () => {
    const store = new CandidateStore(await root())
    await expect(store.writeTree(ID, [{ path: '../escape.ts', content: 'x' }])).rejects.toMatchObject({ code: 'UNSAFE_PATH' })
  })

  it('lists candidate ids and ignores strays and a missing root', async () => {
    const directory = await root()
    const store = new CandidateStore(join(directory, 'absent'))
    expect(await store.listIds()).toEqual([])
    const present = new CandidateStore(directory)
    await mkdir(join(directory, 'not-a-candidate'), { recursive: true })
    await present.writeTree(ID, [{ path: 'package.json', content: '{}' }])
    expect(await present.listIds()).toEqual([ID])
  })

  it('propagates a non-missing store-listing failure', async () => {
    const directory = await root()
    const file = join(directory, 'file.txt')
    await writeFile(file, 'x', 'utf8')
    await expect(new CandidateStore(file).listIds()).rejects.toBeInstanceOf(Error)
  })

  it('rejects a symbolic link inside the staged tree', async () => {
    const directory = await root()
    const store = new CandidateStore(directory)
    await store.writeTree(ID, [{ path: 'package.json', content: '{}' }])
    const target = join(directory, 'outside-dir')
    await mkdir(target, { recursive: true })
    try {
      // A junction is an unprivileged directory link on Windows; POSIX ignores the type.
      await symlink(target, join(store.treePath(ID), 'link'), 'junction')
    } catch (error) {
      // An environment that forbids every link kind skips the link-specific assertion.
      void error
      return
    }
    await expect(store.readTree(ID)).rejects.toMatchObject({ code: 'SYMLINK_REJECTED' })
  })
})
