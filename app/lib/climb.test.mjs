import test from 'node:test'
import assert from 'node:assert/strict'
import { label } from './forecast.js'
import { climb, levelAt, pastOf } from './climb.js'

const M = 60000,
  B = 1e12,
  at = (m) => B + m * M
const run = (lane, a, b, disp = [], o = {}) => ({ lane, a: at(a), b: at(b), disp, ...o })
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, `${x} is not ${y}`)
// D19
test('a landed feature climbs by what its runs did', () => {
  const f = {
    id: 'p/x',
    a: at(0),
    b: at(80),
    size: { tasks: 1 },
    runs: [run('build', 0, 10), run('build', 10, 70, [{ k: 'implement', t: 1, ms: 60 * M }]), run('walk', 70, 80)],
  }
  label(f)
  climb(f, { A: at(0), end: 1e5 })
  for (const [m, l] of [
    [40, 0.41 / 0.86],
    [70, 0.72 / 0.86],
    [80, 1],
  ])
    near(levelAt(f, m), l)
})
// D19
test('one in flight is as full as the fleet said', () => {
  const f = {
    id: 'p/y',
    open: true,
    a: at(0),
    b: at(50),
    progress: { pct: 40, label: 'build 2/5' },
    readings: [
      [at(20), 25],
      [at(30), 40],
    ],
    runs: [run('build', 0, 50, [], { open: true })],
  }
  label(f)
  climb(f, { A: at(0), end: 1e5 })
  near(levelAt(f, 25), 0.25)
  near(levelAt(f, 35), 0.4)
})
// D19
test('the past is what landed before its own fleet run, or all but that', () => {
  const f = (id, a, b, o = {}) => ({ id, a: at(a), b: at(b), runs: [], ...o }),
    old = [1, 2, 3, 4, 5].map((i) => f(`o${i}`, i * 100, i * 100 + 50)),
    with1 = f('with', 1000, 1030),
    it = f('it', 1040, 1100, { open: true }),
    later = f('later', 2000, 2050)
  const past = (...l) =>
    pastOf([...l, with1, it, later], it)
      .map((x) => x.id)
      .join(' ')
  assert.deepEqual([past(...old), past(...old.slice(1))], ['o1 o2 o3 o4 o5', 'o2 o3 o4 o5 later'])
})
