// A dashboard's layout: a tree of splits, { split: 'row' | 'col', sizes, parts, fixed?, ties? }, and what is worked out
// from one.
// As it is saved a leaf is { panel }; as the grid draws it (lib/gridview.js) a leaf carries its panel, a cell.
import { sum } from './num.js'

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
const each = (n, leaf, ties = true) =>
  n.split
    ? {
        split: n.split,
        sizes: n.sizes,
        parts: n.parts.map((p) => each(p, leaf, ties)),
        ...(n.fixed ? { fixed: n.fixed } : null),
        ...(ties && n.ties?.some(Boolean) ? { ties: n.ties } : null),
      }
    : leaf(n)
/** a saved layout as the grid draws it, each leaf its panel; and that as it is saved */
export const drawnOf = (layout, panels) => each(layout, (n) => cellOf(panels[n.panel]))
export const savedOf = (tree) => each(tree, (n) => ({ panel: n.id }))
export const leaves = (n) => (n.split ? n.parts.flatMap(leaves) : [n])

/** how many pixels a part is held to, or 0 */
export const fixedOf = (p) => (p.fixed > 0 ? p.fixed : 0)
/** Every node of a layout laid out in the rectangle r (px), as lib/gridview.js will: in a split, a part with a fixed
 *  size takes that many pixels and the rest share what is left by their sizes. visit(node, rect, parent, index). */
export function lay(n, r, visit, parent = null, i = 0) {
  visit(n, r, parent, i)
  if (!n.split) return
  const hz = n.split === 'row',
    len = hz ? r.x1 - r.x0 : r.y1 - r.y0
  const fx = n.parts.map(fixedOf),
    fsum = sum(fx),
    wsum = sum(n.sizes.filter((_, k) => !fx[k])) || 1
  const flex = Math.max(0, len - fsum),
    squeeze = fsum > len ? len / fsum : 1
  let t = hz ? r.x0 : r.y0
  n.parts.forEach((p, k) => {
    const a = t
    t += fx[k] ? fx[k] * squeeze : (flex * n.sizes[k]) / wsum
    lay(p, hz ? { x0: a, x1: t, y0: r.y0, y1: r.y1 } : { x0: r.x0, x1: r.x1, y0: a, y1: t }, visit, n, k)
  })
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
  const i = par.parts.indexOf(c)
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
  return each(top, (n) => ({ panel: n.id, ...('refix' in n ? { fixed: n.refix } : null) }), false)
}
/**
 * A panel's width and height, as the layout editor has them, on a board of W × H: each ({ row, col }) is the size of a
 * part of the
 * split it sits in — the panel itself, or the row or column it is in — and null when it is the whole dashboard's. It
 * can be set when
 * there are others beside it to take up or give the room.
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
  const LEAST = 60,
    flex = par.parts.map((_, k) => k).filter((k) => k !== i && !(par.parts[k].fixed > 0))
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
