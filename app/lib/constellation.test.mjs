import test from 'node:test'
import assert from 'node:assert/strict'
import {
  amountBy,
  keyOf,
  ALONE,
  besideAt,
  KEPT,
  agentsOf,
  aheadOf,
  aliveAt,
  callsBy,
  seats,
  stopAt,
  usually,
} from './constellation.js'

const row = (id, parent, a, b, more) => ({
  id,
  parent,
  a,
  b,
  feature: 'gift-cards',
  role: 'implement',
  ev: [],
  ...more,
})
const closed = { name: 'gift-cards', runs: [{ a: 0, b: 1 }] },
  going = { name: 'gift-cards', runs: [{ a: 0, b: 1, open: true }] }

test('agents by one id under two runs are two, and an orchestrator is none', () => {
  const got = agentsOf(
    [
      row('r1', null, 0, 9, { role: 'orchestrator' }),
      row('0', 'r2', 5, 9),
      row('0', 'r1', 1, 4),
      row('1', 'r1', 2, 4, { feature: 'saved-carts' }),
    ],
    closed,
    99,
  )
  assert.deepEqual(
    got.map((x) => x.id),
    ['gift-cards/r1/0', 'gift-cards/r2/0'],
  )
})

test('what it is called, and its calls, without the thinking', () => {
  const [x, y] = agentsOf(
    [
      row('0', 'r', 1000, 9000, {
        what: 'implement · T12',
        ev: [3, 1, 0, 1, 0, 0, 2, 5, 0],
      }),
      row('1', 'r', 2000, 9000, { role: 'other', what: 'Draft the plan' }),
    ],
    closed,
    99,
  )
  assert.deepEqual([x.name, x.task, x.calls], ['implement T12', '12', [2000, 4000]])
  assert.equal(y.name, 'Draft the plan')
  assert.deepEqual(
    [1999, 2000, 4000].map((t) => callsBy(x, t)),
    [0, 1, 2],
  )
})

test('only a recent agent of a run that is going has no end', () => {
  const rows = [row('0', 'r', 0, 100000), row('1', 'r', 0, 900000)]
  assert.deepEqual(
    agentsOf(rows, going, 1000000).map((x) => x.b),
    [100000, Infinity],
  )
  assert.ok(agentsOf(rows, closed, 1000000).every((x) => x.b < Infinity))
  assert.ok(aliveAt({ a: 5, b: 9 }, 5) && !aliveAt({ a: 5, b: 9 }, 9))
})

test('it has stopped until a run begins again, and never once it merged', () => {
  const f = { name: 'gift-cards', a: 0, b: 100, runs: [{ a: 0 }, { a: 60 }] },
    stops = [
      { feature: 'gift-cards', at: 40, why: 'a ruling' },
      { feature: 'saved-carts', at: 41 },
    ]
  assert.equal(stopAt(f, stops, 39), null)
  assert.equal(stopAt(f, stops, 50).why, 'a ruling')
  assert.equal(stopAt(f, stops, 60), null)
  assert.equal(stopAt({ ...f, runs: [{ a: 0 }] }, stops, 100), null)
  assert.ok(stopAt({ ...f, runs: [{ a: 0 }], open: true }, stops, 200))
})

test('what is to come is known once it is planned, and is all between it and main', () => {
  const f = { planned: 20, size: { tasks: 5 } },
    sent = [
      { role: 'implement', task: '1', what: '' },
      { role: 'implement', task: '1', what: '' },
      { role: 'implement', task: '2', what: '' },
    ]
  assert.deepEqual(aheadOf(f, [], 0.1, 19), [])
  const roles = (l) => l.map((x) => x.role).join(' ')
  assert.equal(roles(aheadOf(f, sent, 0.4, 30)), 'implement implement implement review walk')
  assert.deepEqual(aheadOf(f, [...sent, { role: 'walk', what: '' }], 0.9, 30), [])
  assert.deepEqual(aheadOf({ planned: Infinity }, sent, 0.4, 30), [])
  for (const level of [0.16, 0.5, 0.75, 0.77, 0.95]) {
    const ps = [level, ...aheadOf(f, sent, level, 30).map((x) => x.p), 1]
    assert.ok(
      ps.every((p, i) => !i || p > ps[i - 1]),
      `in order at ${level}`,
    )
  }
})

test('dots too near one another go side by side, and stay where they were put', () => {
  const room = () => ({ gap: 20, most: 3 }),
    ps = [
      { side: 1, r: 100 },
      { side: 1, r: 100 },
      { side: -1, r: 100 },
      { side: 1, r: 95 },
      { side: 1, r: 80 },
    ],
    all = seats(ps, { room, near: 12 })
  assert.deepEqual(
    all.map((s) => s.n),
    [1, 2, 1, 3, 1],
  )
  assert.deepEqual(
    all.map((s) => s.from),
    [0, 1, 0, 0, 0],
  )
  assert.deepEqual(seats(ps.slice(0, 3), { room, near: 12 }), all.slice(0, 3))
})

test('with no place free it takes the one with most room, never one past the edge', () => {
  const got = seats(
    [100, 94, 88].map((r) => ({ side: 1, r })),
    { room: () => ({ gap: 9, most: 2 }), near: 14 },
  )
  assert.deepEqual(
    got.map((s) => s.n),
    [1, 2, 1],
  )
})

test('what is usual is said from three that had ended by then', () => {
  const xs = [10, 20, 90].map((b) => ({ role: 'review', a: 0, b }))
  assert.deepEqual(usually(xs, 50), {})
  assert.deepEqual(usually(xs, 90), { review: 20 })
})

test('an agent of a session starts beside it and moves out to the rim', () => {
  const at = [0, KEPT / 2, KEPT, 2 * KEPT].map((past) => besideAt(1000, 1000 + past))
  assert.deepEqual(at, [ALONE, ALONE / 2, 0, 0])
})

test('how much an agent had come to, out of bins of ten minutes', () => {
  const step = 600000,
    it = { a: 10.5 * step, b: 12.25 * step }, // half way into one bin, and a quarter into the last
    bins = [10, 4, 11, 10, 12, 2],
    at = [10.5, 10.75, 11, 11.5, 12.25, 20].map((t) => Math.round(amountBy(bins, step, it, t * step) * 100) / 100)
  assert.deepEqual(at, [0, 2, 4, 9, 16, 16])
  assert.equal(amountBy(undefined, step, it, 12 * step), 0)
})
test('an agent has one key, whichever feed it is out of', () => {
  const full = keyOf({ id: '0123456789ab/agent-77', parent: '0123456789ab' })
  assert.equal(keyOf({ id: '77', parent: '01234567' }), full)
  assert.notEqual(keyOf({ id: '0123456789ab', parent: null }), full)
  assert.equal(keyOf({ id: '0123456789ab', parent: null }), keyOf({ id: '01234567', parent: null }))
})
