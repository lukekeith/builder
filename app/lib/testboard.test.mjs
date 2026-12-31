import test from 'node:test'
import assert from 'node:assert/strict'
import * as B from './testboard.js'

const MIN = 60000
const run = (id, step = 'queued', o = {}) => ({ id, step, projectId: 'p', feature: id, kind: 'commit', since: 0, result: null, ...o }) // prettier-ignore
const cells = (b) => Object.fromEntries([...b.cells].filter(([, c]) => c.length).map(([k, c]) => [k, c.join()]))

test('a run keeps its row through every step, back and forth', () => {
  const b = B.board()
  B.seat(b, [run('a'), run('b')])
  const row = B.placeOf(b, 'b').row
  for (const step of ['preparing', 'checks', 'judging', 'checks', 'suites', 'queued', 'tracing', 'result']) {
    assert.deepEqual(B.seat(b, [run('a'), run('b', step)]), ['b'])
    assert.deepEqual(B.placeOf(b, 'b'), { row, col: B.STEPS.indexOf(step), slot: 0, of: 1 })
  }
  assert.deepEqual(B.seat(b, [run('a'), run('b', 'result')]), [], 'nothing moved: nothing to draw')
})
test('the one that comes takes the first place on the left; those there move right, and close up when one goes', () => {
  const b = B.board(),
    one = { most: 1 }
  B.seat(b, [run('a', 'checks'), run('b'), run('c')], one)
  B.seat(b, [run('a', 'checks'), run('b', 'checks'), run('c')], one)
  assert.equal(cells(b)['0:2'], 'b,a')
  B.seat(b, [run('a', 'checks'), run('b', 'checks'), run('c', 'checks')], one)
  assert.equal(cells(b)['0:2'], 'c,b,a')
  B.seat(b, [run('a', 'checks'), run('b', 'suites'), run('c', 'checks')], one)
  assert.deepEqual(cells(b), { '0:2': 'c,a', '0:3': 'b' })
  // back from judging, it comes in on the left all the same
  B.seat(b, [run('a', 'judging'), run('b', 'suites'), run('c', 'checks')], one)
  B.seat(b, [run('a', 'checks'), run('b', 'suites'), run('c', 'checks')], one)
  assert.equal(cells(b)['0:2'], 'a,c')
})
test('none, one, or dozens in one column: each has a place of its own, inside its column', () => {
  for (const n of [0, 1, 7, 24, 90]) {
    const b = B.board(),
      h = 480
    B.seat(
      b,
      Array.from({ length: n }, (_, i) => run(`r${i}`, 'suites')),
      { most: B.mostRows(h) },
    )
    const f = B.fit(b, { w: 1100, h }),
      at = [...b.row.keys()].map((id) => {
        const p = B.placeOf(b, id)
        return [f.x(p.col, p.slot), f.y(p.row)]
      })
    assert.equal(new Set(at.map(String)).size, n)
    for (const [i, [x, y]] of at.entries()) {
      assert.ok(x - f.d / 2 >= 3 * f.cw && x + f.d / 2 <= 4 * f.cw && y - f.d / 2 >= 0 && y + f.d / 2 <= h, `${n}: ${x} ${y}`) // prettier-ignore
      for (const [x2, y2] of at.slice(i + 1)) assert.ok(Math.hypot(x - x2, y - y2) >= f.d - 0.01, `${n} overlap`)
    }
    assert.ok(f.d >= 10, `${n}: ${f.d}`)
  }
})
test('more rows come at once, and go only when half would do; no run changes rows for it', () => {
  const b = B.board(),
    many = Array.from({ length: 20 }, (_, i) => run(`r${i}`))
  B.seat(b, many, { most: 24 })
  assert.equal(b.rows, 20)
  const rows = new Map(b.row)
  B.seat(b, many.slice(0, 12), { most: 24 })
  assert.equal(b.rows, 20)
  B.seat(b, many.slice(0, 5), { most: 24 })
  assert.equal(b.rows, 8)
  for (const [id, row] of b.row) assert.equal(row, rows.get(id))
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
    size = { w: 1120, h: 480 },
    globs = new Map()
  B.seat(b, runs, o)
  let f = B.fit(b, size)
  for (const id of b.row.keys()) globs.set(id, B.start(B.restOf(b, id, f)))
  return {
    b,
    globs,
    get f() {
      return f
    },
    to(next) {
      const moved = B.seat(b, next, o)
      f = B.fit(b, size)
      for (const id of moved) B.go(globs.get(id))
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
test('it stretches across, front first, and is a circle again within a second, never leaving its row', () => {
  for (const [from, to] of [
    ['queued', 'preparing'],
    ['judging', 'suites'],
    ['queued', 'result'],
  ]) {
    const s = scene([run('a', from)]),
      at = s.globs.get('a'),
      was = { ...at }
    s.to([run('a', to)])
    const end = B.restOf(s.b, 'a', s.f).x
    s.play(0.11)
    assert.equal(at.back, was.back, 'the back end has not let go yet')
    assert.ok(Math.abs(at.front - was.front) > Math.abs(end - was.front) * 0.6, 'and the front is most of the way')
    const took = s.play(3, () => assert.deepEqual([at.y, at.d], [was.y, was.d]))
    assert.ok(took < 1, `${took}s`)
    assert.deepEqual([at.front, at.back], [end, end])
  }
})
test('told of another step on the way, it turns to it from where it is: one journey, however many steps', () => {
  const s = scene([run('a')]),
    at = s.globs.get('a')
  s.to([run('a', 'preparing')])
  s.play(0.1)
  for (const step of ['checks', 'suites', 'judging']) s.to([run('a', step)])
  const was = at.front
  B.step(s.b, s.globs, s.f, 1 / 60)
  assert.ok(Math.abs(at.front - was) < 80, 'no jump')
  assert.ok(s.play(3) < 1.1)
  assert.equal(at.front, B.restOf(s.b, 'a', s.f).x)
})
test('it pushes what is in its way to the right, when it gets there, and they stay solid', () => {
  const o = { most: 1 },
    s = scene([run('a', 'checks'), run('b', 'checks'), run('c')], o),
    [first, second] = s.b.cells.get('0:2'),
    at = (id) => s.globs.get(id),
    x = [at(first).front, at(second).front],
    gap = s.f.gap
  s.to([run('a', 'checks'), run('b', 'checks'), run('c', 'checks')])
  B.step(s.b, s.globs, s.f, 1 / 60)
  assert.ok(
    Math.abs(at(first).front - x[0]) < gap / 4 && Math.abs(at(second).front - x[1]) < gap / 4,
    'not touched yet',
  )
  let least = Infinity
  s.play(3, () => {
    if (at('c').front > x[0] - gap / 2) least = Math.min(least, at(second).front - at(first).front)
    assert.ok(at(first).front >= at('c').front, 'never past it')
  })
  assert.ok(least > gap * 0.75, `${least} of ${gap}`)
  const ends = [at('c'), at(first), at(second)].map((g) => g.front)
  assert.ok(ends[0] < ends[1] && ends[1] < ends[2])
  assert.equal(ends[0], s.f.x(2, 0))
  // it goes on, and they close up
  s.to([run('a', 'checks'), run('b', 'checks'), run('c', 'suites')])
  s.play(3)
  assert.equal(at(first).front, s.f.x(2, 0))
})
test('dozens, moved at random while they are moving: at rest none is on another, and each is in its column', () => {
  let seed = 11
  const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n,
    ids = Array.from({ length: 48 }, (_, i) => `r${i}`),
    at = new Map(ids.map((id) => [id, 'queued'])),
    runs = () => ids.map((id) => run(id, at.get(id))),
    o = { most: 24 },
    s = scene(runs(), o)
  for (let k = 0; k < 120; k++) {
    at.set(ids[rnd(48)], B.STEPS[rnd(7)])
    s.to(runs())
    s.play(0.05)
    for (const g of s.globs.values()) assert.ok([g.front, g.back, g.y, g.d].every(Number.isFinite))
  }
  assert.ok(s.play(5) < 3)
  const all = [...s.globs].map(([id, g]) => ({ ...g, col: s.b.col.get(id) }))
  for (const [i, g] of all.entries()) {
    assert.ok(g.front - g.d / 2 >= g.col * s.f.cw && g.front + g.d / 2 <= (g.col + 1) * s.f.cw)
    for (const h of all.slice(i + 1)) assert.ok(Math.hypot(g.front - h.front, g.y - h.y) >= g.d - 0.01)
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
    assert.equal(s.globs.get('a').back, s.f.x(3, 0))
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
