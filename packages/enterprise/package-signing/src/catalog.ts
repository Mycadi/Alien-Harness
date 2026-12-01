/**
 * Signed catalog of approved package content.
 * @module @deepseek-ai/dsh-package-signing/catalog
 */

import { createPublicKey, sign, verify, type KeyObject } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import z from 'zod'
import { PackageSigningError } from './error.ts'

/** Largest catalog file that is read; a larger file is refused. */
const MAX_CATALOG_BYTES = 1024 * 1024

const entrySchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  treeDigest: z.string().regex(/^sha256-[a-f0-9]{64}$/),
  publisher: z.string().min(1),
}).strict()

const statementSchema = z.object({
  keyId: z.string().min(1),
  issuedAt: z.string().refine(value => Number.isFinite(Date.parse(value))),
  entries: z.array(entrySchema),
}).strict()

const catalogSchema = z.object({
  statement: statementSchema,
  signature: z.string().min(1),
}).strict()

/** One approved package version. */
export type CatalogEntry = z.infer<typeof entrySchema>

/** The signed part of a catalog. */
export type CatalogStatement = z.infer<typeof statementSchema>

/** A catalog file: a statement and the base64 Ed25519 signature over its canonical JSON. */
export type SignedCatalog = z.infer<typeof catalogSchema>

/**
 * Serialize a value as JSON with object keys sorted at every depth, so equal data always yields equal bytes.
 * @param value - JSON-compatible data.
 * @returns the canonical JSON text.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * Sign a catalog statement.
 * @param statement - the entries to approve and the id of the key that signs them.
 * @param privateKeyPem - the Ed25519 private key in PEM form; keep it off the deployment host.
 * @returns the catalog to write to the file the plugin's `catalogPath` names.
 */
export function signCatalog(statement: CatalogStatement, privateKeyPem: string): SignedCatalog {
  return { statement, signature: sign(null, Buffer.from(canonicalJson(statement)), privateKeyPem).toString('base64') }
}

function publicKey(pem: string): KeyObject | undefined {
  try { return createPublicKey(pem) } catch { return undefined }
}

/**
 * Parse operator-supplied public keys.
 * @param pems - Ed25519 public keys in PEM form, by key id.
 * @returns the parsed keys by key id.
 * @throws PackageSigningError `PACKAGE_SIGNING_INVALID_CONFIG` for a key that is not an Ed25519 public key.
 */
export function parseKeys(pems: Readonly<Record<string, string>>): Map<string, KeyObject> {
  const keys = new Map<string, KeyObject>()
  for (const [id, pem] of Object.entries(pems)) {
    const key = publicKey(pem)
    if (key?.asymmetricKeyType !== 'ed25519') {
      throw new PackageSigningError(`package signing key ${JSON.stringify(id)} is not an Ed25519 public key`, 'PACKAGE_SIGNING_INVALID_CONFIG')
    }
    keys.set(id, key)
  }
  return keys
}

function parseCatalog(text: string): SignedCatalog | undefined {
  try { return catalogSchema.parse(JSON.parse(text)) } catch { return undefined }
}

/**
 * Read a catalog file and check its signature against the configured keys.
 * @param path - the catalog file.
 * @param keys - the trusted public keys by key id; a key id the file names but this map lacks is refused.
 * @returns the entries of the verified statement.
 * @throws PackageSigningError `PACKAGE_SIGNING_CATALOG` when the file is unreadable, too large, malformed,
 *   signed by an unknown key, or its signature does not match.
 */
export async function readCatalog(path: string, keys: ReadonlyMap<string, KeyObject>): Promise<readonly CatalogEntry[]> {
  const fail = (reason: string): PackageSigningError => new PackageSigningError(`package catalog ${reason}`, 'PACKAGE_SIGNING_CATALOG')
  let text: string
  try {
    if ((await stat(path)).size > MAX_CATALOG_BYTES) throw fail('is larger than 1 MiB')
    text = await readFile(path, 'utf8')
  } catch (error) {
    if (error instanceof PackageSigningError) throw error
    throw fail('cannot be read')
  }
  const parsed = parseCatalog(text)
  if (parsed === undefined) throw fail('is not a valid signed catalog')
  const key = keys.get(parsed.statement.keyId)
  if (key === undefined) throw fail(`names the unknown key ${JSON.stringify(parsed.statement.keyId)}`)
  if (!verify(null, Buffer.from(canonicalJson(parsed.statement)), key, Buffer.from(parsed.signature, 'base64'))) throw fail('signature does not match')
  return parsed.statement.entries
}
