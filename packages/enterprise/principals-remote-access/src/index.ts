/**
 * Bridge from the `principals` seam into Remote access. For `user` principals it governs a configured list of
 * endpoints and events: each call asks `ctx.principals.authorize(principal, 'execute', { kind: 'endpoint', id })`
 * and Remote access allows it only when the decision is `allow`. Endpoints outside the list are not granted to
 * users, so they stay denied with `no-allow`.
 * @module @deepseek-ai/dsh-principals-remote-access
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { RemoteAccessAction, RemoteAccessBinding, RemoteAccessPolicy, RemoteAccessRequest, RemoteAccessRole } from '@deepseek-ai/dsh-api-remote-access'
import type { UserPrincipal } from '@deepseek-ai/dsh-principals'

export const name = 'principals-remote-access'

export const inject = ['principals', 'remoteAccess']

/** Reason a refused call reports when the decision is `require_approval`; approval flows are not implemented here. */
export const APPROVAL_REQUIRED = 'approval-required'

/** Reason a refused call reports when the principal is not a listed user. */
export const UNKNOWN_PRINCIPAL = 'unknown-principal'

/** Configuration of the bridge. */
export interface Config {
  /**
   * Endpoints (`<namespace>/<method>`) and events (`event:<name>`) governed by principals decisions, each at
   * most 256 characters. Only these actions are granted to users, and only on the global resource.
   */
  governedActions: string[]
}

export const Config: z<Config> = z.object({
  governedActions: z.array(z.string().pattern(/^(?=.{1,256}$)(?:event:.+|[^:/]+\/[^:/]+)$/)).min(1).required(),
})

/**
 * Register the user-principal Remote access policy backed by `ctx.principals`.
 * @param ctx - owning plugin Context; `principals` and `remoteAccess` are injected.
 * @param config - the governed actions.
 */
export function apply(ctx: Context, config: Config): void {
  const role: RemoteAccessRole<'global'> = {
    name: 'principals',
    resource: 'global',
    actions: config.governedActions as RemoteAccessAction[],
  }
  const policy: RemoteAccessPolicy<UserPrincipal> = {
    bindings(principal): readonly RemoteAccessBinding[] {
      if (ctx.principals.actorOf(principal) === undefined) return []
      return [{
        role,
        resource: { kind: 'global' },
        condition: ({ action }) => {
          const decision = ctx.principals.authorize(principal, 'execute', { kind: 'endpoint', id: action })
          if (decision.effect === 'allow') return { kind: 'allow' }
          return { kind: 'deny', reason: decision.effect === 'require_approval' ? APPROVAL_REQUIRED : decision.reason }
        },
      }]
    },
    explain(request: RemoteAccessRequest<UserPrincipal>): string | undefined {
      return ctx.principals.actorOf(request.principal) === undefined ? UNKNOWN_PRINCIPAL : undefined
    },
  }
  ctx.remoteAccess.registerPolicy('user', policy)
  ctx.on('principals/changed', () => { ctx.remoteAccess.invalidate() })
}
