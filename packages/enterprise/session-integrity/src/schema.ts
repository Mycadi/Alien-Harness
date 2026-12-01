/**
 * Durable seal of one session's event chain, and the schema that validates it when the domain opens.
 * @module @deepseek-ai/dsh-session-integrity/schema
 */

import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import { z } from 'zod'

/** The newest chain position recorded for one session. */
export interface Seal {
  /** Events the seal covers; at least 1, because a session with no event has no seal. */
  readonly eventCount: number
  /** Link of the last covered event as 64 lowercase hex characters. */
  readonly headDigest: string
  /** Epoch milliseconds when the seal was written. */
  readonly sealedAt: number
}

/** Validates one stored seal. */
export const sealSchema: z.ZodType<Seal> = z.object({
  eventCount: z.number().int().min(1),
  headDigest: z.string().regex(/^[0-9a-f]{64}$/),
  sealedAt: z.number().min(0),
})

/** The domain the seals live in: one record per session, keyed by session id. */
export const sealDomain = defineDomain({
  name: 'session_integrity',
  version: 1,
  tables: { seals: domainTable<string, Seal>(sealSchema) },
})
