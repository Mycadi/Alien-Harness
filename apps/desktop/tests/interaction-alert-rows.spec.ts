import { expect, it } from 'vitest'
import { parseInteractionAlertRows } from '../src/interaction-alert-rows.ts'

it('accepts known states, drops duplicate ids, and bounds the kept rows', () => {
  const rows = [
    { id: 'a', title: 'demo', state: 'waiting-input' },
    { id: 'b', title: 'build', state: 'needs-approval' },
    { id: 'a', title: 'demo again', state: 'failed' },
  ]
  expect(parseInteractionAlertRows(rows)).toEqual([
    { id: 'a', title: 'demo', state: 'waiting-input' },
    { id: 'b', title: 'build', state: 'needs-approval' },
  ])
  const many = Array.from({ length: 12 }, (_, index) => ({ id: String(index), title: '', state: 'completed' }))
  expect(parseInteractionAlertRows(many, 3)).toHaveLength(3)
})

it.each([
  [undefined], [null], ['rows'], [{}], [['a']],
  [[{ id: '', title: 'x', state: 'completed' }]],
  [[{ id: 'a'.repeat(201), title: 'x', state: 'completed' }]],
  [[{ id: 'a', title: 'x'.repeat(501), state: 'completed' }]],
  [[{ id: 'a', title: 'x', state: 'running' }]],
  [[{ id: 'a', title: 1, state: 'completed' }]],
  [[{ id: 'a', title: 'x' }]],
])('rejects a payload it cannot interpret: %s', (value) => {
  expect(parseInteractionAlertRows(value)).toBeUndefined()
})

it('rejects an oversized payload before reading any row', () => {
  const rows = Array.from({ length: 65 }, (_, index) => ({ id: String(index), title: '', state: 'completed' }))
  expect(parseInteractionAlertRows(rows)).toBeUndefined()
})
