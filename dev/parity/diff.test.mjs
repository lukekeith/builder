import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PNG } from 'pngjs'
import { diff, MOST } from './diff.mjs'

const make = (w, h, paint = () => 20) => {
  const p = new PNG({ width: w, height: h })
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      p.data.fill(paint(x, y), i, i + 3)
      p.data[i + 3] = 255
    }
  return p
}

test('a changed word is found in a large picture', () => {
  const word = (x, y) => (y >= 300 && y < 310 && x >= 500 && x < 540 && (x + y) % 3 === 0 ? 220 : 20)
  const r = diff(make(1200, 700), make(1200, 700, word))
  assert.ok(r.failed && r.worst > MOST)
  assert.deepEqual(r.at, [512, 256])
})
test('faint noise is not a difference, however much of it there is', () =>
  assert.deepEqual(
    diff(
      make(300, 200),
      make(300, 200, () => 25),
    ).worst,
    0,
  ))
test('a few pixels at an edge pass, and they are still counted', () => {
  const r = diff(
    make(300, 200),
    make(300, 200, (x, y) => (x < 30 && y === 0 ? 200 : 20)),
  )
  assert.equal(r.failed, false)
  assert.equal(r.worst, 30)
})
test('another size is a difference', () => assert.ok(diff(make(10, 10), make(10, 11)).failed))
