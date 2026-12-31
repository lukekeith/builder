import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TAU, scale, under, lane, bands } from './tunnel.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`)

test('the latest moment is at the centre edge and the earliest at the outer edge', () => {
  for (const k of [0, 1.4]) {
    const sc = scale({ max: 10, min: 4, k }, 20, 200)
    near(sc.r(10), 20)
    near(sc.r(4), 200)
    assert.ok(sc.r(9) < sc.r(8))
  }
})

test('a flat slice spaces its rings evenly; a tunnel widens them toward the viewer', () => {
  const flat = scale({ max: 6, min: 0, k: 0 }, 0, 60),
    deep = scale({ max: 6, min: 0, k: 1.4 }, 0, 60)
  near(flat.r(5) - flat.r(6), flat.r(0) - flat.r(1))
  assert.ok(deep.r(0) - deep.r(1) > deep.r(5) - deep.r(6))
})

test('a radius reads back as the moment it was drawn at', () => {
  for (const k of [0, 1.4]) {
    const sc = scale({ max: 10, min: 4, k }, 20, 200)
    for (const s of [4, 5.25, 7.5, 9.9]) near(sc.s(sc.r(s)), s)
  }
})

test('a point on the coil reads back as its turn, its moment and how far across the coil it is', () => {
  const sc = scale({ max: 10, min: 4, k: 0 }, 20, 200)
  // a quarter of the way round turn 7, a fifth of the way across the coil's thickness
  const u = under(TAU / 4, sc.r(7.25 + 0.2), sc, 24)
  assert.equal(u.n, 7)
  near(u.f, 0.2)
  near(u.t, 7.25 * 24)
})

test('the coil has no step at the top: the end of one turn is the start of the next', () => {
  const sc = scale({ max: 10, min: 4, k: 1.3 }, 20, 200)
  const end = under(TAU - 1e-7, sc.r(7 + 1 - 1e-7 / TAU + 0.5), sc, 1),
    start = under(1e-7, sc.r(8 + 1e-7 / TAU + 0.5), sc, 1)
  assert.equal(end.n, 7)
  assert.equal(start.n, 8)
  assert.ok(Math.abs(end.t - start.t) < 1e-6 && Math.abs(end.f - start.f) < 1e-6)
})

test('lanes share a ring’s thickness and stay inside it', () => {
  near(lane(0, 1).mid, 0.5)
  const a = lane(0, 2),
    b = lane(1, 2)
  near(a.mid + a.half, b.mid - b.half)
  assert.ok(a.mid - a.half > 0 && b.mid + b.half < 1)
})

test('work out at the same time gets a band each; a later unit reuses a freed band', () => {
  const u = [
    { a: 0, b: 5 },
    { a: 1, b: 3 },
    { a: 4, b: 6 },
  ]
  assert.equal(bands(u), 2)
  assert.deepEqual(
    u.map((x) => x.band),
    [0, 1, 1],
  )
  assert.equal(bands([]), 1)
})

test('a unit that starts as another ends sits beside it, not end to end with it', () => {
  const u = [
    { a: 0, b: 2 },
    { a: 2, b: 4 },
    { a: 4.5, b: 6 },
    { a: 9, b: 10 },
  ]
  assert.equal(bands(u, 1), 2)
  assert.deepEqual(
    u.map((x) => x.band),
    [0, 1, 0, 0],
  )
  assert.equal(bands(u), 1) // with no rest asked for, they follow each other on one band
})
