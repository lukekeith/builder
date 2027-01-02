import test from 'node:test'
import assert from 'node:assert/strict'
import { bandsOf, rankFlow, spaced } from './rank-flow.js'
const row = (name, ...v) => ({ name, v }),
  near = (got, want) => {
    const round = (v) => (Array.isArray(v) ? v.map(round) : +v.toFixed(3))
    assert.deepEqual(round(got), want)
  }

test('one can climb from last to first and take the lead', () => {
  const input = [row('shop', 8, 3, 1), row('docs', 2, 5, 9), row('blog', 3, 1, 2)],
    flow = rankFlow(input)
  assert.equal(flow.leader.name, 'docs')
  assert.deepEqual(flow.mover.ranks, [3, 1, 1])
  assert.equal(flow.climb, 2)
  assert.equal(flow.changes, 1)
  assert.deepEqual(input[0].v, [8, 3, 1])
})
test('equal amounts share a place, and with nothing there is none', () => {
  const { list, changes, leader } = rankFlow([
      row('shop', 5, 2, 0, 1),
      row('docs', 2, 2, 0, 4),
      row('blog', 1, 1, 0, 0),
    ]),
    of = (name) => list.find((p) => p.name === name)
  assert.deepEqual(of('shop').slots, [0, 0, 0, 1])
  assert.deepEqual(of('shop').ranks, [1, 1, null, 2])
  assert.deepEqual(of('blog').ranks, [3, 3, null, null])
  assert.equal(leader.name, 'docs')
  assert.equal(changes, 1, 'the tie and the empty bar between are passed over')
  assert.equal(rankFlow([row('shop', 1), row('docs', 1)]).leader, null)
})
test('the largest in all are ranked, and the others are one', () => {
  const { list, count, rest, sums } = rankFlow(
    Array.from({ length: 8 }, (_, i) => row(String(i), i, 0)),
    5,
  )
  assert.equal(count, 7)
  assert.deepEqual(
    list.map((p) => p.name),
    ['7', '6', '5', '4', '3'],
  )
  assert.deepEqual(rest, [3, 0])
  assert.deepEqual(sums, [28, 0])
  assert.equal(rankFlow([row('shop', 3)]).rest, null)
  assert.equal(rankFlow([row('shop', 0)]).list.length, 0)
  assert.equal(rankFlow([]).leader, null)
})
test('bands are stacked from the bottom, the first on top, as high as they come to', () => {
  const flow = rankFlow([row('shop', 6, 1, 0), row('docs', 2, 3, 0), row('blog', 2, 0, 0)], 2)
  near(bandsOf(flow), [
    [
      [0, 0.6],
      [0.9, 1],
      [1, 1],
    ],
    [
      [0.6, 0.8],
      [0.6, 0.9],
      [1, 1],
    ],
    [
      [0.8, 1],
      [1, 1],
      [1, 1],
    ],
  ])
  near(bandsOf(flow, true)[1][1], [0, 0.75])
  assert.deepEqual(bandsOf(rankFlow([])), [])
})
test('names are moved as little as it takes to stand apart', () => {
  assert.deepEqual(spaced([10, 50, 90], 20, 0, 100), [10, 50, 90])
  assert.deepEqual(spaced([95, 96, 97], 20, 0, 100), [60, 80, 100])
  assert.deepEqual(spaced([0, 1, 50], 20, 5, 100), [5, 25, 50])
  assert.deepEqual(spaced([], 20, 0, 100), [])
})
