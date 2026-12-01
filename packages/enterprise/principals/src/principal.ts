/**
 * The `user` principal kind: one enterprise user as a Peer's caller identity.
 * @module @deepseek-ai/dsh-principals/principal
 */

import { brandString } from '@deepseek-ai/dsh-brand'
import type { PrincipalUserId } from './types.ts'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface PrincipalMap {
    /** One enterprise user named by the active principals policy. */
    user: UserPrincipal
  }
}

/** Caller identity of one enterprise user; carries no credential and is safe in a Session log. */
export interface UserPrincipal {
  readonly kind: 'user'
  readonly id: PrincipalUserId
}

/**
 * Build the principal of one enterprise user.
 * @param id - user id as the policy names it.
 * @returns the principal a Peer speaks for.
 */
export function userPrincipal(id: string): UserPrincipal {
  return { kind: 'user', id: brandString<PrincipalUserId>(id) }
}
