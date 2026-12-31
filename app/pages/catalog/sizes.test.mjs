import test from 'node:test'
import assert from 'node:assert/strict'
import { sizesFor } from './sizes.js'
import { LISTED } from '../../lib/views.js'

test('every view gets sizes a dashboard could hold, no two the same', () => {
  for (const s of LISTED) {
    const all = sizesFor(s.fit),
      seen = new Set(all.map((x) => `${x.w}×${x.h}`))
    assert.ok(all.length >= 4, s.id)
    assert.equal(seen.size, all.length, s.id)
    for (const x of all)
      assert.ok(x.w >= 120 && x.w <= 1600 && x.h >= 80 && x.h <= 900, `${s.id} ${x.id} ${x.w}×${x.h}`)
  }
})
test('the shapes follow what the view suits, and one is outside it', () => {
  const by = (fit) => Object.fromEntries(sizesFor(fit).map((s) => [s.id, s]))
  const list = by([0.1, 1.1]),
    strip = by([5, 60]),
    chart = by([0.9, 4])
  assert.ok(list.tall.h > list.tall.w * 3)
  assert.equal(list.outside.suits, false)
  assert.ok(list.outside.w > list.outside.h)
  assert.ok(strip.medium.w > strip.medium.h * 5)
  assert.equal(strip.outside.suits, false)
  assert.ok(strip.outside.w / strip.outside.h < 5)
  assert.ok(
    chart.small.w * chart.small.h < chart.medium.w * chart.medium.h &&
      chart.medium.w * chart.medium.h < chart.large.w * chart.large.h,
  )
  assert.ok(['small', 'medium', 'large', 'wide', 'tall'].every((k) => chart[k].suits))
  assert.equal(chart.outside.suits, false)
})
test('a view that says nothing of its shape has the usual ones', () => assert.deepEqual(sizesFor(), sizesFor([0.5, 4])))
