/**
 * Bounded inspection of untrusted JSON-shaped data.
 * @module @deepseek-ai/dsh-json-boundary/inspect
 */
import { hasPlainPrototype, type JsonValue } from '@deepseek-ai/dsh-util-values'

/** Largest `maxDepth` accepted, which keeps the recursive walk far from the engine stack limit. */
const MAX_DEPTH_CEILING = 256

/** Size and nesting limits for one inspection. */
export interface JsonDataLimits {
  /** Largest accepted UTF-8 size of the value serialized as JSON, in bytes. A non-negative safe integer. */
  maxBytes: number
  /** Deepest accepted nesting, where a top-level container is depth 0. An integer from 0 to 256. */
  maxDepth: number
}

/** Why a value was refused. */
export type JsonDataRejection =
  /** `maxBytes` or `maxDepth` is not an accepted limit. */
  | 'invalid-limit'
  /** Nesting is deeper than `maxDepth`. */
  | 'too-deep'
  /** The serialized size is over `maxBytes`. */
  | 'over-limit'
  /** The value contains a cycle. */
  | 'cycle'
  /** A number is NaN, infinite, or negative zero, which JSON cannot carry unchanged. */
  | 'lossy-number'
  /** A value is `undefined`, a bigint, a symbol, or a function. */
  | 'unsupported-type'
  /** A value is a `JSON.rawJSON` object. */
  | 'raw-json'
  /** An object or array is a class instance, built-in, or has a custom prototype. */
  | 'non-plain-object'
  /** An object or array has a symbol-keyed property. */
  | 'symbol-key'
  /** An array has holes or extra own properties. */
  | 'sparse-array'
  /** A property is a getter, setter, or non-enumerable. */
  | 'non-data-property'
  /** Reading the value threw, for example from a throwing Proxy trap. */
  | 'unreadable'

/** Outcome of {@link inspectJsonData}. */
export type JsonDataInspection =
  | { ok: true; bytes: number; value: JsonValue }
  | { ok: false; reason: JsonDataRejection }

/** Control-flow carrier that ends the walk with a reason. */
class Rejected extends Error {
  constructor(readonly reason: JsonDataRejection) {
    super(reason)
  }
}

const encoder = new TextEncoder()

function isRawJson(value: object): boolean {
  const { isRawJSON } = JSON as typeof JSON & { isRawJSON?: (candidate: unknown) => boolean }
  return isRawJSON?.(value) === true
}

/**
 * Validates a data-only snapshot of `value` without invoking getters or `toJSON`, and returns a detached
 * copy. The walk stops as soon as the size reaches `limits.maxBytes`, so an oversized value is not copied
 * whole. Never throws: every refusal is reported as a {@link JsonDataRejection}.
 * @param value - Untrusted value to inspect.
 * @param limits - Size and nesting limits.
 * @returns The detached copy with its exact serialized byte size, or the reason the value was refused.
 */
export function inspectJsonData(value: unknown, limits: JsonDataLimits): JsonDataInspection {
  const { maxBytes, maxDepth } = limits
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0
    || !Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > MAX_DEPTH_CEILING) {
    return { ok: false, reason: 'invalid-limit' }
  }

  const active = new Set<object>()
  // A lower bound of the serialized size, so an over-limit value stops the walk instead of being copied whole.
  let floor = 0
  const grow = (bytes: number): void => {
    floor += bytes
    if (floor > maxBytes) throw new Rejected('over-limit')
  }

  const walk = (current: unknown, depth: number): JsonValue => {
    if (current === null || typeof current === 'boolean') {
      grow(1)
      return current
    }
    if (typeof current === 'string') {
      grow(current.length + 2)
      return current
    }
    if (typeof current === 'number') {
      if (!Number.isFinite(current) || Object.is(current, -0)) throw new Rejected('lossy-number')
      grow(1)
      return current
    }
    if (typeof current !== 'object') throw new Rejected('unsupported-type')
    if (active.has(current)) throw new Rejected('cycle')
    if (isRawJson(current)) throw new Rejected('raw-json')
    if (!hasPlainPrototype(current)) throw new Rejected('non-plain-object')
    if (depth > maxDepth) throw new Rejected('too-deep')
    grow(2)

    const keys = Reflect.ownKeys(current)
    if (keys.some(key => typeof key === 'symbol')) throw new Rejected('symbol-key')
    active.add(current)
    try {
      if (Array.isArray(current)) {
        if (keys.length !== current.length + 1) throw new Rejected('sparse-array')
        const items: JsonValue[] = []
        for (let index = 0; index < current.length; index++) {
          const descriptor = Object.getOwnPropertyDescriptor(current, index)
          if (descriptor === undefined) throw new Rejected('sparse-array')
          if (!descriptor.enumerable || !('value' in descriptor)) throw new Rejected('non-data-property')
          items.push(walk(descriptor.value, depth + 1))
        }
        return items
      }
      const copy: { [key: string]: JsonValue } = {}
      for (const key of keys as string[]) {
        grow(key.length + 3)
        const descriptor = Object.getOwnPropertyDescriptor(current, key)
        if (descriptor === undefined || !descriptor.enumerable || !('value' in descriptor)) {
          throw new Rejected('non-data-property')
        }
        // defineProperty keeps a `__proto__` key an own data property instead of setting a prototype.
        Object.defineProperty(copy, key, {
          value: walk(descriptor.value, depth + 1),
          enumerable: true,
          writable: true,
          configurable: true,
        })
      }
      return copy
    } finally {
      active.delete(current)
    }
  }

  try {
    const snapshot = walk(value, 0)
    const bytes = encoder.encode(JSON.stringify(snapshot)).byteLength
    return bytes <= maxBytes ? { ok: true, bytes, value: snapshot } : { ok: false, reason: 'over-limit' }
  } catch (error) {
    return { ok: false, reason: error instanceof Rejected ? error.reason : 'unreadable' }
  }
}
