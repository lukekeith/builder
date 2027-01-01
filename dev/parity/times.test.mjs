import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { verdict } from './times.mjs'
import { roomsFor } from './trees.mjs'

test('the median decides, and a tenth is allowed', () => {
  assert.deepEqual(verdict([10, 10, 10, 90, 10], [11, 11, 11, 1, 11]), { was: 10, is: 11, ratio: 1.1, slower: false })
  assert.equal(verdict([10], [12]).slower, true)
})
test('the records that are timed never lie inside a worktree', () => {
  assert.equal(roomsFor('/src/builder', 'times'), join('/src/builder', '.builder', 'parity'))
  assert.doesNotMatch(roomsFor('/src/builder.fleet/x', 'times'), /\.fleet\//)
})
