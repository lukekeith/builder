import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lanes, fold } from './lanes.js'

const bar = (x0, x1, want = 50) => ({ x0, x1, want })

test('bars whose words would run into each other go on lanes of their own', () => {
  const { count, items } = lanes([bar(0, 10), bar(20, 30), bar(60, 70)], 4)
  assert.equal(count, 2)
  assert.deepEqual(
    items.map((b) => [b.lane, b.room]),
    [
      [0, 50],
      [1, 50],
      [0, 50],
    ],
  )
})
test('with no lane left, the words in the way are cut short at the next bar', () => {
  const { count, items } = lanes([bar(0, 10), bar(20, 30), bar(40, 50)], 1)
  assert.equal(count, 1)
  assert.deepEqual(
    items.map((b) => b.room),
    [14, 14, 50],
  )
})
test('a bar is put where it covers no other, before where it covers only words', () => {
  const { items } = lanes([bar(0, 100, 20), bar(5, 10, 80), bar(30, 40)], 2)
  assert.equal(items[2].lane, 1)
})
test('marks too close to tell apart are one, and long ones never are', () => {
  const m = (x0, x1, how = '') => ({ x0, x1, a: x0, b: x1, line: 0, how })
  const out = fold([m(0, 2), m(1, 3, 'failed'), m(2, 40), m(50, 52)])
  assert.deepEqual(
    out.map((f) => [f.x0, f.x1, f.more, f.how]),
    [
      [0, 3, 1, 'failed'],
      [2, 40, 0, ''],
      [50, 52, 0, ''],
    ],
  )
})
