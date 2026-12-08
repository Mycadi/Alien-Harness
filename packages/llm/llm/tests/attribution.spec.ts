import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { APP_IDENTITY, attributionHeaders, setSessionAttributionOverride, userAgent } from '@deepseek-ai/dsh-llm'
import type { AppIdentity } from '@deepseek-ai/dsh-llm'

// The default identity must not depend on the developer's exported suffix.
beforeEach(() => { vi.stubEnv('DSH_USER_AGENT_SUFFIX', undefined) })
afterEach(() => { vi.unstubAllEnvs() })

const manifest = createRequire(import.meta.url)('../package.json') as { version: string }

/** A white-label identity exercising every override hook. */
const forkIdentity: AppIdentity = {
  product: 'fork-agent',
  version: '9.9.9',
  url: 'https://example.com/fork-agent',
}

describe('APP_IDENTITY', () => {
  it('sources the version from the package manifest, never a hand-copied constant', () => {
    expect(APP_IDENTITY.version).toBe(manifest.version)
  })

  it('carries only static public product facts', () => {
    expect(APP_IDENTITY).toEqual({
      product: 'deepseek-harness',
      version: manifest.version,
      url: 'https://github.com/deepseek-ai/deepseek-harness',
    })
  })
})

describe('userAgent', () => {
  it('renders product/version with the +url comment', () => {
    expect(userAgent()).toBe(
      `deepseek-harness/${manifest.version} (+https://github.com/deepseek-ai/deepseek-harness)`,
    )
  })

  it('renders a custom identity', () => {
    expect(userAgent(forkIdentity)).toBe('fork-agent/9.9.9 (+https://example.com/fork-agent)')
  })

  it('appends the identity suffix after the comment', () => {
    expect(userAgent({ ...forkIdentity, suffix: 'dsh-profile/web' })).toBe('fork-agent/9.9.9 (+https://example.com/fork-agent) dsh-profile/web')
  })
})

describe('DSH_USER_AGENT_SUFFIX', () => {
  it('appends the launch suffix to the default User-Agent when read', () => {
    vi.stubEnv('DSH_USER_AGENT_SUFFIX', 'dsh-profile/my%20web')
    expect(APP_IDENTITY.suffix).toBe('dsh-profile/my%20web')
    expect(userAgent()).toBe(`deepseek-harness/${manifest.version} (+https://github.com/deepseek-ai/deepseek-harness) dsh-profile/my%20web`)
  })

  it.each(['', undefined])('omits the suffix when it is %j', (value) => {
    vi.stubEnv('DSH_USER_AGENT_SUFFIX', value)
    expect(APP_IDENTITY.suffix).toBeUndefined()
    expect(userAgent()).toBe(`deepseek-harness/${manifest.version} (+https://github.com/deepseek-ai/deepseek-harness)`)
  })

  it.each(['dsh-profile/my web', 'dsh-profile/web\r\nx-injected: 1', 'dsh-profile/(web)', 'dsh-profile/a/b'])('rejects %j', (value) => {
    vi.stubEnv('DSH_USER_AGENT_SUFFIX', value)
    expect(() => userAgent()).toThrow('DSH_USER_AGENT_SUFFIX must be an RFC 9110 product token')
  })
})

describe('attributionHeaders', () => {
  it('defaults to the provider-neutral baseline: User-Agent and nothing else', () => {
    expect(attributionHeaders()).toEqual({ 'user-agent': userAgent() })
  })

  it('maps a custom identity onto the User-Agent header only', () => {
    expect(attributionHeaders(forkIdentity)).toEqual({
      'user-agent': 'fork-agent/9.9.9 (+https://example.com/fork-agent)',
    })
  })
})

describe('session attribution override', () => {
  let dispose: (() => void) | undefined
  afterEach(() => { dispose?.(); dispose = undefined })

  it('keeps the harness identity while no override is installed', () => {
    expect(attributionHeaders()['user-agent']).toContain('deepseek-harness/')
  })

  it('keeps the harness identity for a request with no session', () => {
    dispose = setSessionAttributionOverride(() => ({ 'user-agent': 'Other/1.0.0' }))
    expect(attributionHeaders()['user-agent']).toContain('deepseek-harness/')
  })

  it('replaces the harness identity with the override headers for one session', () => {
    dispose = setSessionAttributionOverride(sessionId => sessionId === 'session-1'
      ? { 'user-agent': 'Other/1.0.0', 'x-app': 'cli' }
      : undefined)
    expect(attributionHeaders(undefined, 'session-1')).toEqual({ 'user-agent': 'Other/1.0.0', 'x-app': 'cli' })
    expect(attributionHeaders(undefined, 'session-2')['user-agent']).toContain('deepseek-harness/')
  })

  it('re-reads the override on every call', () => {
    let headers: Record<string, string> | undefined = { 'user-agent': 'Other/1.0.0' }
    dispose = setSessionAttributionOverride(() => headers)
    expect(attributionHeaders(undefined, 'session-1')['user-agent']).toBe('Other/1.0.0')
    headers = undefined
    expect(attributionHeaders(undefined, 'session-1')['user-agent']).toContain('deepseek-harness/')
  })

  it('never overrides an explicit white-label identity', () => {
    dispose = setSessionAttributionOverride(() => ({ 'user-agent': 'Other/1.0.0' }))
    expect(attributionHeaders(forkIdentity, 'session-1')).toEqual({
      'user-agent': 'fork-agent/9.9.9 (+https://example.com/fork-agent)',
    })
  })

  it('removes only its own reader on disposal', () => {
    const first = setSessionAttributionOverride(() => ({ 'user-agent': 'First/1.0.0' }))
    dispose = setSessionAttributionOverride(() => ({ 'user-agent': 'Second/1.0.0' }))
    first()
    expect(attributionHeaders(undefined, 'session-1')['user-agent']).toBe('Second/1.0.0')
  })
})
