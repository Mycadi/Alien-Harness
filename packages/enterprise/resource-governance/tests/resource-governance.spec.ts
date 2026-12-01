import { Context } from '@deepseek-ai/cordis'
import { HarnessError } from '@deepseek-ai/dsh-error'
import type { McpManagedServerEntry } from '@deepseek-ai/dsh-mcp-manager'
import SkillRegistry, { type SkillCandidate, type SkillProvider } from '@deepseek-ai/dsh-skill'
import { afterEach, describe, expect, it } from 'vitest'
import * as governance from '../src/index.ts'
import { executableBasename, hostMatches, isHostPattern } from '../src/rules.ts'

const roots: Context[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(ctx => ctx.fiber.dispose())) })

function config(overrides: Partial<{ executables: string[]; hosts: string[]; providers: string[] }> = {}): governance.Config {
  return {
    mcp: {
      stdio: { allowedExecutables: overrides.executables ?? ['npx', '/opt/tools/runner'] },
      http: { allowedHosts: overrides.hosts ?? ['mcp.example.com', '*.corp.example'] },
    },
    skills: { allowedProviders: overrides.providers ?? ['filesystem'] },
  }
}

async function setup(settings: governance.Config = config()): Promise<Context> {
  const ctx = new Context()
  roots.push(ctx)
  await ctx.plugin(governance, settings)
  return ctx
}

function entry(overrides: Partial<McpManagedServerEntry>): McpManagedServerEntry {
  return {
    transport: 'stdio',
    command: 'npx',
    args: [],
    env: {},
    cwd: '',
    url: '',
    headers: {},
    enabled: true,
    startupTimeoutMs: 30_000,
    toolLoading: 'eager',
    ...overrides,
  }
}

const admit = (ctx: Context, value: McpManagedServerEntry): string | undefined => ctx.bail('mcp-manager/admit', 'srv', value)

describe('mcp admission', () => {
  it('admits an allowlisted stdio executable and an allowlisted https host', async () => {
    const ctx = await setup()
    expect(admit(ctx, entry({ command: 'npx' }))).toBeUndefined()
    expect(admit(ctx, entry({ command: '/opt/tools/runner', env: { API_REGION: 'eu' } }))).toBeUndefined()
    expect(admit(ctx, entry({ transport: 'streamable-http', command: '', url: 'https://mcp.example.com/mcp' }))).toBeUndefined()
    expect(admit(ctx, entry({ transport: 'streamable-http', command: '', url: 'https://a.b.corp.example:8443/x' }))).toBeUndefined()
  })

  it('refuses everything by default', async () => {
    const ctx = await setup(governance.Config({} as governance.Config))
    expect(admit(ctx, entry({ command: 'npx' }))).toContain('is not in the allowed executables')
    expect(admit(ctx, entry({ transport: 'streamable-http', url: 'https://mcp.example.com/' }))).toContain('is not in the allowed hosts')
    expect(ctx.bail('skills/admit', 'filesystem', {} as SkillCandidate)).toContain('is not in the allowed providers')
  })

  it('refuses an executable that is not allowlisted, matching the command exactly', async () => {
    const ctx = await setup()
    expect(admit(ctx, entry({ command: 'node' }))).toBe('executable "node" is not in the allowed executables')
    expect(admit(ctx, entry({ command: '/usr/bin/npx' }))).toContain('is not in the allowed executables')
    expect(admit(ctx, entry({ command: '' }))).toBe('a stdio server needs an allowlisted command')
  })

  it('refuses reserved environment names without echoing their values', async () => {
    const ctx = await setup()
    const reason = admit(ctx, entry({ env: { path: '/evil', NODE_OPTIONS: '--require x', OK: 'secret-value' } }))
    expect(reason).toBe('environment "path", "NODE_OPTIONS" is reserved')
    expect(reason).not.toContain('secret-value')
  })

  it('refuses an http server with an unlisted host, a non-https scheme, credentials in the URL, or a bad URL', async () => {
    const ctx = await setup()
    const http = (url: string): string | undefined => admit(ctx, entry({ transport: 'streamable-http', command: '', url }))
    expect(http('https://evil.example.org/mcp')).toBe('host "evil.example.org" is not in the allowed hosts')
    expect(http('https://corp.example/mcp')).toContain('is not in the allowed hosts')
    expect(http('https://mcp.example.com.evil.org/')).toContain('is not in the allowed hosts')
    expect(http('http://mcp.example.com/mcp')).toBe('url scheme "http:" is not https:')
    expect(http('https://user:pw@mcp.example.com/mcp')).toContain('must not carry credentials')
    expect(http('https://user@mcp.example.com/mcp')).toContain('must not carry credentials')
    expect(http('not a url')).toBe('url "not a url" is not a valid URL')
    expect(http('')).toBe('url "" is not a valid URL')
  })
})

describe('skill admission', () => {
  it('admits candidates of allowlisted providers and refuses the rest', async () => {
    const ctx = await setup()
    const candidate = { name: 'x' } as SkillCandidate
    expect(ctx.bail('skills/admit', 'filesystem', candidate)).toBeUndefined()
    expect(ctx.bail('skills/admit', 'remote-market', candidate)).toBe('skill provider "remote-market" is not in the allowed providers')
  })
})

describe('with the skill registry', () => {
  it('keeps the catalog free of candidates from providers outside the allowlist', async () => {
    const ctx = await setup()
    await ctx.plugin(SkillRegistry)
    const provider = (providerName: string): SkillProvider => ({
      name: providerName,
      list: () => Promise.resolve([{
        name: `${providerName}-skill`,
        description: 'Skill',
        invocation: { modelInvocable: true, userInvocable: true },
        provider: providerName,
        source: providerName,
        rank: 10,
        locator: {},
      }]),
      get: () => Promise.resolve(undefined),
    })
    ctx.skills.registerProvider(() => provider('filesystem'))
    ctx.skills.registerProvider(() => provider('remote-market'))
    expect((await ctx.skills.list()).map(skill => skill.name)).toEqual(['filesystem-skill'])
  })
})

describe('configuration', () => {
  it('defaults every allowlist to empty', () => {
    expect(governance.Config({} as governance.Config)).toEqual({
      mcp: { stdio: { allowedExecutables: [] }, http: { allowedHosts: [] } },
      skills: { allowedProviders: [] },
    })
  })

  it('refuses to load with an empty executable, a shell, or a malformed host pattern', () => {
    const failures = [
      config({ executables: [''] }),
      config({ executables: ['bash'] }),
      config({ executables: ['C:\\Windows\\System32\\CMD.EXE'] }),
      config({ executables: ['/usr/bin/pwsh'] }),
      config({ hosts: ['Example.com'] }),
      config({ hosts: ['*'] }),
      config({ hosts: ['https://example.com'] }),
      config({ hosts: ['a..b'] }),
    ]
    for (const settings of failures) {
      let thrown: unknown
      try {
        governance.apply(new Context(), settings)
      } catch (error) {
        thrown = error
      }
      expect(thrown, JSON.stringify(settings.mcp)).toBeInstanceOf(HarnessError)
      expect((thrown as HarnessError).code).toBe('RESOURCE_GOVERNANCE_INVALID_RULE')
    }
  })
})

describe('rules', () => {
  it('normalizes executable basenames across separators, case, and .exe', () => {
    expect(executableBasename('/usr/bin/Bash')).toBe('bash')
    expect(executableBasename('C:\\Tools\\Runner.EXE')).toBe('runner')
    expect(executableBasename('npx')).toBe('npx')
  })

  it('accepts lowercase host names with an optional wildcard prefix only', () => {
    for (const pattern of ['a', 'mcp.example.com', '*.example.com', 'a-b.c1']) expect(isHostPattern(pattern), pattern).toBe(true)
    for (const pattern of ['', '*', '*.', '-a', 'a-', 'A.b', 'a b', 'a/b', '.a', 'a.', '*.*.a']) expect(isHostPattern(pattern), pattern).toBe(false)
  })

  it('matches a wildcard against subdomains of any depth and never the apex', () => {
    expect(hostMatches('*.example.com', 'a.example.com')).toBe(true)
    expect(hostMatches('*.example.com', 'a.b.example.com')).toBe(true)
    expect(hostMatches('*.example.com', 'example.com')).toBe(false)
    expect(hostMatches('*.example.com', 'badexample.com')).toBe(false)
    expect(hostMatches('example.com', 'example.com')).toBe(true)
    expect(hostMatches('example.com', 'a.example.com')).toBe(false)
  })
})
