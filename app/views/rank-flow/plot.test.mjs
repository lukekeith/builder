import test from 'node:test'
import assert from 'node:assert/strict'
import { rankFlow } from '../../lib/rank-flow.js'
import { frame, lines, widthOf } from './plot.js'

const flow = rankFlow([
    { name: 'shop', v: [4, 0, 0, 2] },
    { name: 'docs', v: [1, 3, 0, 0] },
  ]),
  count = (path, letter) => path.split(letter).length - 1

test('the first bar is at one edge and the last at the other, or at the names', () => {
  for (const [W, names] of [
    [900, 132],
    [400, 92],
    [200, 0],
  ]) {
    const fr = frame(W, 300, 7)
    assert.equal(fr.names, names)
    assert.equal(fr.mid(0), fr.wide / 2)
    assert.ok(Math.abs(fr.mid(6) + fr.wide / 2 - fr.right) < 0.5)
    assert.deepEqual([-20, 0, fr.mid(3), W + 50].map(fr.nearest), [0, 0, 3, 6])
  }
})
test('with the names on the left the bars begin after them and end at the edge', () => {
  const fr = frame(900, 300, 7, 'left')
  assert.equal(fr.mid(0), fr.names + 18 + fr.wide / 2)
  assert.ok(Math.abs(fr.mid(6) + fr.wide / 2 - 900) < 0.5)
  assert.deepEqual([0, fr.mid(0), fr.mid(3), 900].map(fr.nearest), [0, 0, 3, 6])
  assert.equal(frame(200, 300, 7, 'left').left, 0, 'no room for names')
})
test('a line is faint to and from a bar with nothing, and a dot is for a bar with some', () => {
  const [shop, docs] = lines(
    flow,
    flow.list.map((p) => p.slots),
    frame(900, 300, 4),
    { w: 8 },
  )
  assert.equal(count(shop.dots, 'M'), 2)
  assert.equal(count(shop.line, 'M'), 2, 'no line between them, but each as wide as one')
  assert.equal(count(shop.empty, 'M'), 2)
  assert.equal(count(shop.faint, 'M'), 3)
  assert.equal(count(docs.line, 'M'), 3)
  assert.equal(count(docs.hit, 'M'), 3)
})
test('lines are as wide as suits the room, or as set where there is room for it', () => {
  const small = frame(400, 150, 7),
    large = frame(1400, 700, 7)
  assert.equal(widthOf('auto', small, 6), 2.5)
  assert.ok(widthOf('auto', large, 6) > 16)
  assert.equal(widthOf('thin', large, 6), 2.5)
  assert.equal(widthOf('thick', large, 6), 18)
  assert.ok(widthOf('thick', small, 6) < 12)
})
test('names on both sides, or none', () => {
  const both = frame(900, 300, 7, 'both'),
    none = frame(900, 300, 7, 'none')
  assert.deepEqual([both.left, both.right], [150, 750])
  assert.deepEqual([none.left, none.right], [0, 900])
  assert.deepEqual([frame(400, 300, 7, 'both').left, frame(400, 300, 7, 'both').right], [0, 290])
})
test('dots can be alike or none, and a bar with nothing a gap', () => {
  const draw = (how) =>
      lines(
        flow,
        flow.list.map((p) => p.slots),
        frame(900, 300, 4),
        { w: 10, ...how },
      )[0],
    gap = draw({ idle: 'gap' })
  assert.equal(draw({ dots: 'none' }).dots + draw({ dots: 'none' }).empty, '')
  assert.equal(new Set(draw({ dots: 'even' }).dots.match(/a[\d.]+/g)).size, 1)
  assert.equal(gap.faint + gap.empty, '')
  assert.equal(count(gap.hit, 'M'), 3, 'it can be pointed at all the same')
})
