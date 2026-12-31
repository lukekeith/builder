// node --test app/lib/ties.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { bind, tieSizes } from './ties.js'

// A layout laid out the way the browser's flexbox does it, for a page w × h: where every line ends up.
function lay(tree, w, h) {
  const css = tieSizes(tree),
    at = new Map()
  const len = (s, size) => {
    const m = /^calc\(([-\d.]+)% ([+-]) ([\d.]+)px\)$/.exec(s)
    return m ? (size * +m[1]) / 100 + (m[2] === '-' ? -1 : 1) * +m[3] : parseFloat(s)
  }
  const go = (n, path, x, y, W, H) => {
    if (!n.split) return
    const row = n.split === 'row',
      size = row ? W : H,
      held = css.get(n) ?? []
    const basis = n.parts.map((p, k) => (held[k] ? len(held[k], size) : p.fixed > 0 ? p.fixed : null))
    const left = size - (n.parts.length - 1) - basis.reduce((s, b) => s + (b ?? 0), 0),
      G = n.parts.reduce((s, _, k) => s + (basis[k] == null ? n.sizes[k] : 0), 0)
    let o = row ? x : y
    n.parts.forEach((p, k) => {
      if (k) {
        at.set(`${path}:${k}`, o)
        o += 1
      }
      const s = basis[k] ?? (left * n.sizes[k]) / G
      go(p, path ? `${path}.${k}` : `${k}`, row ? o : x, row ? y : o, row ? s : W, row ? H : s)
      o += s
    })
  }
  go(tree, '', 0, 0, w, h)
  return at
}
const P = () => ({ m: 'empty' }),
  PAGES = [
    [1600, 900],
    [900, 1100],
    [2990, 620],
    [640, 480],
  ]
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.02, `${what}: ${a} is not ${b}`)

test('a line tied to one in another column stays on it at every size, fixed and shared sizes mixed', () => {
  const tree = {
    split: 'row',
    sizes: [0, 1],
    parts: [
      { split: 'col', sizes: [3, 2], parts: [P(), P()], fixed: 320, ties: ['1:2'] },
      { split: 'col', sizes: [0, 1, 1.7], parts: [{ ...P(), fixed: 200 }, P(), P()] },
    ],
  }
  for (const [w, h] of PAGES) {
    const at = lay(tree, w, h)
    near(at.get('0:1'), at.get('1:2'), `${w}×${h}`)
  }
  // a share of its split and some pixels: nothing is measured
  assert.match(tieSizes(tree).get(tree.parts[0])[0], /^calc\(.+% [+-] .+px\)$/)
  // untied, the same two lines drift apart
  const loose = structuredClone(tree)
  delete loose.parts[0].ties
  assert.ok(Math.abs(lay(loose, 1600, 900).get('0:1') - lay(loose, 1600, 900).get('1:2')) > 1)
})

test('ties across depths, in a chain, two in one split, and beside other parts that share the room', () => {
  const tree = {
    split: 'col',
    sizes: [1, 0],
    parts: [
      {
        split: 'row',
        sizes: [2, 1, 1],
        parts: [
          { split: 'col', sizes: [5, 1], ties: ['0.1:1'], parts: [P(), P()] },
          { split: 'col', sizes: [1, 1, 1], ties: ['0.2.1:1', '0.2.1:2'], parts: [P(), P(), P()] },
          {
            split: 'row',
            sizes: [0, 3],
            parts: [
              { ...P(), fixed: 90 },
              { split: 'col', sizes: [1, 2, 0], parts: [P(), P(), { ...P(), fixed: 120 }] },
            ],
          },
        ],
      },
      { ...P(), fixed: 160 },
    ],
  }
  for (const [w, h] of PAGES) {
    const at = lay(tree, w, h)
    near(at.get('0.0:1'), at.get('0.2.1:1'), `chain ${w}×${h}`) // tied to a line that is itself tied
    near(at.get('0.1:1'), at.get('0.2.1:1'), `first of two ${w}×${h}`)
    near(at.get('0.1:2'), at.get('0.2.1:2'), `second of two ${w}×${h}`)
  }
})

test('a tie that cannot be kept is left out, and the layout is as it was without it', () => {
  const base = {
    split: 'row',
    sizes: [1, 1],
    parts: [
      { split: 'col', sizes: [1, 1], parts: [P(), P()] },
      { split: 'col', sizes: [1, 2], parts: [P(), P()] },
    ],
  }
  const with_ = (ties0, ties1) => {
    const t = structuredClone(base)
    if (ties0) t.parts[0].ties = ties0
    if (ties1) t.parts[1].ties = ties1
    return t
  }
  const none = (t) => [...tieSizes(t).values()].flat().every((c) => c == null)
  assert.ok(none(with_(['7.7:1']))) // no such line
  assert.ok(none(with_([':1']))) // a line that runs the other way
  assert.ok(none(with_(['0:1']))) // itself
  assert.ok(
    none({
      split: 'row',
      sizes: [1, 1],
      ties: ['1:1'],
      parts: [P(), { split: 'row', sizes: [1, 1], parts: [P(), P()] }],
    }),
  ) // a line inside the part it bounds
  const both = tieSizes(with_(['1:1'], ['0:1'])) // each tied to the other: at most one is kept, and it holds
  assert.ok([...both.values()].flat().filter(Boolean).length <= 1)
  // nothing after it can give or take the room
  const last = { split: 'col', sizes: [1, 0], ties: ['0:1'], parts: [P(), { ...P(), fixed: 100 }] }
  assert.ok(none({ split: 'row', sizes: [1, 1], parts: [structuredClone(base.parts[0]), last] }))
})
test('lines made one are tied to the one with parts held to pixels, and let go of what they were tied to', () => {
  const left = { split: 'col', sizes: [50, 50], parts: [P(), P()], ties: ['9:9'] },
    right = { split: 'col', sizes: [70, 0, 30], parts: [P(), { ...P(), fixed: 120 }, P()] }
  const lines = [
    { node: left, k: 0, key: '0:1' },
    { node: right, k: 0, key: '1:1' },
  ]
  bind(lines)
  assert.deepEqual([left.ties, right.ties], [['1:1'], undefined])
  bind([lines[0]])
  assert.equal(left.ties, undefined)
})
