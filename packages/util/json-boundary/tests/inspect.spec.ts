import { describe, expect, it } from 'vitest'
import { inspectJsonData, type JsonDataLimits } from '../src/index.ts'

const limits: JsonDataLimits = { maxBytes: 1024, maxDepth: 4 }

function reasonOf(value: unknown, use: JsonDataLimits = limits): string | undefined {
  const result = inspectJsonData(value, use)
  return result.ok ? undefined : result.reason
}

describe('inspectJsonData accepts data-only values', () => {
  it('returns a detached copy with the exact serialized size', () => {
    const input = { name: 'é', list: [1, true, null, { deep: 'x' }] }
    const result = inspectJsonData(input, limits)
    expect(result).toEqual({ ok: true, bytes: new TextEncoder().encode(JSON.stringify(input)).byteLength, value: input })
    if (result.ok) {
      expect(result.value).not.toBe(input)
      expect((result.value as { list: unknown[] }).list).not.toBe(input.list)
    }
  })

  it('accepts primitives, null-prototype objects, and values exactly at a limit', () => {
    expect(inspectJsonData('a', limits)).toEqual({ ok: true, bytes: 3, value: 'a' })
    expect(inspectJsonData(null, limits)).toEqual({ ok: true, bytes: 4, value: null })
    const bare = Object.assign(Object.create(null) as Record<string, unknown>, { a: 1 })
    expect(inspectJsonData(bare, limits)).toEqual({ ok: true, bytes: 7, value: { a: 1 } })
    expect(reasonOf([[[[]]]], { maxBytes: 100, maxDepth: 3 })).toBeUndefined()
    expect(inspectJsonData('ab', { maxBytes: 4, maxDepth: 0 }).ok).toBe(true)
  })

  it('keeps a __proto__ key as an own data property', () => {
    const result = inspectJsonData(JSON.parse('{"__proto__":{"polluted":true}}'), limits)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(Object.getPrototypeOf(result.value)).toBe(Object.prototype)
      expect(Object.keys(result.value as object)).toEqual(['__proto__'])
      expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
    }
  })
})

describe('inspectJsonData refuses hostile values', () => {
  it('refuses limits that are not accepted', () => {
    expect(reasonOf({}, { maxBytes: -1, maxDepth: 1 })).toBe('invalid-limit')
    expect(reasonOf({}, { maxBytes: 1.5, maxDepth: 1 })).toBe('invalid-limit')
    expect(reasonOf({}, { maxBytes: 10, maxDepth: -1 })).toBe('invalid-limit')
    expect(reasonOf({}, { maxBytes: 10, maxDepth: 0.5 })).toBe('invalid-limit')
    expect(reasonOf({}, { maxBytes: 10, maxDepth: 257 })).toBe('invalid-limit')
  })

  it('refuses nesting deeper than maxDepth', () => {
    expect(reasonOf([[[[[[]]]]]], limits)).toBe('too-deep')
    expect(reasonOf([[]], { maxBytes: 100, maxDepth: 0 })).toBe('too-deep')
  })

  it('stops at the byte limit before and after serialization', () => {
    expect(reasonOf('x'.repeat(2000))).toBe('over-limit')
    expect(reasonOf([1, 2, 3], { maxBytes: 4, maxDepth: 1 })).toBe('over-limit')
    expect(reasonOf({ longerKey: 1 }, { maxBytes: 8, maxDepth: 1 })).toBe('over-limit')
    // Escapes make the encoded size larger than the lower bound used while walking.
    expect(reasonOf('\n\n\n\n', { maxBytes: 7, maxDepth: 0 })).toBe('over-limit')
  })

  it('refuses cycles but accepts a shared non-cyclic child', () => {
    const loop: Record<string, unknown> = {}
    loop.self = loop
    expect(reasonOf(loop)).toBe('cycle')
    const shared = { n: 1 }
    expect(reasonOf([shared, shared])).toBeUndefined()
  })

  it('refuses numbers JSON cannot carry unchanged', () => {
    expect(reasonOf(Number.NaN)).toBe('lossy-number')
    expect(reasonOf([Number.POSITIVE_INFINITY])).toBe('lossy-number')
    expect(reasonOf(-0)).toBe('lossy-number')
  })

  it('refuses values with no JSON form', () => {
    expect(reasonOf(undefined)).toBe('unsupported-type')
    expect(reasonOf({ a: 1n })).toBe('unsupported-type')
    expect(reasonOf([() => 1])).toBe('unsupported-type')
    expect(reasonOf(Symbol('s'))).toBe('unsupported-type')
  })

  it('refuses JSON.rawJSON objects', () => {
    const rawJSON = (JSON as typeof JSON & { rawJSON?: (text: string) => object }).rawJSON
    expect(rawJSON, 'this Node version provides JSON.rawJSON').toBeTypeOf('function')
    expect(reasonOf({ n: rawJSON?.('1') })).toBe('raw-json')
  })

  it('refuses class instances, built-ins, and custom prototypes', () => {
    class Boxed { toJSON(): string { return 'leak' } }
    expect(reasonOf(new Boxed())).toBe('non-plain-object')
    expect(reasonOf(new Date(0))).toBe('non-plain-object')
    expect(reasonOf(new Map())).toBe('non-plain-object')
    expect(reasonOf(Object.create({ inherited: 1 }))).toBe('non-plain-object')
    class Sub extends Array {}
    expect(reasonOf(new Sub())).toBe('non-plain-object')
  })

  it('refuses symbol-keyed properties', () => {
    expect(reasonOf({ [Symbol('k')]: 1 })).toBe('symbol-key')
    const decorated: unknown[] = []
    Object.assign(decorated, { [Symbol('k')]: 1 })
    expect(reasonOf(decorated)).toBe('symbol-key')
  })

  it('refuses sparse and decorated arrays', () => {
    expect(reasonOf([1, , 3])).toBe('sparse-array')
    expect(reasonOf(Object.assign([1], { extra: true }))).toBe('sparse-array')
    // One hole and one extra key leave the key count equal to length + 1.
    const swapped = Object.assign([1, , 3], { extra: true })
    expect(reasonOf(swapped)).toBe('sparse-array')
  })

  it('refuses accessors without invoking them', () => {
    let reads = 0
    const withGetter = {
      get secret(): string {
        reads++
        return 'x'
      },
    }
    expect(reasonOf(withGetter)).toBe('non-data-property')
    const array: unknown[] = []
    Object.defineProperty(array, 0, { get: () => { reads++; return 1 }, enumerable: true })
    expect(reasonOf(array)).toBe('non-data-property')
    expect(reasonOf(Object.defineProperty({}, 'hidden', { value: 1, enumerable: false }))).toBe('non-data-property')
    const hiddenItem: unknown[] = []
    Object.defineProperty(hiddenItem, 0, { value: 1, enumerable: false })
    expect(reasonOf(hiddenItem)).toBe('non-data-property')
    expect(reads).toBe(0)
  })

  it('refuses a Proxy that lists a key it cannot describe', () => {
    const ghost = new Proxy({}, {
      ownKeys: () => ['ghost'],
      getOwnPropertyDescriptor: () => undefined,
    })
    expect(reasonOf(ghost)).toBe('non-data-property')
  })

  it('reports a throwing Proxy as unreadable', () => {
    const hostile = new Proxy({}, {
      ownKeys: () => {
        throw new Error('trap')
      },
    })
    expect(reasonOf(hostile)).toBe('unreadable')
  })
})
