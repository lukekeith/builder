import test from 'node:test'
import assert from 'node:assert/strict'
import * as B from './testboard.js'

const MIN = 60000
const run = (id, step = 'queued', o = {}) => ({ id, step, projectId: 'p', feature: id, kind: 'commit', since: 0, result: null, ...o }) // prettier-ignore

test('a new one is at the end, under the others; when one goes, those after it move up', () => {
  const b = B.board(),
    o = { arrange: 'stack' },
    order = () => b.piles[0].flat().join('')
  B.seat(b, [run('a'), run('b'), run('c')], o)
  B.seat(b, [run('a'), run('b'), run('c'), run('d')], o)
  assert.equal(order(), 'abcd')
  assert.deepEqual(B.seat(b, [run('a'), run('b', 'checks'), run('c'), run('d'), run('e')], o), ['b', 'e'])
  assert.equal(order(), 'acde')
  assert.deepEqual(B.placeOf(b, 'e'), { row: 3, col: 0, slot: 0, of: 1 })
  assert.deepEqual(B.seat(b, [run('c'), run('e')], o), [], 'none of them changed its column')
  assert.equal(order(), 'ce')
})
test('none, one, or dozens in one column: each has a place of its own, inside its column', () => {
  for (const n of [0, 1, 7, 24, 90]) {
    const b = B.board(),
      h = 480
    B.seat(
      b,
      Array.from({ length: n }, (_, i) => run(`r${i}`, 'suites')),
      { w: 1100, h },
    )
    const f = B.fit(b, { w: 1100, h }),
      at = [...b.row.keys()].map((id) => {
        const p = B.placeOf(b, id)
        const { x, y } = f.at(p)
        return [x, y]
      })
    assert.equal(new Set(at.map(String)).size, n)
    for (const [i, [x, y]] of at.entries()) {
      assert.ok(x - f.d / 2 >= 3 * f.cw && x + f.d / 2 <= 4 * f.cw && y - f.d / 2 >= 0 && y + f.d / 2 <= h, `${n}: ${x} ${y}`) // prettier-ignore
      for (const [x2, y2] of at.slice(i + 1)) assert.ok(Math.hypot(x - x2, y - y2) >= f.d - 0.01, `${n} overlap`)
    }
    assert.ok(f.d >= 10, `${n}: ${f.d}`)
  }
})
test('room is made at once, and taken back only when half would do', () => {
  const b = B.board(),
    many = Array.from({ length: 20 }, (_, i) => run(`r${i}`)),
    size = (n) => {
      B.seat(b, many.slice(0, n))
      return B.fit(b, { w: 1120, h: 480 }).d
    }
  const few = size(4),
    lots = size(20)
  assert.ok(lots < few)
  assert.equal(size(13), lots)
  assert.equal(size(4), few)
})
test('in a narrow panel the steps of testing are one column', () => {
  const b = B.board()
  B.seat(b, [run('a', 'checks')])
  B.seat(b, [run('a', 'checks')], { narrow: true })
  assert.equal(B.placeOf(b, 'a').col, 1)
  assert.deepEqual(B.seat(b, [run('a', 'suites')], { narrow: true }), [], 'it does not travel inside it')
  assert.deepEqual(B.seat(b, [run('a', 'result')], { narrow: true }), ['a'])
})
test('when one that is over leaves', () => {
  const now = 1e9,
    over = (id, result, ago, o) => run(id, 'result', { result, since: now - ago * MIN, ...o }),
    ids = (runs, o) => B.shown(runs, { now, ...o }).map((r) => r.id).join() // prettier-ignore
  assert.equal(ids([over('a', 'green', 9), over('b', 'green', 11), over('c', 'red', 60), over('d', 'red', 121)]), 'a,c')
  assert.equal(ids([over('a', 'green', 9)], { green: 5 }), '')
  // the next run of its branch is over: what was red is known no longer
  assert.equal(ids([over('a', 'red', 9, { feature: 'x' }), over('b', 'green', 1, { feature: 'x' })]), 'b')
  assert.equal(ids([over('a', 'red', 9, { feature: 'x' }), run('b', 'checks', { feature: 'x' })]), 'a,b')
  assert.equal(ids([run('a'), run('b', 'checks', { projectId: 'q' })], { project: 'q' }), 'b')
  assert.equal(ids([run('a'), run('b', 'checks', { kind: 'merge' })], { commits: false }), 'b')
})

/** a board with its globs at rest, and what happens to them */
function scene(runs, o = {}) {
  const b = B.board(),
    size = { w: 1120, h: 480, ...o },
    globs = new Map()
  B.seat(b, runs, size)
  let f = B.fit(b, size)
  for (const id of b.row.keys()) globs.set(id, B.start(B.restOf(b, id, f)))
  return {
    b,
    globs,
    get f() {
      return f
    },
    to(next) {
      B.seat(b, next, size)
      f = B.fit(b, size)
    },
    /** frames of a sixtieth of a second, each as the globs were after it */
    play(secs, each = () => {}) {
      let t = 0
      while (t < secs) {
        const going = B.step(b, globs, f, 1 / 60)
        t += 1 / 60
        each(t)
        if (!going) break
      }
      return t
    },
  }
}
test('it goes across, always at the same height, and is there within a second', () => {
  for (const [from, to] of [
    ['queued', 'preparing'],
    ['judging', 'suites'],
    ['queued', 'result'],
  ]) {
    const s = scene([run('a', from)]),
      at = s.globs.get('a'),
      was = { ...at }
    s.to([run('a', to)])
    const took = s.play(3, () => assert.deepEqual([at.y, at.d], [was.y, was.d]))
    assert.ok(took > 0.2 && took < 1, `${took}s`)
    assert.equal(at.x, B.restOf(s.b, 'a', s.f).x)
  }
})
test('told of another step on the way, it turns to it from where it is: one journey, however many steps', () => {
  const s = scene([run('a')]),
    at = s.globs.get('a')
  s.to([run('a', 'preparing')])
  s.play(0.1)
  for (const step of ['checks', 'suites', 'judging']) s.to([run('a', step)])
  const was = at.x
  B.step(s.b, s.globs, s.f, 1 / 60)
  assert.ok(Math.abs(at.x - was) < 80, 'no jump')
  assert.ok(s.play(3) < 1.1)
  assert.equal(at.x, B.restOf(s.b, 'a', s.f).x)
})
test('it pushes what is in its way to the right, when it gets there, and they stay solid', () => {
  const o = { h: 30 }, // one row
    s = scene([run('a', 'checks'), run('b', 'checks'), run('c')], o),
    [first, second] = s.b.piles[2][0],
    at = (id) => s.globs.get(id),
    x = [at(first).x, at(second).x],
    gap = s.f.gap
  s.to([run('a', 'checks'), run('b', 'checks'), run('c', 'checks')])
  B.step(s.b, s.globs, s.f, 1 / 60)
  assert.ok(Math.abs(at(first).x - x[0]) < gap / 4 && Math.abs(at(second).x - x[1]) < gap / 4, 'not touched yet')
  let least = Infinity
  s.play(3, () => {
    if (at('c').x > x[0] - gap / 2) least = Math.min(least, at(second).x - at(first).x)
    assert.ok(at(first).x >= at('c').x, 'never past it')
  })
  assert.ok(least > gap * 0.75, `${least} of ${gap}`)
  const ends = [at('c'), at(first), at(second)].map((g) => g.x)
  assert.ok(ends[0] < ends[1] && ends[1] < ends[2])
  assert.equal(ends[0], s.f.x(2, 0))
  // it goes on, and they close up
  s.to([run('a', 'checks'), run('b', 'checks'), run('c', 'suites')])
  s.play(3)
  assert.equal(at(first).x, s.f.x(2, 0))
})
test('dozens, moved at random while they are moving: at rest none is on another, and each is in its column', () => {
  let seed = 11
  const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n,
    ids = Array.from({ length: 48 }, (_, i) => `r${i}`),
    at = new Map(ids.map((id) => [id, 'queued'])),
    runs = () => ids.map((id) => run(id, at.get(id))),
    s = scene(runs())
  for (let k = 0; k < 120; k++) {
    at.set(ids[rnd(48)], B.STEPS[rnd(7)])
    s.to(runs())
    s.play(0.05)
    for (const g of s.globs.values()) assert.ok([g.x, g.y, g.d].every(Number.isFinite))
  }
  assert.ok(s.play(5) < 3)
  const all = [...s.globs].map(([id, g]) => ({ ...g, col: s.b.col.get(id) }))
  for (const [i, g] of all.entries()) {
    assert.ok(g.x - g.d / 2 >= g.col * s.f.cw && g.x + g.d / 2 <= (g.col + 1) * s.f.cw)
    for (const h of all.slice(i + 1)) assert.ok(Math.hypot(g.x - h.x, g.y - h.y) >= g.d - 0.01)
  }
})
test('with motion off, or after a long sleep, it is there at once', () => {
  for (const [dt, still] of [
    [1 / 60, true],
    [30, false],
  ]) {
    const s = scene([run('a')])
    s.to([run('a', 'suites')])
    assert.equal(B.step(s.b, s.globs, s.f, dt, still), false)
    assert.equal(s.globs.get('a').x, s.f.x(3, 0))
  }
})
test('the time at each step, and what is late', () => {
  const path = [['queued', 0], ['checks', 10], ['judging', 25], ['checks', 30], ['suites', 60]].map(([step, at]) => ({ step, at })) // prettier-ignore
  assert.deepEqual(B.spent(path), [
    { step: 'queued', ms: 10, times: 1 },
    { step: 'checks', ms: 45, times: 2 },
    { step: 'judging', ms: 5, times: 1 },
  ])
  assert.equal(B.late({ command: { at: 0, limit: 15 * MIN } }, 10.1 * MIN), true)
  assert.equal(B.late({ command: { at: 0, limit: 15 * MIN } }, 9 * MIN), false)
  assert.equal(B.late({ command: { at: 0, limit: null } }, 1e9), false)
  assert.deepEqual([0, 247000, 3847000].map(B.ticking), ['0:00', '4:07', '1:04:07'])
})
