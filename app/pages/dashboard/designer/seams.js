// Lines of a layout that make one straight line, held together. Drawn across two columns, a line is one line to who
// drew it and two in the layout, one in each column's split: each keeps its own share of its own column, so they part
// as soon as the page has another height. Here one is tied to the other (lib/ties.js), which holds at any size.
//   seam(tree, W, H)     ties, in the tree, the lines that meet end to end on a board of that size
//   oneLine(line, lines)     those that are one with it
//   settle(tree, was, W, H)  the other way: sizes for a board of another size, from the layout with its ties
import { fixedOf, lay } from '../../../lib/layout.js'
import { bind } from '../../../lib/ties.js'

const E = 0.5 // px: nearer than this is the same place
const near = (a, b) => Math.abs(a - b) < E

/** the lines that are one with this one: on its course and end to end with it, or tied to it on another page */
export function oneLine(first, lines, linked = true) {
  const one = [first],
    left = new Set(lines)
  left.delete(first)
  const joins = (a, b) =>
    a.hz === b.hz &&
    near(a.pos, b.pos) &&
    (near(a.a1, b.a0) || near(b.a1, a.a0) || (linked && !!a.link && a.link === b.link))
  for (const l of one)
    for (const o of left)
      if (joins(l, o)) {
        left.delete(o)
        one.push(o)
      }
  return one
}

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
          node: n,
          k,
          link: p.link,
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
  const left = new Set(lines)
  for (const first of lines) {
    if (!left.delete(first)) continue
    const one = oneLine(first, left)
    for (const l of one) left.delete(l)
    if (one.length > 1) bind(one)
  }
  return tree
}

/** the tree given the sizes that put its lines where they are in `was`, the same layout with its ties */
export function settle(tree, was, W, H) {
  const rect = new Map()
  lay(was, { x0: 0, y0: 0, x1: W, y1: H }, (n, r) => rect.set(n, r))
  const line = new Map(), // by name, the part after it: what is said of a line is said there, and goes where it goes
    links = []
  const walk = (n, w, path) => {
    delete n.ties
    n.parts?.forEach((p, k) => {
      delete p.link
      line.set(`${path}:${k}`, p)
      if (w.ties?.[k]) links.push([`${path}:${k + 1}`, w.ties[k]])
      const r = rect.get(w.parts[k]),
        size = n.split === 'row' ? r.x1 - r.x0 : r.y1 - r.y0
      if (!fixedOf(p)) n.sizes[k] = Math.max(size, 1e-6)
      else if (w.ties?.[k]) p.fixed = Math.max(1, Math.round(size))
      walk(p, w.parts[k], path ? `${path}.${k}` : `${k}`)
    })
  }
  walk(tree, was, '')
  // lines tied that do not meet: the board remembers it of them, as it cannot be seen
  for (const [a, b] of links) for (const p of [line.get(a), line.get(b)]) if (p) p.link = b
  return tree
}
