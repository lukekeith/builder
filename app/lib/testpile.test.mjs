import test from 'node:test'
import assert from 'node:assert/strict'
import { across, add, again, put, take } from './testpile.js'
import * as B from './testboard.js'

const row = (...r) => r.map((s) => s.split(''))
test('one that comes in moves its row to the right, and one of each row under it down', () => {
  const p = row('abc', 'def', 'g')
  put(p, 'X', 0, 3)
  assert.deepEqual(p, row('Xab', 'dec', 'gf'))
  put(p, 'Y', 1, 3)
  assert.deepEqual(p, row('Xab', 'Yde', 'gfc'))
  put(p, 'Z', 3, 3)
  assert.deepEqual(p, row('Xab', 'Yde', 'gfc', 'Z'))
  const one = row('a', 'b', 'c')
  put(one, 'X', 1, 1)
  assert.deepEqual(one, row('a', 'X', 'b', 'c'))
})
test('a new one is added at the end', () => {
  const p = row('ab', 'c')
  add(p, 'X', 2)
  add(p, 'Y', 2)
  assert.deepEqual(p, row('ab', 'cX', 'Y'))
})
test('when one goes the rows are full again, but the last', () => {
  const p = row('abc', 'def', 'g')
  take(p, 'b')
  assert.deepEqual(p, row('acf', 'deg'))
  take(p, 'none')
  assert.deepEqual(p, row('acf', 'deg'))
  const one = row('a', 'b', 'c')
  take(one, 'a')
  assert.deepEqual(one, row('b', 'c'))
  assert.deepEqual(again(row('abc', 'de'), 2), row('ab', 'cd', 'e'))
})
test('a stack is one line while there is height for it; a grid is as square as it can be big', () => {
  const size = { w: 136, h: 400 }
  assert.equal(across('stack', 5, size), 1)
  assert.equal(across('stack', 60, size), 3)
  assert.equal(across('grid', 4, size), 2)
  assert.ok(across('grid', 60, size) > 3)
})

const run = (id, step) => ({ id, step })
for (const arrange of ['stack', 'grid'])
  for (const side of ['left', 'center'])
    for (const from of ['top', 'middle', 'bottom'])
      test(`${arrange}, ${side}, ${from}: dozens moved at random are never at a slant, and end apart in their column`, () => {
        let seed = 7
        const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n,
          b = B.board(),
          size = { w: 1120, h: 480, side, from, arrange },
          globs = new Map(),
          at = new Map(Array.from({ length: 40 }, (_, i) => [`r${i}`, 'queued']))
        let f
        const seat = () => {
          B.seat(
            b,
            [...at].map(([id, s]) => run(id, s)),
            size,
          )
          f = B.fit(b, size)
          for (const id of at.keys()) if (!globs.has(id)) globs.set(id, B.start(B.restOf(b, id, f)))
        }
        const play = (secs) => {
          let t = 0
          for (; t < secs; t += 1 / 240) {
            const was = new Map([...globs].map(([id, g]) => [id, { ...g }])),
              going = B.step(b, globs, f, 1 / 240)
            if (!going) break
            for (const [id, g] of globs) {
              const w = was.get(id)
              // while it goes fast sideways (in a 240th of a second), it is not also on its way up or down
              if (Math.abs(g.x - w.x) > 2) assert.ok(Math.abs(g.y - w.y) < 2, `${id} ${g.y - w.y}`)
            }
          }
          return t
        }
        seat()
        play(5)
        for (let k = 0; k < 40; k++) {
          at.set(`r${rnd(40)}`, B.STEPS[rnd(7)])
          seat()
          play(0.1)
        }
        assert.ok(play(6) < 4)
        const all = [...globs].map(([id, g]) => ({ ...g, col: b.col.get(id) }))
        for (const [i, g] of all.entries()) {
          assert.ok(g.x - g.d / 2 >= g.col * f.cw && g.x + g.d / 2 <= (g.col + 1) * f.cw)
          assert.ok(g.y - g.d / 2 >= 0 && g.y + g.d / 2 <= 480)
          for (const h of all.slice(i + 1)) assert.ok(Math.hypot(g.x - h.x, g.y - h.y) >= g.d - 0.01)
        }
      })
test('a run goes into a stack level with where it was', () => {
  const b = B.board(),
    size = { w: 1120, h: 480, arrange: 'stack', from: 'top' },
    runs = (step) => [...'abcd'].map((id) => run(id, 'queued')).concat([...'efgh'].map((id) => run(id, 'checks'))).map((r) => (r.id === 'c' ? run('c', step) : r)) // prettier-ignore
  B.seat(b, runs('queued'), size)
  const y = B.restOf(b, 'c', B.fit(b, size)).y
  assert.deepEqual(B.seat(b, runs('checks'), size), ['c'])
  assert.ok(Math.abs(B.restOf(b, 'c', B.fit(b, size)).y - y) < 20)
  assert.deepEqual(b.piles[2].flat(), ['e', 'f', 'c', 'g', 'h'])
  assert.deepEqual(b.piles[0].flat(), ['a', 'b', 'd'])
})
