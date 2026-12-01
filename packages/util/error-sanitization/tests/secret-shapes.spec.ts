import { describe, expect, it } from 'vitest'
import {
  isPublicErrorReason,
  looksLikeSecret,
  publicFailureFromUnknown,
  REDACTED_ERROR_MESSAGE,
} from '../src/index.ts'

// Assembled at runtime so repository secret scanners do not flag the fixtures.
const join = (...parts: string[]): string => parts.join('')
const hex32 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const hex64 = hex32 + hex32

describe('looksLikeSecret', () => {
  it.each([
    ['vendor key with a short first segment', join('sk', '-live-abc')],
    ['anthropic style key', join('sk', '-ant-api03-', 'AbCdEfGhIjKlMnOp')],
    ['pem header', join('-----BEGIN RSA ', 'PRIVATE KEY-----')],
    ['github token', join('ghp', '_', 'abcdefghijklmnop')],
    ['slack token', join('xoxb', '-1234567890-abcdef')],
    ['aws key id', join('AKIA', 'ABCDEFGHIJKLMNOP')],
    ['npm token', join('npm', '_', 'abcdefghijklmnopqrstuvwx')],
    ['jwt', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0.SflKxwRJSMeKKF2QT4'],
    ['basic credential', 'Authorization: Basic dXNlcjpwYXNzd29yZA=='],
    ['password inside a url', 'connect postgres://user:pw@db.internal/app failed'],
    ['bare 32 character hex key', `key ${hex32}`],
    ['opaque base64url run', 'token k9Xq2mZv7Lp0RtYuIoPaSdFgHjKlZxCvBnM1qWeRtYuIoP'],
    ['single unbroken run with a digit', `${'g'.repeat(45)}1`],
    ['digest-looking text without a hash label', `value ${hex64}`],
  ])('flags %s', (_name, message) => {
    expect(looksLikeSecret(message)).toBe(true)
  })

  it.each([
    ['plain prose', 'file not found'],
    ['sha256 integrity digest', `lock mismatch sha256-${'A'.repeat(43)}=`],
    ['bare hex in a message that names a hash', `integrity mismatch: expected ${hex64}, got ${hex64}`],
    ['field name with an underscore', `resolved_profile_hash ${hex64}`],
    ['hyphenated package id', 'tool-v2-connector-for-the-analytics-thing-here-again'],
    ['camel case identifier', 'Kernel1SessionRegisterMaterializationStrategyFactory2'],
    ['digit-free long run', 'g'.repeat(80)],
    ['deep path', '/usr/local/lib/node_modules/some/deep/package/path/index.js'],
  ])('passes %s', (_name, message) => {
    expect(looksLikeSecret(message)).toBe(false)
  })

  it('does not take quadratic time on a long digit-free run', () => {
    const started = performance.now()
    looksLikeSecret('g'.repeat(64_000))
    expect(performance.now() - started).toBeLessThan(500)
  })
})

describe('isPublicErrorReason', () => {
  it('accepts short kebab-case tokens only', () => {
    expect(isPublicErrorReason('no-routes')).toBe(true)
    expect(isPublicErrorReason('No-Routes')).toBe(false)
    expect(isPublicErrorReason('a'.repeat(65))).toBe(false)
    expect(isPublicErrorReason(42)).toBe(false)
    expect(isPublicErrorReason(join('sk', '-live-abc'))).toBe(false)
  })
})

describe('publicFailureFromUnknown', () => {
  const options = { fallbackCode: 'E_WORKER' }

  it('keeps code, message, and a public reason from the error or its detail', () => {
    expect(publicFailureFromUnknown({ code: 'E_X', message: 'nope', reason: 'no-routes' }, options)).toEqual({
      code: 'E_X',
      message: 'nope',
      reason: 'no-routes',
    })
    expect(publicFailureFromUnknown({ code: 'E_X', message: 'nope', detail: { reason: 'later' } }, options)).toEqual({
      code: 'E_X',
      message: 'nope',
      reason: 'later',
    })
  })

  it('drops a reason that is not public or not allowed for the code', () => {
    const allowlist = { reasonAllowlist: { E_X: ['allowed'] } }
    expect(publicFailureFromUnknown({ code: 'E_X', message: 'm', reason: 'denied' }, { ...options, ...allowlist })).toEqual({
      code: 'E_X',
      message: 'm',
    })
    expect(publicFailureFromUnknown({ code: 'E_X', message: 'm', reason: 'allowed' }, { ...options, ...allowlist })).toEqual({
      code: 'E_X',
      message: 'm',
      reason: 'allowed',
    })
    expect(publicFailureFromUnknown({ code: 'E_Y', message: 'm', reason: 'free' }, { ...options, ...allowlist })).toEqual({
      code: 'E_Y',
      message: 'm',
      reason: 'free',
    })
    expect(publicFailureFromUnknown({ code: 'E_X', message: 'm', reason: 'Not Public' }, options)).toEqual({
      code: 'E_X',
      message: 'm',
    })
  })

  it('replaces a secret-shaped message with the fixed stand-in', () => {
    expect(publicFailureFromUnknown({ code: 'E_X', message: `bad ${join('sk', '-live-abc')}` }, options)).toEqual({
      code: 'E_X',
      message: `E_X: ${REDACTED_ERROR_MESSAGE}`,
    })
  })

  it('falls back to the configured code and the stringified value', () => {
    expect(publicFailureFromUnknown(new Error('boom'), options)).toEqual({ code: 'E_WORKER', message: 'boom' })
    expect(publicFailureFromUnknown({ code: '', message: 'm' }, options)).toEqual({ code: 'E_WORKER', message: 'm' })
    expect(publicFailureFromUnknown('plain text', options)).toEqual({ code: 'E_WORKER', message: 'plain text' })
    expect(publicFailureFromUnknown(null, options)).toEqual({ code: 'E_WORKER', message: 'null' })
  })
})
