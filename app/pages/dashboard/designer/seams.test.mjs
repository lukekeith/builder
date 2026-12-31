import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lay } from '../../../lib/layout.js'
import { drawingBoard } from './board.js'

const leaf = (panel, fixed) => ({ panel, ...(fixed ? { fixed } : null) })
/** a list of panels beside a column that ends in two timelines, each a number of pixels high, and a table */
const beside = () => ({
  split: 'row',
  sizes: [0, 100],
  parts: [
    { split: 'col', sizes: [50, 50], parts: [leaf('list'), leaf('detail')], fixed: 501 },
    {
      split: 'col',
      sizes: [70, 0, 0, 30],
      parts: [leaf('top'), leaf('timeline', 124), leaf('second', 107), leaf('table')],
    },
  ],
})
function board(tree, w = 1600, h = 1000) {
  const b = drawingBoard()
  b.size(w, h)
  b.start(tree)
  b.relay()
  return b
}
/** the top of each panel, on a page of that size */
function tops(tree, w, h) {
  const at = {}
  lay(tree, { x0: 0, y0: 0, x1: w, y1: h }, (n, r) => n.panel && (at[n.panel] = r.y0))
  return at
}
const PAGES = [
  [1600, 1000],
  [1600, 700],
  [2400, 1500],
  [900, 640],
]
const same = (a, b, what) => assert.ok(Math.abs(a - b) < 0.1, `${what}: ${a} is not ${b}`)

test('a line brought level with the one beside it stays level at any size of the page', () => {
  const b = board(beside()),
    to = b.L.rect.get(b.L.leaves.find((r) => r.leaf.panel === 'timeline').leaf).y0,
    line = b.L.lines.find((l) => l.n === b.tree.parts[0])
  assert.notEqual(line.pos, to)
  b.keep()
  const ext = [to, 1000 - to]
  line.n.sizes.splice(0, 2, ...ext)
  const made = b.handed()
  for (const [w, h] of PAGES) {
    const at = tops(made, w, h)
    same(at.detail, at.timeline, `${w} × ${h}`)
  }
  assert.equal(made.parts[1].parts[1].fixed, 124)
})
test('lines that do not meet are left to themselves', () => {
  const made = board(beside()).handed()
  assert.equal(JSON.stringify(made).includes('ties'), false)
})
test('opened again on a page of another size, it is one line to take hold of, and is handed over as one', () => {
  const b = board(beside())
  const y = b.L.leaves.find((r) => r.leaf.panel === 'timeline').y0
  b.tree.parts[0].sizes = [y, 1000 - y]
  const again = board(b.handed(), 1400, 760),
    line = again.L.lines.find((l) => l.n === again.tree.parts[0])
  assert.equal(again.run(line).length, 2)
  again.size(1800, 1200)
  again.relay()
  assert.equal(again.run(again.L.lines.find((l) => l.n === again.tree.parts[0])).length, 2)
  const at = tops(again.handed(), 1000, 620)
  same(at.detail, at.timeline, 'handed over again')
})
/** as in a window made small and large again: the board in between, and where each panel is after */
const heights = (b) => Object.fromEntries(b.relay().leaves.map((r) => [r.leaf.panel, Math.round(r.y1 - r.y0)]))
const level = () => {
  const b = board(beside()),
    y = b.L.leaves.find((r) => r.leaf.panel === 'timeline').y0
  b.tree.parts[0].sizes = [y, 1000 - y]
  return b
}
test('a window made very small and large again leaves the layout as it was, and no panel is ever gone', () => {
  const b = level(),
    was = heights(b),
    saved = b.handed()
  for (let h = 990; h >= 150; h -= 7) {
    b.size(1600, h)
    if (h > 420) assert.ok(heights(b).table > 40, `the table is ${heights(b).table}px at ${h}`)
  }
  assert.deepEqual(b.handed(), saved) // saved while it is small, it is still that layout
  for (let h = 150; h <= 1000; h += 10) b.size(1600, h)
  assert.deepEqual(heights(b), was)
  assert.deepEqual(b.handed(), saved)
})
test('what can be undone to survives a small window too', () => {
  const b = level(),
    was = heights(b)
  b.past.push(structuredClone(b.tree)) // as the page does for a line that was dragged
  b.tree.parts[0].sizes = [1, 1]
  b.size(1600, 200)
  b.size(1600, 1000)
  b.undo()
  assert.deepEqual(heights(b), was)
})
test('a layout already tied opens in a small window, and is handed over as it came', () => {
  const saved = level().handed(),
    b = board(structuredClone(saved), 1600, 260)
  b.size(1600, 1000)
  assert.deepEqual(b.handed(), saved)
})
test('a line above a part held to pixels keeps its place, and the other is tied to it', () => {
  const tree = {
    split: 'row',
    sizes: [50, 50],
    parts: [
      { split: 'col', sizes: [40, 60], parts: [leaf('a'), leaf('b')] },
      { split: 'col', sizes: [0, 100], parts: [leaf('c', 500), leaf('d')] },
    ],
  }
  const b = board(tree)
  b.tree.parts[0].sizes = [500, 500]
  const made = b.handed()
  assert.deepEqual(made.parts[0].ties, ['1:1'])
  assert.equal(made.parts[1].ties, undefined)
  for (const [w, h] of PAGES) same(tops(made, w, h).b, 500, `${w} × ${h}`)
})
test('undone to after the page changed size, a line is still one line', () => {
  const b = board(beside())
  const y = b.L.leaves.find((r) => r.leaf.panel === 'timeline').y0
  b.tree.parts[0].sizes = [y, 1000 - y]
  b.keep()
  b.tree.parts[0].sizes = [1, 1]
  b.size(1300, 700)
  b.undo()
  b.relay()
  assert.equal(b.run(b.L.lines.find((l) => l.n === b.tree.parts[0])).length, 2)
})
test('opened before the size of the board is known, lines that do not meet are not tied', () => {
  const b = drawingBoard()
  b.start(beside())
  b.size(1600, 1000)
  assert.equal(JSON.stringify(b.handed()).includes('ties'), false)
  assert.equal(heights(b).timeline, 124)
  b.tree.parts[0].sizes = [1, 3] // changed: worked out from how it stands
  assert.equal(JSON.stringify(b.handed()).includes('ties'), false)
})
const three = (ties) => ({
  split: 'row',
  sizes: [30, 40, 30],
  parts: [
    { split: 'col', sizes: [30, 70], parts: [leaf('a'), leaf('b')] },
    leaf('middle'),
    { split: 'col', sizes: [30, 70], parts: [leaf('c'), leaf('d')], ...(ties ? { ties } : null) },
  ],
})
const lineOf = (b, i) => b.L.lines.find((l) => l.n === b.tree.parts[i])
const moving = (group, line) => ({ group, hz: line.hz, pos0: line.pos, pos: line.pos })
test('lines tied across a panel move together, and stay tied once something was changed', () => {
  const b = board(three(['0:1']))
  assert.equal(b.run(lineOf(b, 0)).length, 1)
  const group = b.together(lineOf(b, 0))
  assert.equal(group.length, 2)
  b.moveTo(moving(group, group[0]), 640)
  b.relay()
  assert.equal(lineOf(b, 0).pos, lineOf(b, 2).pos)
  const at = tops(b.handed(), 1200, 500)
  same(at.b, at.d, 'handed over')
})
test('a line brought to rest on another is one with it; moved freely, it is not', () => {
  for (const free of [false, true]) {
    const tree = three()
    tree.parts[2].sizes = [60, 40]
    const b = board(tree),
      line = lineOf(b, 0),
      mv = moving([line], line)
    b.moveTo(mv, 596, free)
    b.settleOn(mv)
    b.relay()
    if (!free) assert.equal(line.n === b.tree.parts[0] && lineOf(b, 0).pos, lineOf(b, 2).pos)
    assert.equal(b.together(lineOf(b, 0)).length, free ? 1 : 2)
  }
})
