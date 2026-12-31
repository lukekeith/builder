// Lines of a layout that make one straight line, held together. Drawn across two columns, a line is one line to who
// drew it and two in the layout, one in each column's split: each keeps its own share of its own column, so they part
// as soon as the page has another height. Here one is tied to the other (lib/ties.js), which holds at any size.
//   seam(tree, W, H)     ties, in the tree, the lines that meet end to end on a board of that size
//   settle(tree, was, W, H)  the other way: sizes for a board of another size, from the layout with its ties
import { fixedOf, lay } from '../../../lib/layout.js'
import { sum } from '../../../lib/num.js'

const E = 0.5 // px: nearer than this is the same place
const near = (a, b) => Math.abs(a - b) < E

export function seam(tree, W, H) {
  const rect = new Map(),
    lines = []
  lay(tree, { x0: 0, y0: 0, x1: W, y1: H }, (n, r) => rect.set(n, r))
  for (let level = [['', tree]]; level.length;) {
    for (const [path, n] of level) {
      delete n.ties
      const r = rect.get(n),
        hz = n.split === 'row'
      n.parts?.slice(1).forEach((p, k) => {
        const at = rect.get(p)
        lines.push({
          n,
          k,
          key: `${path}:${k + 1}`,
          hz,
          pos: hz ? at.x0 : at.y0,
          a0: hz ? r.y0 : r.x0,
          a1: hz ? r.y1 : r.x1,
        })
      })
    }
    level = level.flatMap(([path, n]) => (n.parts ?? []).map((p, i) => [path ? `${path}.${i}` : `${i}`, p]))
  }
  const meet = (a, b) => a.hz === b.hz && near(a.pos, b.pos) && (near(a.a1, b.a0) || near(b.a1, a.a0))
  // the part before a tied line is sized by the tie, so one held to pixels keeps its line; and a part after it, held to
  // nothing, has to give and take the room
  const can = ({ n, k }) => !fixedOf(n.parts[k]) && n.parts.some((p, j) => j > k && !fixedOf(p) && !n.ties?.[j])
  const left = new Set(lines)
  for (const first of lines) {
    if (!left.delete(first)) continue
    const one = [first]
    for (const l of one)
      for (const o of left)
        if (meet(l, o)) {
          left.delete(o)
          one.push(o)
        }
    if (one.length < 2) continue
    // the others follow the one with the most beside it that is held to pixels: tied itself, it would have only what
    // is left after those to give way with
    const pixels = ({ n }) => sum(n.parts.map(fixedOf)),
      held = one.find((l) => !can(l)) ?? one.reduce((a, l) => (pixels(l) > pixels(a) ? l : a))
    for (const l of one) if (l !== held && can(l)) (l.n.ties ??= l.n.parts.slice(1).map(() => null))[l.k] = held.key
  }
  return tree
}

/** the tree given the sizes that put its lines where they are in `was`, the same layout with its ties */
export function settle(tree, was, W, H) {
  const rect = new Map()
  lay(was, { x0: 0, y0: 0, x1: W, y1: H }, (n, r) => rect.set(n, r))
  const walk = (n, w) => {
    delete n.ties
    n.parts?.forEach((p, k) => {
      const r = rect.get(w.parts[k]),
        size = n.split === 'row' ? r.x1 - r.x0 : r.y1 - r.y0
      if (!fixedOf(p)) n.sizes[k] = Math.max(size, 1e-6)
      else if (w.ties?.[k]) p.fixed = Math.max(1, Math.round(size))
      walk(p, w.parts[k])
    })
  }
  walk(tree, was)
  return tree
}
