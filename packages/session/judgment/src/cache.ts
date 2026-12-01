/**
 * Bounded in-memory cache of parsed judgment verdicts. Entries are keyed by a
 * hash of the use, question, and context, expire after a configured TTL, and
 * evict the least recently used entry when the capacity is reached.
 * @module @deepseek-ai/dsh-judgment/cache
 */

import type { JudgmentVerdict } from './types.ts'

/** One cached verdict and its expiration time. */
interface CacheEntry {
  readonly verdict: JudgmentVerdict
  readonly expiresAt: number
}

/** Least-recently-used verdict cache with per-entry TTL. */
export class JudgmentAnswerCache {
  private readonly entries = new Map<string, CacheEntry>()

  /**
   * @param maxEntries - maximum retained verdicts before least-recently-used eviction.
   * @param ttlMs - entry lifetime in milliseconds.
   * @param now - monotonic clock source.
   */
  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number,
    private readonly now: () => number,
  ) {}

  /**
   * Read one cached verdict, expiring it when its TTL has elapsed.
   * @param key - cache key.
   * @returns the verdict on a live hit, or `undefined` on a miss or an expired entry.
   */
  get(key: string): JudgmentVerdict | undefined {
    const entry = this.entries.get(key)
    if (entry === undefined) return undefined
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key)
      return undefined
    }
    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.verdict
  }

  /**
   * Store one verdict, evicting the least recently used entry when full.
   * @param key - cache key.
   * @param verdict - parsed verdict.
   */
  set(key: string, verdict: JudgmentVerdict): void {
    this.entries.delete(key)
    this.entries.set(key, { verdict, expiresAt: this.now() + this.ttlMs })
    while (this.entries.size > this.maxEntries) {
      for (const oldest of this.entries.keys()) {
        this.entries.delete(oldest)
        break
      }
    }
  }

  /** Drop every cached verdict. */
  clear(): void {
    this.entries.clear()
  }
}
