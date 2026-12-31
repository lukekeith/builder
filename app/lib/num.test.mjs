import test from 'node:test'
import assert from 'node:assert/strict'
import { clamp, median, sum } from './num.js'

test('sum, clamp and median', () => {
  assert.equal(sum([1, 2, 3]), 6)
  assert.equal(sum([]), 0)
  assert.deepEqual([clamp(5, 0, 3), clamp(-1, 0, 3), clamp(2, 0, 3), clamp(2, 4, 3)], [3, 0, 2, 3])
  assert.deepEqual([median([3, 1, 2]), median([4, 1, 2, 3]), median([0, -2, 5]), median([])], [2, 3, 5, 0])
})
