import test from 'node:test'
import assert from 'node:assert/strict'
import { pathOf } from './forecast-path.js'

test('a step for each task still to build, and the merge at the end', () => {
  const WT = { build: 0.6, walk: 0.15, ship: 0.05 }
  const segs = [
    { label: 'build', a: 0, b: 20, tasks: 2 },
    { label: 'walk', a: 25, b: 35 },
    { label: 'ship', a: 40, b: 41 },
  ]
  const path = pathOf({ segs, end: 41 }, 0.2, WT),
    near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, `${x} ${y}`)
  const want = [
    [0, 0.2],
    [10, 0.2],
    [10, 0.5],
    [20, 0.5],
    [20, 0.8],
    [25, 0.8],
    [35, 0.95],
    [40, 0.95],
    [41, 1],
  ]
  want.forEach(([t, level], i) => (near(path[i].t, t), near(path[i].level, level)))
})
test('a build whose tasks are not known is a slope', () => {
  const segs = [
    { label: 'build', a: 0, b: 30, tasks: null },
    { label: 'ship', a: 30, b: 31 },
  ]
  assert.deepEqual(pathOf({ segs, end: 31 }, 0, { build: 0.75, ship: 0.25 }), [
    { t: 0, level: 0 },
    { t: 30, level: 0.75 },
    { t: 31, level: 1 },
  ])
})
