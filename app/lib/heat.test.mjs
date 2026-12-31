import test from 'node:test'
import assert from 'node:assert/strict'
import { heldTo, linesOf, shade } from './heat.js'

const now = new Date(2026, 11, 30, 10, 25).getTime(),
  day = (i) => new Date(2026, 11, 30 - i).getTime()
const hours = {
  at: Array.from({ length: 91 }, (_, i) => day(90 - i)),
  v: Array.from({ length: 91 }, () => new Array(24).fill(0)),
}
hours.v[90][9] = 400
hours.v[90][10] = 100
hours.v[89][23] = 900
hours.v[60][3] = 50
const tens = { at: new Date(2026, 11, 29, 11).getTime(), v: new Array(144).fill(0) }
tens.v[143 - 3] = 70 // 10:20 today
const d = { now, hours, tens }

test('days of hours: what is still to come has no cell, and the totals are of what is shown', () => {
  const h = linesOf(d, 7)
  assert.deepEqual([h.lines.length, h.slots, h.cells.length, h.sum], [7, 24, 6 * 24 + 11, 1400])
  assert.deepEqual([h.byLine.slice(-2), h.bySlot[9], h.bySlot[23]], [[900, 500], 400, 900])
  assert.deepEqual([h.best.v, h.bestLine, h.top], [900, 5, 900])
  assert.equal(linesOf(d, 90).sum, 1450)
})
test('24 hours: by the hour and ten minutes', () => {
  const h = linesOf(d, 1)
  assert.deepEqual([h.lines.length, h.slots, h.sum, h.cells.at(-1).v], [24, 6, 70, 70])
  assert.equal(new Date(h.best.t).getMinutes(), 20)
})
test('looking back, what came later is marked and in no total; the shades stay as they are', () => {
  const h = linesOf(d, 7, new Date(2026, 11, 30, 9, 30).getTime())
  assert.deepEqual([h.sum, h.top, h.cells.filter((c) => c.later).map((c) => c.v)], [1300, 900, [100]])
  assert.equal(linesOf(d, 7, day(20)).bestLine, null)
})
test('a shade: nothing is nothing, anything is something, the most is the strongest', () =>
  assert.deepEqual([shade(0, 9), shade(1, 1e6), shade(25, 100), shade(100, 100), shade(5, 0)], [0, 1, 3, 5, 0]))
test('held to a target for a work day: an hour to an eighth of it, an hour of the day to that for each day with any', () => {
  assert.deepEqual(heldTo(linesOf(d, 7), 'target', 800, now), { name: 'target', cell: 100, line: 800, slot: 200 })
  assert.deepEqual(heldTo(linesOf(d, 1), 'target', 480, now), { name: 'target', cell: 10, line: 60, slot: 10 })
})
test('held to the average: of those that are over and had any; so is a target not set yet', () => {
  const h = linesOf(d, 7),
    avg = { name: 'average', cell: 650, line: 900, slot: 1400 / 3 }
  assert.deepEqual([heldTo(h, 'average', null, now), heldTo(h, 'target', null, now)], [avg, avg])
  assert.deepEqual([heldTo(h, 'none', 800, now), heldTo(null, 'average', null, now)], [null, null])
})
