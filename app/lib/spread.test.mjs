import test from 'node:test'
import assert from 'node:assert/strict'
import { amount, heightAt, place, spread, SPREADS, STEPS } from './spread.js'
import { REST } from './bars.js'

const many = (n, kind, s, more = {}) =>
  Array.from({ length: n }, (_, i) => ({
    kind,
    p: 0,
    model: 'm',
    s: s * (0.8 + (0.4 * i) / n),
    n: 1 + (i % 3),
    ...more,
  }))
const top = (g) => amount(SPREADS['active-time'], g.curve.indexOf(Math.max(...g.curve)) / STEPS)
const area = (g) => g.curve.reduce((a, b) => a + b, 0)
const how = { by: 'work', measure: 'active-time' }

test('a hump stands where its runs are, and its area is how many there are', () => {
  const { list, sum } = spread([...many(300, 'building', 600), ...many(100, 'reviewing', 40)], how)
  assert.deepEqual(
    list.map((g) => [g.name, g.n, g.share]),
    [
      ['building', 300, 0.75],
      ['reviewing', 100, 0.25],
    ],
  )
  assert.equal(sum, 400)
  assert.ok(Math.abs(top(list[0]) - 600) < 90 && Math.abs(top(list[1]) - 40) < 6)
  assert.ok(Math.abs(area(list[0]) / area(list[1]) - 3) < 0.05)
  assert.equal(Math.max(...list.flatMap((g) => [...g.curve])), 1)
})
test('drawn alike, each has the same area', () => {
  const { list } = spread([...many(300, 'building', 600), ...many(100, 'reviewing', 40)], { ...how, size: 'alike' })
  assert.ok(Math.abs(area(list[0]) / area(list[1]) - 1) < 0.02)
})
test('runs that go two ways have two bumps', () => {
  const g = spread([...many(100, 'reviewing', 20), ...many(100, 'reviewing', 2000)], how).list[0],
    m = SPREADS['active-time']
  assert.ok(heightAt(g, place(m, 200)) < 0.1 * heightAt(g, place(m, 20)))
  assert.ok(heightAt(g, place(m, 2000)) > 0.5)
})
test('what is past the most, has no name or has too few is one hump, the last', () => {
  const runs = [
    ...many(90, 'a', 60),
    ...many(80, 'b', 60),
    ...many(70, 'c', 60),
    ...many(5, 'd', 60),
    ...many(9, 'other', 60),
  ]
  assert.deepEqual(
    spread(runs, { ...how, most: 2 }).list.map((g) => [g.key, g.n]),
    [
      ['a', 90],
      ['b', 80],
      [REST, 84],
    ],
  )
  assert.equal(spread(runs, { ...how, most: 6 }).sum, 254)
  assert.deepEqual(spread([], how), { list: [], sum: 0, high: 0 })
})
test('what is slow is said of those with enough runs', () => {
  const { list } = spread([...many(100, 'a', 100), ...many(20, 'b', 100)], how)
  assert.ok(list[0].late > list[0].to && list[0].to > list[0].usual && list[0].usual > list[0].from)
  assert.equal(list[1].late, null)
  assert.equal(list[0].over(1), 0)
  assert.equal(list[0].over(1e6), 1)
})
test('a place along the bottom is an amount, and back', () => {
  for (const m of Object.values(SPREADS))
    for (const t of m.ticks) assert.ok(Math.abs(amount(m, place(m, t)) / t - 1) < 1e-9)
})
