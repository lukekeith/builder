// Split: a tree of rows and columns, with a line between each two parts that is dragged to share the room out again.
//
//   split(into, { layout, part, changed }) → { el, set(), dispose() }
//     layout { split: 'row' | 'col', sizes, parts: [ … ], ties } or a part by itself; a part may be `fixed`, in px. It
//     is where the sizes
//               are kept: they are written on it when a line is let go · part(node) → the element of one
//     changed(what, node)   after that: 'sizes' and the split, or 'fixed' and the part that has a size of its own
//   set()       its sizes from the layout again
import { LEAST } from '../../../lib/layout.js'
import { bind, tieSizes, tiedPart } from '../../../lib/ties.js'

export function split(
  into,
  { layout, part, changed = /** @type {(what: string, node: any) => void} */ (() => {}), moving = () => {} },
) {
  const holder = document.createElement('div')
  holder.className = 'split-all'
  // Every line, by where it is in the layout: '<the path of its split>:<the part it is before>' — '1.0:2'. A line that
  // was brought to rest on another keeps that line's name (its split's ties) and is held to it: the part before it is
  // given a size worked out from the layout's own numbers (lib/ties.js) — a CSS length, kept true by the browser at
  // any size of the page, with no script following anything.
  const LINES = new Map(),
    SPLITS = new Map()
  // a dashboard of one panel: that panel fills it
  const TREE = layout.split ? layout : { split: 'row', sizes: [1], parts: [layout] }
  /**
   * every part given its size as the layout says: so many pixels, the size a tie works out to, or its share of the rest
   */
  function style() {
    const held = tieSizes(TREE)
    for (const [node, kids] of SPLITS) {
      const sizes = node.sizes?.length === node.parts.length ? node.sizes : node.parts.map(() => 1),
        css = held.get(node) ?? []
      kids.forEach((k, i) => {
        const basis = css[i] ?? (node.parts[i].fixed ? `${node.parts[i].fixed}px` : null)
        // a tied part gives way when there is no room for the others (LEAST)
        if (basis) k.style.flex = `0 ${css[i] ? 1 : 0} ${basis}`
        else {
          k.style.flex = ''
          k.style.flexGrow = sizes[i]
        }
        k.classList.toggle('tied', !!css[i])
        k.style[node.split === 'row' ? 'minWidth' : 'minHeight'] = !basis && css.some(Boolean) ? `${LEAST}px` : ''
      })
    }
  }
  function build(node, path = '') {
    if (!node.split) return part(node)
    const el = document.createElement('div')
    el.className = `split ${node.split}`
    const kids = node.parts.map((p, i) => build(p, path ? `${path}.${i}` : `${i}`))
    SPLITS.set(node, kids)
    kids.forEach((k, i) => {
      if (i) {
        const line = document.createElement('div')
        line.className = 'split-line'
        const rec = { key: `${path}:${i}`, i, line, node, kids, across: node.split === 'row' }
        LINES.set(rec.key, rec)
        if (!sides(rec)) line.classList.add('still')
        line.addEventListener('pointerdown', (e) => {
          if (sides(rec)) drag(e, rec)
        })
        line.addEventListener('pointermove', (e) => hover(rec, true, e.altKey))
        line.addEventListener('pointerleave', () => hover(rec, false))
        el.append(line)
      }
      el.append(k)
    })
    return el
  }
  /**
   * The two cells a line moves: the nearest either side that can change size. A cell of a fixed size right beside the
   * line is moved by it too — it is given a new size, in pixels — as long as something on the other side can give or
   * take the room; two fixed cells with nothing free beyond them leave the line still (null). The part a tie sizes is
   * moved only by its own line.
   */
  function sides({ node, kids, i }) {
    const free = (k) => !node.parts[k].fixed && !tiedPart(node, k),
      fa = [...Array(i).keys()].reverse().find(free),
      fb = [...Array(kids.length).keys()].slice(i).find(free)
    const ia = !free(i - 1) && fb != null ? i - 1 : fa,
      ib = node.parts[i].fixed && !tiedPart(node, i) && fa != null && free(i - 1) ? i : fb
    return ia == null || ib == null ? null : [ia, ib]
  }
  const where = (l, across) => {
    const r = l.getBoundingClientRect()
    return across ? r.left : r.top
  }
  /**
   * the lines that are one with this one, itself first: on its course and end to end with it, or tied to it wherever
   * they are. They light up together, and move together.
   */
  function oneWith(rec) {
    const spot = (r) => {
      const b = r.line.getBoundingClientRect()
      return r.across ? { pos: b.left, a0: b.top, a1: b.bottom } : { pos: b.top, a0: b.left, a1: b.right }
    }
    const NEAR = 0.75,
      END = 1.6, // the line they both end at is between them
      left = new Map([...LINES.values()].filter((r) => r.across === rec.across && r !== rec).map((r) => [r, spot(r)])),
      tie = (r) => r.node.ties?.[r.i - 1],
      one = new Map([[rec, spot(rec)]])
    for (const [a, p] of one)
      for (const [b, q] of left) {
        const meet = Math.abs(p.pos - q.pos) < NEAR && (Math.abs(p.a1 - q.a0) < END || Math.abs(q.a1 - p.a0) < END)
        if (meet || tie(a) === b.key || tie(b) === a.key) {
          left.delete(b)
          one.set(b, q)
        }
      }
    return [...one.keys()]
  }
  const asLine = (r) => ({ node: r.node, k: r.i - 1, key: r.key })
  /**
   * one line's part in a move: the two cells it moves, how far they let it, and what becomes of them. All the others
   * keep the size they have
   */
  function mover(rec) {
    const { node, kids } = rec,
      [ia, ib] = sides(rec),
      { px } = read(node),
      sized = (k) => node.parts[k].fixed || tiedPart(node, k)
    return {
      node,
      held: [ia, ib].filter(sized).map((k) => node.parts[k]),
      lo: LEAST - px[ia],
      hi: px[ib] - LEAST,
      move(d) {
        kids.forEach((el, k) => {
          const size = Math.max(px[k] + (k === ia ? d : k === ib ? -d : 0), 1e-3)
          if (sized(k)) el.style.flex = `0 0 ${size}px`
          else el.style.flexGrow = `${size}`
        })
      },
    }
  }
  /** a split's sizes as it is drawn: the pixels of those held to some, and the shares of the rest */
  function read(node) {
    const px = SPLITS.get(node).map((k) =>
        node.split === 'row' ? k.getBoundingClientRect().width : k.getBoundingClientRect().height,
      ),
      all = px.reduce((s, v, k) => s + (node.parts[k].fixed ? 0 : v), 0) || 1
    return { px, sizes: px.map((v, k) => (node.parts[k].fixed ? 0 : +((v * 100) / all).toFixed(3))) }
  }
  /**
   * The line follows the pointer, and with it those that are one with it; pressed with Alt, it leaves them. It comes to
   * rest on any other line it passes within SNAP of that runs the same way, wherever in the layout it is: that one
   * lights up, and left there they are one line, at any size of the page (lib/ties.js). Alt held moves it freely.
   */
  function drag(e, rec) {
    const { line, across } = rec,
      SNAP = 8,
      one = oneWith(rec),
      moved = e.altKey ? [rec] : one,
      stay = one.filter((r) => !moved.includes(r))
    if (!moved.every(sides)) return // one of them has nothing beside it that can give or take the room
    e.preventDefault()
    const movers = moved.map(mover),
      lo = Math.max(...movers.map((m) => m.lo)),
      hi = Math.min(...movers.map((m) => m.hi)),
      start = across ? e.clientX : e.clientY,
      from = where(line, across),
      edges = [...LINES.values()]
        .filter((r) => r.across === across && !moved.includes(r))
        .map((r) => ({ r, d: where(r.line, across) - from }))
    let on = [],
      went = false
    const light = (rs) => {
      for (const r of on) if (!rs.includes(r)) r.line.classList.remove('snap')
      for (const r of rs) r.line.classList.add('snap')
      on = rs
    }
    line.setPointerCapture(e.pointerId)
    for (const r of moved) r.line.classList.add('drag')
    holder.classList.add('split-dragging')
    const move = (ev) => {
      if (lo > hi) return
      let d = Math.max(lo, Math.min(hi, (across ? ev.clientX : ev.clientY) - start))
      const [near] = ev.altKey
        ? []
        : edges
            .filter((x) => x.d >= lo && x.d <= hi && Math.abs(x.d - d) <= SNAP)
            .sort((x, y) => Math.abs(x.d - d) - Math.abs(y.d - d))
      if (near) d = near.d
      light(near ? edges.filter((x) => Math.abs(x.d - d) < 0.5).map((x) => x.r) : [])
      went ||= Math.abs(d) >= 0.5
      for (const m of movers) m.move(d)
    }
    const up = () => {
      line.removeEventListener('pointermove', move)
      for (const r of moved) r.line.classList.remove('drag')
      holder.classList.remove('split-dragging')
      const rest = [...new Set(on.flatMap(oneWith))].filter((r) => !moved.includes(r))
      light([])
      if (!went) return style()
      moving()
      // every size as it is on the page, before any of the ties is another
      const nodes = new Set([...moved, ...stay, ...rest].map((r) => r.node)),
        drawn = new Map([...nodes].map((n) => [n, read(n)]))
      for (const m of movers)
        for (const part of m.held)
          if (part.fixed) {
            part.fixed = Math.round(drawn.get(m.node).px[m.node.parts.indexOf(part)])
            if (part.id) changed('fixed', part) // a panel's own size is the panel's; a group's is the layout's
          }
      for (const [n, { sizes }] of drawn) n.sizes = sizes
      bind(stay.filter((r) => !rest.includes(r)).map(asLine))
      bind([...moved, ...rest].map(asLine))
      set()
      changed('sizes', rec.node)
    }
    line.addEventListener('pointermove', move)
    line.addEventListener('pointerup', up, { once: true })
    line.addEventListener('pointercancel', up, { once: true })
  }
  /** every size from the layout again, as it stands now */
  function set() {
    style()
    for (const r of LINES.values()) r.line.classList.toggle('still', !sides(r))
  }
  /** what would move is lit: the line under the pointer, and those that are one with it */
  function hover(rec, over, alone) {
    for (const r of LINES.values()) r.line.classList.remove('with')
    if (over && !alone && !holder.classList.contains('split-dragging'))
      for (const r of oneWith(rec)) r.line.classList.add('with')
  }
  holder.append(build(TREE))
  style()
  into?.append(holder)
  return { el: holder, set, dispose: () => holder.remove() }
}
