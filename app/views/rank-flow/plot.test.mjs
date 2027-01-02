import test from 'node:test'
import assert from 'node:assert/strict'
import { bandsOf, rankFlow } from '../../lib/rank-flow.js'
import { frame, lines, ribbons, widthOf } from './plot.js'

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
    assert.equal(fr.x(0), 0)
    assert.ok(Math.abs(fr.x(6) + fr.wide - fr.right) < 0.5)
    assert.deepEqual([-20, 0, fr.mid(3), W + 50].map(fr.nearest), [0, 0, 3, 6])
  }
})
test('with the names on the left the bars begin after them and end at the edge', () => {
  const fr = frame(900, 300, 7, 'left')
  assert.equal(fr.x(0), fr.names + 18)
  assert.ok(Math.abs(fr.x(6) + fr.wide - 900) < 0.5)
  assert.deepEqual([0, fr.mid(0), fr.mid(3), 900].map(fr.nearest), [0, 0, 3, 6])
  assert.equal(frame(200, 300, 7, 'left').x(0), 0, 'no room for names')
})
test('a bar with nothing is not drawn, and nothing runs between two such', () => {
  const [shop, docs] = ribbons(bandsOf(flow), frame(900, 300, 4))
  assert.equal(count(shop.bars, 'M'), 2)
  assert.equal(count(shop.flow, 'M'), 2)
  assert.equal(count(docs.flow, 'M'), 2)
})
test('a line is faint to and from a bar with nothing, and a dot is for a bar with some', () => {
  const [shop, docs] = lines(
    flow,
    flow.list.map((p) => p.slots),
    frame(900, 300, 4),
    8,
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
