/**
 * Signature check for installed bundles. The plugin mounts a listener on `plugin-manager/admit-install`: it digests the
 * installed package, matches the digest against a signed catalog, records the decision in an append-only log, and, in
 * `enforce` mode, refuses content the catalog does not list.
 * @module @deepseek-ai/dsh-package-signing
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { PluginInstallAdmission } from '@deepseek-ai/dsh-plugin-manager'
import { AuditLog, type AuditEvent } from './audit.ts'
import { parseKeys, readCatalog, type CatalogEntry } from './catalog.ts'
import { treeDigest } from './digest.ts'
import { PackageSigningError } from './error.ts'

export { AuditLog } from './audit.ts'
export type { AuditEvent } from './audit.ts'
export { canonicalJson, parseKeys, readCatalog, signCatalog } from './catalog.ts'
export type { CatalogEntry, CatalogStatement, SignedCatalog } from './catalog.ts'
export { treeDigest } from './digest.ts'
export type { DigestLimits } from './digest.ts'
export { PackageSigningError } from './error.ts'
export type { PackageSigningErrorCode } from './error.ts'

export const name = 'package-signing'

/** How the plugin treats an installed package. */
export type Policy = 'record' | 'enforce'

/** Configuration of the signature check. */
export interface Config {
  /**
   * `enforce` refuses a package whose name, version, and content digest the signed catalog does not list.
   * `record` admits every package and only records what it saw.
   */
  policy: Policy
  /** Path of the signed catalog file. Required when `policy` is `enforce`; read again on every install. */
  catalogPath: string
  /** Trusted Ed25519 public keys in PEM form, by the key id a catalog names. Keys a downloaded package ships are never consulted. */
  keys: Record<string, string>
  /** Path of the append-only decision log, one JSON object per line. Empty records nothing. */
  auditPath: string
  /** Most files an installed package may hold before it is refused. */
  maxFiles: number
  /** Most bytes an installed package's files may hold before it is refused. */
  maxBytes: number
}

export const Config: z<Config> = z.object({
  policy: z.union([z.const('record'), z.const('enforce')]).default('enforce'),
  catalogPath: z.string().default(''),
  keys: z.dict(z.string()).default({}),
  auditPath: z.string().default(''),
  maxFiles: z.natural().min(1).default(20_000),
  maxBytes: z.natural().min(1).default(256 * 1024 * 1024),
})

/**
 * Refuse a configuration that could not be enforced as written.
 * @param config - the plugin configuration.
 * @throws PackageSigningError `PACKAGE_SIGNING_INVALID_CONFIG` when `enforce` has no catalog path or no keys.
 */
function validate(config: Config): void {
  if (config.policy === 'enforce' && config.catalogPath === '') {
    throw new PackageSigningError('package signing enforces a catalog but catalogPath is empty', 'PACKAGE_SIGNING_INVALID_CONFIG')
  }
  if (config.catalogPath !== '' && Object.keys(config.keys).length === 0) {
    throw new PackageSigningError('package signing reads a catalog but keys is empty', 'PACKAGE_SIGNING_INVALID_CONFIG')
  }
}

/**
 * Mount the install listener. The plugin reads the catalog once at load, so a missing or badly signed catalog stops the
 * plugin from loading.
 * @param ctx - owning plugin Context.
 * @param config - policy, catalog, keys, and audit log.
 * @throws PackageSigningError when the configuration cannot be enforced, a key is not an Ed25519 public key, the
 *   catalog does not verify, or the audit directory cannot be created.
 */
export async function apply(ctx: Context, config: Config): Promise<void> {
  validate(config)
  const keys = parseKeys(config.keys)
  if (config.catalogPath !== '') await readCatalog(config.catalogPath, keys)
  const log = config.auditPath === '' ? undefined : new AuditLog(config.auditPath)
  await log?.prepare()
  const limits = { maxFiles: config.maxFiles, maxBytes: config.maxBytes }

  const decide = async (install: PluginInstallAdmission): Promise<{ event: AuditEvent; refusal: string | undefined }> => {
    const event: AuditEvent = {
      at: new Date().toISOString(), name: install.name, version: install.version ?? null, spec: install.spec,
      treeDigest: null, outcome: 'admitted', publisher: null,
    }
    const problems: string[] = []
    try { event.treeDigest = await treeDigest(install.directory, limits) } catch (error) { problems.push(describe(error)) }
    let entries: readonly CatalogEntry[] = []
    if (config.catalogPath !== '') {
      try { entries = await readCatalog(config.catalogPath, keys) } catch (error) { problems.push(describe(error)) }
    }
    const listed = entries.find(entry => entry.name === install.name && entry.version === install.version)
    if (listed !== undefined && event.treeDigest !== null) {
      if (listed.treeDigest === event.treeDigest) event.publisher = listed.publisher
      else problems.push(`${install.name}@${install.version} differs from the content the catalog lists`)
    } else if (listed === undefined && config.catalogPath !== '' && problems.length === 0) {
      problems.push(`${install.name}@${install.version ?? 'unversioned'} is not in the catalog`)
    }
    const note = problems.join('; ')
    if (note !== '') event.note = note
    const refused = config.policy === 'enforce' && event.publisher === null
    if (refused) event.outcome = 'refused'
    return { event, refusal: refused ? note : undefined }
  }

  ctx.on('plugin-manager/admit-install', async (install: PluginInstallAdmission): Promise<string | undefined> => {
    const { event, refusal } = await decide(install)
    try { await log?.append(event) } catch (error) {
      if (refusal === undefined) return `the install could not be recorded: ${describe(error)}`
      ctx.logger.warn('Could not record a refused install', error)
    }
    return refusal
  })
}

/** Reads the message of an error thrown by the file-system, catalog, or log calls, which only throw `Error` instances. */
function describe(error: unknown): string {
  return (error as Error).message
}
