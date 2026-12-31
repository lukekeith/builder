// A dashboard's layout: a tree of splits, { split: 'row' | 'col', sizes, parts, fixed?, ties? }, and what is worked out
// from one.
// As it is saved a leaf is { panel }; as the grid draws it (lib/gridview.js) a leaf carries its panel, a cell.
import { sum } from './num.js'
import { tieLengths } from './ties.js'

const cellOf = (p) =>
  p
    ? {
        id: p.id,
        m: p.viz,
        params: p.config ?? {},
        title: p.title,
        tags: p.tags,
        picks: p.picks,
        memory: p.memory,
        pin: p.pin,
        fixed: p.fixed,
        bar: p.bar,
        live: p.live,
      }
    : { m: '?' }
const each = (n, leaf) =>
  n.split
    ? {
        split: n.split,
        sizes: n.sizes,
        parts: n.parts.map((p) => each(p, leaf)),
        ...(n.fixed ? { fixed: n.fixed } : null),
        ...(n.ties?.some(Boolean) ? { ties: n.ties } : null),
      }
    : leaf(n)
/** a saved layout as the grid draws it, each leaf its panel; and that as it is saved */
export const drawnOf = (layout, panels) => each(layout, (n) => cellOf(panels[n.panel]))
export const savedOf = (tree) => each(tree, (n) => ({ panel: n.id }))
export const leaves = (n) => (n.split ? n.parts.flatMap(leaves) : [n])

/** all that a line moved can change, to be put back: a layout's sizes, ties, and what its parts are held to */
export const heldSizes = (n) => ({
  fixed: n.fixed,
  ...(n.split ? { sizes: [...n.sizes], ties: n.ties && [...n.ties], parts: n.parts.map(heldSizes) } : null),
})
/** those put back in the tree they are of; the leaves that are held to something else than they were */
export function putSizes(n, was) {
  const other = !n.split && (n.fixed ?? null) !== (was.fixed ?? null)
  for (const k of ['fixed', 'ties'])
    if (was[k] != null) n[k] = was[k]
    else delete n[k]
  if (!n.split) return other ? [n] : []
  n.sizes = was.sizes
  return n.parts.flatMap((p, i) => putSizes(p, was.parts[i]))
}

/** how many pixels a part is held to, or 0 */
export const fixedOf = (p) => (p.fixed > 0 ? p.fixed : 0)
/** px: the least a tie leaves the parts beside it (ui/layout/split has the same) */
export const LEAST = 60
/** the pixels each part is held to: its own, or what a tie gives it — as far as that leaves the others some room */
function roomy(n, ties, len) {
  const own = n.parts.map(fixedOf)
  if (!ties?.some((t) => t != null)) return own
  const held = sum(ties.map((t) => t ?? 0)),
    others = sum(n.parts.map((_, k) => (ties[k] != null ? 0 : own[k] || LEAST))),
    fit = held > 0 ? Math.min(1, Math.max(0, len - others) / held) : 1
  return own.map((px, k) => (ties[k] != null ? Math.max(ties[k] * fit, 1e-6) : px))
}
/** Every node of a layout laid out in the rectangle r (px), as lib/gridview.js will: in a split, a part with a fixed
 *  size takes that many pixels and the rest share what is left by their sizes; a line tied to another is where that one
 *  is (lib/ties.js). visit(node, rect, parent, index). */
export const lay = (n, r, visit) => place(n, r, visit, tieLengths(n, r.x1 - r.x0, r.y1 - r.y0), null, 0)
function place(n, r, visit, tied, parent, i) {
  visit(n, r, parent, i)
  if (!n.split) return
  const hz = n.split === 'row',
    len = hz ? r.x1 - r.x0 : r.y1 - r.y0
  const fx = roomy(n, tied.get(n), len),
    fsum = sum(fx),
    wsum = sum(n.sizes.filter((_, k) => !fx[k])) || 1
  const flex = Math.max(0, len - fsum),
    squeeze = fsum > len ? len / fsum : 1
  let t = hz ? r.x0 : r.y0
  n.parts.forEach((p, k) => {
    const a = t
    t += fx[k] ? fx[k] * squeeze : (flex * n.sizes[k]) / wsum
    place(p, hz ? { x0: a, x1: t, y0: r.y0, y1: r.y1 } : { x0: r.x0, x1: r.x1, y0: a, y1: t }, visit, tied, n, k)
  })
}
/**
 * the lines tied to each other, by the parts either side of them: a line's name is where it is, and that changes when a
 * part is taken out. → (tree) to be called after: the ties whose two lines are both still there, under their new names
 */
function tiesIn(tree) {
  const lines = new Map(),
    held = []
  const walk = (n, path) =>
    n.parts?.forEach((p, i) => {
      if (i) lines.set(`${path}:${i}`, [n, n.parts[i - 1], p])
      walk(p, path ? `${path}.${i}` : `${i}`)
    })
  walk(tree, '')
  for (const [key, [n]] of lines) {
    const to = lines.get(n.ties?.[+key.slice(key.lastIndexOf(':') + 1) - 1])
    if (to) held.push([lines.get(key), to])
  }
  return (left) => {
    lines.clear()
    walk(left, '')
    const same = (a, b) => a.every((x, i) => x === b[i]),
      nameOf = (l) => [...lines].find(([, x]) => same(x, l))?.[0]
    for (const [, [n]] of lines) delete n.ties
    for (const [l, to] of held) {
      const at = nameOf(l),
        name = nameOf(to)
      if (at && name) (l[0].ties ??= l[0].parts.slice(1).map(() => null))[+at.slice(at.lastIndexOf(':') + 1) - 1] = name
    }
  }
}
/** a size as typed: 500 or 500px is pixels; 50% or 0.5 is a share */
export const readSize = (t) => {
  const m = /^\s*(\d*\.?\d+)\s*(px|%)?\s*$/i.exec(String(t))
  if (!m) return null
  const v = +m[1],
    u = m[2]?.toLowerCase()
  if (!(v > 0)) return null
  return u === '%'
    ? { unit: 'pct', value: v }
    : u === 'px' || v > 1
      ? { unit: 'px', value: v }
      : { unit: 'pct', value: v * 100 }
}

/**
 * the layout with a panel taken off, to be saved: the others in its row share the room; a row left with one panel is
 * that panel. null: it is the only one
 */
export function without(tree, c) {
  const path = (n, trail = []) =>
    n === c ? trail : n.split ? (n.parts.map((k) => path(k, [...trail, n])).find(Boolean) ?? null) : null
  const trail = path(tree),
    par = trail?.at(-1),
    gp = trail?.at(-2)
  if (!par) return null
  const i = par.parts.indexOf(c),
    tied = tiesIn(tree)
  par.parts.splice(i, 1)
  par.sizes.splice(i, 1)
  let top = tree
  if (par.parts.length === 1) {
    // the one left takes the place of the pair — and the fixed size the pair had, which was along the split they sat in
    const only = par.parts[0]
    if (only.split) {
      if (par.fixed) only.fixed = par.fixed
      else delete only.fixed
    } else only.refix = par.fixed ?? null
    if (gp) gp.parts[gp.parts.indexOf(par)] = only
    else top = only
  }
  tied(top)
  return each(top, (n) => ({ panel: n.id, ...('refix' in n ? { fixed: n.refix } : null) }))
}
/**
 * A panel's width and height, as the layout editor has them, on a board of W × H: each ({ row, col }) is the size of a
 * part of the split it sits in — the panel itself, or the row or column it is in — and null when it is the whole
 * dashboard's. It can be set when there are others beside it to take up or give the room.
 */
export function sizesOf(tree, c, W, H) {
  const at = new Map(),
    up = new Map()
  lay(tree, { x0: 0, y0: 0, x1: W, y1: H }, (n, r, par, i) => {
    at.set(n, r)
    if (par) up.set(n, [par, i])
  })
  const of = (kind) => {
    for (let n = c; up.has(n); n = up.get(n)[0]) {
      const [par, i] = up.get(n)
      if (par.split !== kind) continue
      const wide = kind === 'row',
        long = (r) => (wide ? r.x1 - r.x0 : r.y1 - r.y0),
        px = long(at.get(n)),
        board = wide ? W : H
      return {
        node: n,
        par,
        i,
        px,
        of: long(at.get(par)),
        board,
        others: par.parts.filter((x, k) => k !== i && !(x.fixed > 0)).length,
        shared: n !== c,
        text: n.fixed > 0 ? `${Math.round(n.fixed)}px` : `${+((px / board) * 100).toFixed(1)}%`,
      }
    }
    return null
  }
  return { row: of('row'), col: of('col') }
}
/**
 * one of those given another size, as readSize reads it: so many px (it is held to them), or a share of the dashboard
 * (the parts beside it that are not held share the rest as they did)
 */
export function resize({ node, par, i, of, board }, v) {
  // given a size, it lets go of the lines it was held to
  if (par.ties) par.ties = par.ties.map((t, k) => (k === i || k === i - 1 ? null : t))
  const flex = par.parts.map((_, k) => k).filter((k) => k !== i && !(par.parts[k].fixed > 0))
  const room = of - par.parts.reduce((a, x, k) => a + (k !== i && x.fixed > 0 ? x.fixed : 0), 0),
    px = Math.max(LEAST, Math.min(v.unit === 'px' ? v.value : (board * v.value) / 100, room - LEAST * flex.length))
  if (v.unit === 'px') {
    node.fixed = Math.round(px)
    par.sizes[i] = 0
    return
  }
  node.fixed = null
  const rest = room - px,
    had = flex.reduce((a, k) => a + (par.sizes[k] || 0), 0)
  for (const k of flex) par.sizes[k] = +(((had ? par.sizes[k] / had : 1 / flex.length) * rest * 100) / room).toFixed(3)
  par.sizes[i] = +((px * 100) / room).toFixed(3)
}
