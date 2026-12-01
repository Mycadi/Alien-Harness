import { describe, expect, it } from 'vitest'
import { containsSecret } from '../src/secret.ts'

describe('credential filter', () => {
  it('rejects credential-shaped text', () => {
    expect(containsSecret('token: sk-abcdefghijklmnop')).toBe(true)
    expect(containsSecret('aws AKIAIOSFODNN7EXAMPLE')).toBe(true)
    expect(containsSecret('-----BEGIN RSA PRIVATE KEY-----\nMIIE')).toBe(true)
  })

  it('accepts ordinary memory prose', () => {
    expect(containsSecret('Prefer concise summaries. Run pnpm lint before committing.')).toBe(false)
    expect(containsSecret('Conventions:\n- two-space indent\n- no trailing whitespace')).toBe(false)
  })
})
