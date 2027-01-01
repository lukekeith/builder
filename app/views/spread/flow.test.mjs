import test from 'node:test'
import assert from 'node:assert/strict'
import { flow } from './flow.js'
import { settle } from './land.js'

const land = (over = {}) => {
  const peaks = [
    { at: -200, z: -82, l: 150, r: 180, deep: 165, tall: 1, up: 1, ...over },
    { at: 150, z: 82, l: 130, r: 130, deep: 130, tall: 0.5, up: 0.5 },
  ]
  settle(peaks)
  return peaks
}
const made = (peaks) => flow({ peaks, high: () => 300, mid: 0, far: 1500, apart: 12, tails: true, uniforms: {} }),
  way = (f) => f.points.material.uniforms.ways.value.image.data

test('told of other peaks, the particles that are there take the way they would have been made for', () => {
  const f = made(land()),
    { geometry, material } = f.points,
    before = Float32Array.from(way(f)),
    next = land({ at: -120, l: 220, tall: 0.6 })
  f.run(40)
  const been = [...f.been]
  for (let i = 0; i < 3; i++) f.bend(next) // a third of the rows at a time
  assert.notDeepEqual(way(f), before)
  assert.deepEqual(way(f), way(made(next)))
  // the same ones, with the same program, as far on as they were: nothing to be seen skipping
  assert.equal(f.points.geometry, geometry)
  assert.equal(f.points.material, material)
  assert.deepEqual([...f.been], been)
})
test('a row that no peak is over any more lies level again', () => {
  const f = made(land())
  for (let i = 0; i < 3; i++) f.bend([])
  assert.deepEqual(way(f), way(made([])))
})
