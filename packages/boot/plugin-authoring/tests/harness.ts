/** Shared test harness: real sessions plus faked approval, subprocess, and plugin manager. */

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import SessionStore from '@deepseek-ai/dsh-session'
import PluginAuthoringService, { type Config } from '../src/index.ts'
import type { AuthoringFile } from '../src/types.ts'

/** How the fake subprocess settles one spawned test run. */
export interface SubprocessBehavior {
  /** Exit code reported when the run settles normally. */
  exitCode?: number
  /** Never settle until the abort signal fires. */
  neverExits?: boolean
  /** Reject `done` immediately with a non-abort error. */
  errorOutsideAbort?: boolean
  /** Report no collected readers, exercising the absent-output path. */
  omitReaders?: boolean
  /** Text returned for the stdout reader. */
  stdout?: string
  /** Text returned for the stderr reader. */
  stderr?: string
}

/** Records spawn requests and returns a handle shaped by {@link SubprocessBehavior}. */
export class FakeSubprocess {
  behavior: SubprocessBehavior = {}
  spawned = 0
  lastSpec: { signal?: AbortSignal } | undefined

  spawn(spec: { signal?: AbortSignal }): unknown {
    this.spawned += 1
    this.lastSpec = spec
    const behavior = this.behavior
    const reader = (text: string) => ({ readFrom: () => ({ text, nextOffset: text.length, lossy: false }) })
    const collected = behavior.omitReaders === true ? {} : {
      stdout: reader(behavior.stdout ?? 'test output'),
      stderr: reader(behavior.stderr ?? ''),
    }
    const done = new Promise((resolve, reject) => {
      if (behavior.errorOutsideAbort === true) {
        reject(new Error('spawn failed'))
        return
      }
      if (behavior.neverExits === true) {
        spec.signal?.addEventListener('abort', () => { reject(new Error('terminated')) })
        return
      }
      resolve({ exitCode: behavior.exitCode ?? 0, signal: null })
    })
    return {
      stdin: undefined,
      stdout: undefined,
      stderr: undefined,
      control: undefined,
      collected,
      done,
      terminate: () => undefined,
      waitForExit: () => Promise.resolve(true),
    }
  }
}

/** Configurable plugin-manager double. */
export class FakeManager {
  application: 'applied' | 'failed' | 'cancelled' | 'overridden' | 'restart-required' = 'applied'
  error: unknown
  installed: string[] = []

  installBundle(spec: string): Promise<{ changed: boolean; application: string }> {
    // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- the fake deliberately rejects with a non-Error value
    if (this.error !== undefined) return Promise.reject(this.error)
    this.installed.push(spec)
    return Promise.resolve({ changed: true, application: this.application })
  }
}

/** Records approval requests and returns a configured outcome. */
export class FakeApproval {
  outcome: 'allowed-once' | 'rejected' | 'unavailable' | 'cancelled' = 'allowed-once'
  calls: unknown[] = []

  request(request: unknown): Promise<string> {
    this.calls.push(request)
    return Promise.resolve(this.outcome)
  }
}

/** A mounted service, its fakes, a real session-backed agent, and teardown. */
export interface Fixture {
  ctx: Context
  root: string
  service: PluginAuthoringService
  agent: Agent
  session: ReturnType<Context['sessions']['create']>
  approval: FakeApproval
  subprocess: FakeSubprocess
  manager: FakeManager
  dispose(): Promise<void>
}

let serviceCounter = 0

/** Which optional collaborators to mount as fakes. */
export interface FixtureProvides {
  /** Provide the fake approval service. Defaults to true. */
  approval?: boolean
  /** Provide the fake subprocess service. Defaults to true. */
  subprocess?: boolean
  /** Provide the fake plugin manager. Defaults to true. */
  manager?: boolean
}

/** Options for {@link fixture}. */
export interface FixtureOptions {
  /** Config overrides merged over the defaults. */
  config?: Partial<Config>
  /** Optional collaborators to mount; each defaults to mounted. */
  provide?: FixtureProvides
  /** A service subclass to mount instead of {@link PluginAuthoringService}. */
  serviceClass?: typeof PluginAuthoringService
}

/**
 * Mount a fresh service under a private temporary root with the requested
 * collaborators replaced by fakes.
 * @param options - config overrides, provided collaborators, and service subclass.
 * @returns the fixture.
 */
export async function fixture(options: FixtureOptions = {}): Promise<Fixture> {
  const provided = options.provide ?? {}
  const root = await mkdtemp(join(tmpdir(), 'plugin-authoring-test-'))
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const approval = new FakeApproval()
  const subprocess = new FakeSubprocess()
  const manager = new FakeManager()
  if (provided.approval !== false) ctx.provide('approval', approval as never)
  if (provided.subprocess !== false) ctx.provide('subprocess', subprocess as never)
  if (provided.manager !== false) ctx.provide('pluginManager', manager as never)
  await ctx.plugin(options.serviceClass ?? PluginAuthoringService, { directory: root, ...options.config })
  // Each fixture gets its own session; the log-only events land on it.
  const session = ctx.sessions.create()
  const agent = { id: session.id, session } as Agent
  serviceCounter += 1
  return {
    ctx,
    root,
    service: ctx.pluginAuthoring,
    agent,
    session,
    approval,
    subprocess,
    manager,
    dispose: async () => {
      await ctx.fiber.dispose()
      await rm(root, { recursive: true, force: true })
    },
  }
}

/** Build a candidate file set with a `package.json` and optional extra files. */
export function candidateFiles(name: string, extra: Record<string, string> = {}, testScript = 'true'): AuthoringFile[] {
  return [
    { path: 'package.json', content: JSON.stringify({ name, version: '1.0.0', scripts: { test: testScript } }) },
    ...Object.entries(extra).map(([path, content]) => ({ path, content })),
  ]
}
