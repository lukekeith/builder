import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, held } from './tiles.js'
const of = (w, h, more) => {
  const a = arrange({ w, h, count: 6, ...more })
  return [
    a.stacked,
    a.figures && [a.figures.cols, a.figures.rows, a.figures.n, a.figures.form],
    a.map && [a.map.w, a.map.h],
  ]
}

test('half each: side by side in a wide bar, one over the other in a tall one', () => {
  assert.deepEqual(of(1440, 160), [false, [6, 1, 6, 'range'], [720, 160]])
  assert.deepEqual(of(260, 740), [true, [2, 2, 4, 'range'], [260, 370]])
})
test('a lower bar says less: no scale, then the name and the value alone', () => {
  assert.deepEqual(of(1440, 100)[1], [6, 1, 6, 'words'])
  assert.deepEqual(of(1440, 56)[1], [6, 1, 6, 'name'])
})
test('a higher one has room for more of them', () => {
  assert.deepEqual(
    [of(900, 160)[1], of(900, 320)[1]],
    [
      [3, 1, 3, 'range'],
      [3, 2, 6, 'range'],
    ],
  )
  assert.deepEqual(
    [of(1440, 330)[1], of(1440, 900)[1]],
    [
      [6, 1, 6, 'range'],
      [6, 1, 6, 'range'],
    ],
    'in columns while they fit across, whatever the height',
  )
  assert.deepEqual(of(900, 200)[1], [3, 1, 3, 'range'], 'three with their scales, before six without')
})
test('one alone has it all, and a map with no room gives way', () => {
  assert.deepEqual(of(900, 160, { map: false }), [false, [6, 1, 6, 'range'], null])
  assert.deepEqual(of(900, 160, { figures: false }), [false, null, [900, 160]])
  assert.deepEqual(of(200, 80)[2], null)
})
test('dragging stops where the bar or the chart would be too small', () =>
  assert.deepEqual([held(5, 500), held(900, 500), held(10, 900, true), held(300, 900, true)], [50, 410, 130, 300]))
