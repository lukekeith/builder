import test from 'node:test'
import assert from 'node:assert/strict'
import { behind } from './titlebar.js'
test('how far behind now a panel is', () => {
  const S = 1000, M = 60 * S, H = 60 * M
  assert.deepEqual([2 * S, 59.7 * S, 12 * M, 3 * H + 5 * M, 52 * H].map(behind), ['2 s', '1 min', '12 min', '3 h 05 min', '2 d 4 h'])
})
