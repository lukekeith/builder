import test from 'node:test'
import assert from 'node:assert/strict'
import { field, judge, MEASURES, measured, nOf, placeOf, runsOf, sOf, split, xOf, yOf } from './density.js'

const MIN = 60000,
  T = Date.parse('2026-12-01T10:00:00Z')
const unit = (id, a, b, bins, o = {}) => ({
  id,
  p: 0,
  k: 'agent',
  role: 'review',
  what: 'Look it over',
  feature: null,
  title: null,
  model: 'haiku-5-5',
  a: T + a * MIN,
  b: T + b * MIN,
  n: bins.reduce((s, v, i) => s + (i % 2 ? v : 0), 0),
  bins,
  ...o,
})
const work = (...units) => ({ bin: 30000, units })

test('an agent is one run however often it paused, a session one for each spell', () => {
  const runs = runsOf(
    work(
      unit('a', 0, 2, [0, 3]),
      unit('a', 60, 63, [0, 4]),
      unit('s', 0, 5, [0, 1], { k: 'session', role: null, last: T + MIN }),
      unit('s', 60, 65, [0, 2, 3, 1], { k: 'session', role: null }),
      unit('none', 0, 5, []),
    ),
  )
  assert.deepEqual(
    runs.map((r) => [r.id, r.s, r.n, r.kind]),
    [
      ['a', 300, 7, 'reviewing'],
      ['s', 60, 1, 'at the keyboard'], // to its last call
      ['s', 120, 3, 'at the keyboard'], // that call is not on record: to the end of the half minute it was in
    ],
  )
})
test('one taken up again days later is another run', () => {
  const runs = runsOf(work(unit('a', 0, 2, [0, 3]), unit('a', 100, 101, [0, 1]), unit('a', 9000, 9003, [0, 4])))
  assert.deepEqual(
    runs.map((r) => [r.s, r.n, r.latest]),
    [
      [180, 4, false],
      [180, 4, true],
    ],
  )
  // between its spells it is at work still, and its time stands
  assert.deepEqual(
    split(runs, T + 50 * MIN).live.map((l) => [l.s, l.n]),
    [[120, 3]],
  )
})
test('of two stretches of a session that lie over each other, the latest is the one last heard of', () => {
  const s = { k: 'session', role: null },
    runs = runsOf(work(unit('s', 0, 30, [0, 9], s), unit('s', 5, 6, [0, 1], s), unit('s', 7, 7, [], s)))
  assert.deepEqual(
    split(runs, T + 31 * MIN, { alive: new Map([['s', T + 25 * MIN]]) }).live.map((l) => l.s),
    [31 * 60],
  )
})
test('a run of a feature is the fleet’s, one without is not', () => {
  const kinds = runsOf(
    work(
      unit('x', 0, 1, [0, 1], { k: 'run', role: null, feature: 'cart' }),
      unit('y', 0, 1, [0, 1], { k: 'run', role: null }),
    ),
  ).map((r) => r.kind)
  assert.deepEqual(kinds, ['fleet runs', 'headless runs'])
})
test('what is over and what is at work, at any moment', () => {
  const runs = runsOf(work(unit('a', 0, 4, [0, 2, 4, 6]), unit('b', 10, 12, [0, 5]), unit('c', 30, 31, [0, 1])))
  const at = (m, o) => split(runs, T + m * MIN, o)
  assert.deepEqual([at(3).past.length, at(3).live.map((l) => [l.run.id, l.s, l.n])], [0, [['a', 180, 8]]])
  assert.equal(at(1).live[0].n, 2)
  assert.deepEqual([at(20).past.map((r) => r.id), at(20).live.length], [['a', 'b'], 0])
  // at work now: its time runs on past what is on record, and it is not among the finished
  const now = at(33, { alive: new Map([['c', T + 30 * MIN]]) })
  assert.deepEqual([now.past.length, now.live.map((l) => [l.run.id, l.s])], [2, [['c', 180]]])
  // taken up again after a rest: what is on record is a spell that is over
  assert.equal(at(200, { alive: new Map([['c', T + 199 * MIN]]) }).live.length, 0)
  assert.equal(at(60 * 24 * 8, { days: 7 }).past.length, 0)
})
test('held to another figure: it goes to the spell it came in, and a run with none is counted apart', () => {
  const s = { k: 'session', role: null },
    runs = runsOf(
      work(
        unit('s', 0, 8, [0, 1, 15, 1], s),
        unit('s', 60, 65, [0, 2, 9, 1], s),
        unit('a', 0, 4, [0, 3]),
        unit('b', 0, 4, [0, 3]),
      ),
    ),
    bin = T / 600000,
    got = measured(runs, { step: 600000, runs: { s: [bin, 40, bin + 6, 7], a: [bin, 100], gone: [bin, 5] } })
  assert.deepEqual(
    got.map((r) => [r.id, r.n]).sort(),
    [
      ['a', 100],
      ['b', 0],
      ['s', 40],
      ['s', 7],
    ].sort(),
  )
  assert.equal(runs.find((r) => r.id === 'a').n, 3) // as they were
  const { past, none } = split(got, T + 120 * MIN)
  assert.deepEqual([past.length, none.map((r) => r.id)], [3, ['b']])
  // half way through, half of it
  assert.equal(split(got, T + 2 * MIN).live.find((l) => l.run.id === 'a').n, 50)
})
test('every measure has its ticks on its scale, and its place and back', () => {
  for (const [id, m] of Object.entries(MEASURES)) {
    for (const n of m.ticks) {
      assert.ok(yOf(n, m) > 0 && yOf(n, m) < 1, `${id} ${n}`)
      assert.ok(Math.abs(nOf(yOf(n, m), m) - n) < 1e-6 * n)
    }
    assert.ok(m.said(m.ticks[0]).length > 1)
  }
  assert.deepEqual(
    [MEASURES.spend.tick(0.03), MEASURES.spend.tick(3), MEASURES.tokens.said(9050)],
    ['3¢', '$3', '9.1k tokens'],
  )
})
test('a place and back', () => {
  for (const s of [10, 600, 7200]) assert.ok(Math.abs(sOf(xOf(s)) - s) < 1e-6 * s)
  for (const n of [1, 30, 400]) assert.ok(Math.abs(nOf(yOf(n)) - n) < 1e-6 * n)
  assert.deepEqual([xOf(0), xOf(1e9), yOf(0)], [0, 1, 0])
})
test('each line holds the share it says, and closes', () => {
  const points = Array.from({ length: 4000 }, (_, i) => {
    const r = Math.sqrt(-2 * Math.log((i + 0.5) / 4000)) * 0.1,
      a = i * 2.399963
    return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) }
  })
  const f = field(points)
  for (const q of [0.5, 0.95]) {
    const held = points.filter((p) => (f.share(p.x, p.y) ?? 1) <= q).length / points.length
    assert.ok(Math.abs(held - q) < 0.05, `${q}: ${held}`)
    const [ring] = f.rings(q)
    assert.ok(ring.length > 20)
    assert.ok(Math.hypot(ring[0][0] - ring.at(-1)[0], ring[0][1] - ring.at(-1)[1]) < 0.03)
  }
  assert.equal(f.share(0.05, 0.95), null)
  assert.deepEqual([field([]).share(0.5, 0.5), field([]).rings(0.5)], [null, []])
})
test('a run is held to its own kind, and one that has only begun is not unusual', () => {
  const past = Array.from({ length: 200 }, (_, i) => ({ kind: 'reviewing', s: 60 + (i % 40), n: 8 + (i % 5) }))
  const say = judge(past)
  assert.equal(say('reviewing', 75, 10).odd, false)
  assert.equal(say('reviewing', 6000, 300).odd, true)
  assert.equal(say('reviewing', 6000, 300).over, 1)
  assert.equal(say('reviewing', 7, 1).odd, false)
  assert.equal(say('building', 6000, 300), null)
  assert.equal(say('reviewing', 6000, 0).odd, false) // none of it yet
  assert.ok(placeOf(past[0], 3).y !== placeOf(past[0], 4).y)
})
