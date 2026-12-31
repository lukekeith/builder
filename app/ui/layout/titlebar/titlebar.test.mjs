import test from 'node:test'
import assert from 'node:assert/strict'
import { behind, fitBar } from './titlebar.js'
test('how far behind now a panel is', () => {
  const S = 1000,
    M = 60 * S,
    H = 60 * M
  assert.deepEqual([2 * S, 59.7 * S, 12 * M, 3 * H + 5 * M, 52 * H].map(behind), [
    '2 s',
    '1 min',
    '12 min',
    '3 h 05 min',
    '2 d 4 h',
  ])
})
test('a bar too narrow gives up a step at a time: words, Live, figures from the last, then the names', () => {
  const parts = {
      fixed: 200,
      live: [50, 20],
      stats: [
        [100, 60],
        [100, 60],
        [100, 60],
      ],
      more: 30,
    },
    at = (room) => {
      const f = fitBar(room, parts)
      return [f.short, f.small, f.shown, f.bare]
    }
  assert.deepEqual(at(550), [false, false, 3, false])
  assert.deepEqual(at(549), [true, false, 3, false])
  assert.deepEqual(at(429), [true, true, 3, false])
  assert.deepEqual(at(399), [true, true, 2, false]) // 200 + 20 + 120 + the +1 cell
  assert.deepEqual(at(369), [true, true, 1, false])
  assert.deepEqual(at(250), [true, true, 0, false])
  assert.deepEqual(at(249), [true, true, 0, true])
  assert.deepEqual(fitBar(100, { fixed: 90 }), { short: false, small: false, shown: 0, bare: false })
})
