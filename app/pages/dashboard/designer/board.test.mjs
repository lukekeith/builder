import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawingBoard, selOf, tidy } from './board.js'
import { LAYOUTS } from './layouts.js'

const leaf = (panel) => ({ panel })
function board(tree) {
  const b = drawingBoard()
  b.size(1200, 840)
  b.start(tree)
  b.relay()
  return b
}
const wide = (b) => {
  b.relay()
  return b.L.leaves.map((r) => Math.round(r.x1 - r.x0))
}

test('a line drawn cuts the panel it starts in, and the ones it is dragged on through', () => {
  const b = board({ split: 'row', sizes: [1, 1], parts: [leaf('a'), leaf('b')] })
  const down = { x: 100, y: 420, leaf: b.L.leaves[0].leaf }
  assert.equal(b.plan(down, { x: 103, y: 420 }), null) // not yet a direction
  assert.equal(b.plan(down, { x: 300, y: 420 }).white.length, 1)
  const through = b.plan(down, { x: 900, y: 425 })
  assert.deepEqual([through.h, through.pos, through.white.length], [true, 420, 2])
  b.keep()
  for (const r of through.white) b.cut(r.leaf, 'col', through.pos)
  assert.equal(b.relay().leaves.length, 4)
  assert.equal(b.undo(), true)
  assert.equal(b.relay().leaves.length, 2)
  assert.equal(b.undo(), false)
})
test('a line moved comes to rest on the half before anything else, and no panel gets too small', () => {
  const b = board({ split: 'row', sizes: [1, 3], parts: [leaf('a'), leaf('b')] }),
    line = b.lineAt({ x: 301, y: 200 })
  const move = { group: b.run(line), hz: true, pos0: line.pos, pos: line.pos }
  b.moveTo(move, 608)
  assert.deepEqual(wide(b), [600, 600])
  b.moveTo(move, -50)
  assert.ok(wide(b)[0] >= 2 * b.cw - 1)
})
test('a panel between two others slides, and keeps its size', () => {
  const b = board({ split: 'row', sizes: [1, 1, 1], parts: [leaf('a'), leaf('b'), leaf('c')] }),
    [h] = b.handles()
  assert.equal(b.handles().length, 1)
  b.slide({ ...h, ext: [400, 400, 400], p0: h.x, start: 400, span: [0, 1200] }, h.x + 100)
  const [a, mid, c] = wide(b)
  assert.equal(mid, 400)
  assert.ok(a > 400 && c < 400)
})
test('a line taken back joins the panels either side of it', () => {
  const b = board({
    split: 'col',
    sizes: [1, 1],
    parts: [
      { split: 'row', sizes: [1, 1], parts: [leaf('a'), leaf('b')] },
      { split: 'row', sizes: [1, 1], parts: [leaf('c'), leaf('d')] },
    ],
  })
  const sel = selOf(b.run(b.lineAt({ x: 600, y: 100 }))),
    stops = b.stopsFor(sel, 1)
  assert.deepEqual([sel.a0, sel.a1], [0, 840])
  assert.equal(stops.length, 3)
  b.reshape(stops[1].rects)
  assert.equal(b.relay().leaves.length, 3)
})
test('a size is set in pixels or as a share, and the panel beside it gives the room', () => {
  const b = board({ split: 'row', sizes: [1, 1], parts: [leaf('a'), leaf('b')] })
  b.resize(b.L.leaves[0].leaf, 'row', 300, 'px')
  assert.deepEqual(wide(b), [300, 900])
  assert.equal(b.tree.parts[0].fixed, 300)
  b.resize(b.L.leaves[0].leaf, 'row', 25, '%')
  assert.equal(b.tree.parts[0].fixed, undefined)
  assert.deepEqual(wide(b), [300, 900])
})
test('every layout offered is handed over as it was drawn', () => {
  for (const l of LAYOUTS) {
    const t = tidy(l.tree()),
      n = (x) => (x.split ? x.parts.reduce((a, p) => a + n(p), 0) : 1)
    assert.equal(n(t), n(l.tree()), l.id)
  }
})
test('a panel taken off leaves its room to those beside it, and undo brings it back', () => {
  const b = board({ split: 'row', sizes: [1, 1, 2], parts: [leaf('a'), leaf('b'), leaf('c')] })
  assert.equal(b.remove(b.L.leaves[0].leaf), true)
  assert.deepEqual(wide(b), [400, 800])
  assert.equal(b.undo(), true)
  assert.deepEqual(wide(b), [300, 300, 600])
})
test('one left of a pair takes the place of the pair, and the only panel stays', () => {
  const pair = { split: 'col', sizes: [1, 1], parts: [leaf('b'), { ...leaf('c'), fixed: 90 }], fixed: 300 },
    b = board({ split: 'row', sizes: [1, 0], parts: [leaf('a'), pair] })
  b.remove(b.L.leaves[1].leaf)
  assert.deepEqual(tidy(b.tree).parts[1], { panel: 'c', fixed: 300 })
  assert.deepEqual(wide(b), [900, 300])
  b.remove(b.L.leaves[0].leaf)
  assert.deepEqual(tidy(b.tree), { panel: 'c', fixed: null })
  b.relay()
  assert.equal(b.remove(b.L.leaves[0].leaf), false)
  assert.equal(b.past.length, 2)
})
test('panels all held to a size: one lets go of it, to take the room', () => {
  const held = (id) => ({ ...leaf(id), fixed: 200 }),
    b = board({ split: 'row', sizes: [1, 0, 0], parts: [leaf('a'), held('b'), held('c')] })
  b.remove(b.L.leaves[0].leaf)
  assert.deepEqual(wide(b), [200, 1000])
})
