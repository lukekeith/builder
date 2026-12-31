import test from 'node:test'
import assert from 'node:assert/strict'
import { amount, place, spread, SPREADS } from './spread.js'

const many = (n, kind, s) =>
  Array.from({ length: n }, (_, i) => ({ kind, p: 0, model: 'm', s: s * (0.8 + (0.4 * i) / n), n: 1 + (i % 3) }))
const how = { by: 'work', measure: 'active-time' }

test('each kind has what is usual, and how much there is of it', () => {
  const { list, sum } = spread([...many(100, 'reviewing', 40), ...many(300, 'building', 600)], how)
  assert.deepEqual(
    list.map((g) => [g.name, g.n, g.share, Math.round(g.usual)]),
    [
      ['building', 300, 0.75, 600],
      ['reviewing', 100, 0.25, 40],
    ],
  )
  assert.equal(sum, 400)
})
test('what is past the most, has no kind or too few runs is not among them, and is counted', () => {
  const runs = [
    ...many(90, 'a', 60),
    ...many(80, 'b', 60),
    ...many(70, 'c', 60),
    ...many(5, 'd', 60),
    ...many(30, 'other', 60),
  ]
  const got = (most) => {
    const { list, others } = spread(runs, { ...how, most })
    return [list.map((g) => g.key).join(''), others]
  }
  assert.deepEqual(got(2), ['ab', 105])
  assert.deepEqual(got(6), ['abc', 35])
  assert.deepEqual(spread([], how), { list: [], sum: 0, others: 0 })
})
test('what is slow is said of those with enough runs', () => {
  const { list } = spread([...many(100, 'a', 100), ...many(20, 'b', 100)], how)
  assert.ok(list[0].late > list[0].to && list[0].to > list[0].usual && list[0].usual > list[0].from)
  assert.equal(list[1].late, null)
  assert.equal(list[0].over(1), 0)
  assert.equal(list[0].over(1e6), 1)
})
test('a place along the scale is an amount, and back', () => {
  for (const m of Object.values(SPREADS))
    for (const t of m.ticks) assert.ok(Math.abs(amount(m, place(m, t)) / t - 1) < 1e-9)
})
test('those asked for first are among them, and the order is still by how many', () => {
  const runs = [...many(90, 'a', 60), ...many(80, 'b', 60), ...many(70, 'c', 60)]
  const keys = (first) => spread(runs, { ...how, most: 2, first: new Set(first) }).list.map((g) => g.key)
  assert.deepEqual(keys([]), ['a', 'b'])
  assert.deepEqual(keys(['c']), ['a', 'c'])
  assert.deepEqual(keys(['c', 'b', 'nothing']), ['b', 'c'])
})
