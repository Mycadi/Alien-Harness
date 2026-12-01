/**
 * Append-only record of install decisions.
 * @module @deepseek-ai/dsh-package-signing/audit
 */

import { appendFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { PackageSigningError } from './error.ts'

/** One install decision. */
export interface AuditEvent {
  /** ISO 8601 time of the decision. */
  at: string
  /** The installed package's name. */
  name: string
  /** The installed package's manifest version, or null when it declares none. */
  version: string | null
  /** The spec the caller asked to install. */
  spec: string
  /** The content digest of the installed tree, or null when it could not be computed. */
  treeDigest: string | null
  /** Whether the package was admitted. */
  outcome: 'admitted' | 'refused'
  /** The publisher the signed catalog names for this content, or null when it does not list it. */
  publisher: string | null
  /** Why the package was refused or why a check could not run; absent when nothing needs saying. */
  note?: string
}

/** Appends one JSON object per line to a file, one write at a time. */
export class AuditLog {
  private tail: Promise<unknown> = Promise.resolve()

  /**
   * @param path - the log file; created on the first write, never rewritten.
   */
  constructor(private readonly path: string) {}

  /**
   * Create the log's directory.
   * @throws PackageSigningError `PACKAGE_SIGNING_AUDIT` when the directory cannot be created.
   */
  async prepare(): Promise<void> {
    try { await mkdir(dirname(this.path), { recursive: true }) } catch {
      throw new PackageSigningError(`package audit directory ${JSON.stringify(dirname(this.path))} cannot be created`, 'PACKAGE_SIGNING_AUDIT')
    }
  }

  /**
   * Append one event; appends complete in call order.
   * @param event - the decision to record.
   * @throws PackageSigningError `PACKAGE_SIGNING_AUDIT` when the line could not be written; the event may be missing.
   */
  append(event: AuditEvent): Promise<void> {
    const write = this.tail.then(async () => {
      try { await appendFile(this.path, `${JSON.stringify(event)}\n`, { mode: 0o600 }) } catch {
        throw new PackageSigningError(`package audit ${JSON.stringify(this.path)} cannot be written`, 'PACKAGE_SIGNING_AUDIT')
      }
    })
    this.tail = write.catch(() => undefined)
    return write
  }
}
