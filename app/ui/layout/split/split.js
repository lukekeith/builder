// Split: a tree of rows and columns, with a line between each two parts that is dragged to share the room out again.
//
//   split(into, { layout, part, changed }) → { el, set(), dispose() }
//     layout { split: 'row' | 'col', sizes, parts: [ … ], ties } or a part by itself; a part may be `fixed`, in px. It
//     is where the sizes
//               are kept: they are written on it when a line is let go · part(node) → the element of one
//     changed(what, node)   after that: 'sizes' and the split, or 'fixed' and the part that has a size of its own
//   set()       its sizes from the layout again
import { LEAST } from '../../../lib/layout.js'
import { tieSizes, tiedPart } from '../../../lib/ties.js'

export function split(into, { layout, part, changed = /** @type {(what: string, node: any) => void} */ (() => {}) }) {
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
  /** the line follows the pointer; the cells a and b either side of it share what they had between them */
  function drag(e, rec) {
    const { line, node, kids, across } = rec,
      [ia, ib] = sides(rec)
    e.preventDefault()
    const a = kids[ia],
      b = kids[ib],
      held = [ia, ib].filter((k) => node.parts[k].fixed || tiedPart(node, k)) // sized in pixels while they are dragged
    const box = (k) => (across ? k.getBoundingClientRect().width : k.getBoundingClientRect().height)
    const start = across ? e.clientX : e.clientY,
      pa = box(a),
      pb = box(b),
      ga = +a.style.flexGrow,
      gb = +b.style.flexGrow,
      MIN = 60
    line.setPointerCapture(e.pointerId)
    line.classList.add('drag')
    holder.classList.add('split-dragging')
    // The line comes to rest on the edge of any other pane it passes within SNAP of: every other line that runs the
    // same way, wherever in the layout it is. The one it rests on lights up; Alt held moves it freely. Left resting on
    // one, it is tied to it — it stays on that edge at any size of the page — until it is dragged off again.
    const SNAP = 8,
      at = (l) => where(l, across),
      from = at(line)
    // lines tied to this one: not edges to rest on
    const follows = new Set([...LINES.values()].filter((r) => r.node.ties?.[r.i - 1] === rec.key).map((r) => r.line))
    const edges = [...holder.querySelectorAll(across ? '.row > .split-line' : '.col > .split-line')]
      .filter((l) => l !== line && !follows.has(l))
      .map((l) => [at(l), l])
    let lit = []
    const light = (ls) => {
      for (const l of lit) if (!ls.includes(l)) l.classList.remove('snap')
      for (const l of ls) l.classList.add('snap')
      lit = ls
    }
    const move = (ev) => {
      const lo = MIN - pa,
        hi = pb - MIN
      let d = Math.max(lo, Math.min(hi, (across ? ev.clientX : ev.clientY) - start)),
        on = []
      if (!ev.altKey) {
        const near = edges
          .map(([v, l]) => [v - from, l])
          .filter(([t]) => t >= lo && t <= hi && Math.abs(t - d) <= SNAP)
          .sort((x, y) => Math.abs(x[0] - d) - Math.abs(y[0] - d))[0]
        if (near) {
          d = near[0]
          on = edges.filter(([v]) => Math.abs(v - from - d) < 0.5).map(([, l]) => l)
        }
      }
      light(on)
      if (held.length)
        // it takes its new size; the free one beside it takes what is left
        for (const k of held) kids[k].style.flex = `0 0 ${Math.round(k === ia ? pa + d : pb - d)}px`
      else {
        a.style.flexGrow = ((ga + gb) * (pa + d)) / (pa + pb)
        b.style.flexGrow = ((ga + gb) * (pb - d)) / (pa + pb)
      }
    }
    const up = () => {
      line.removeEventListener('pointermove', move)
      line.classList.remove('drag')
      holder.classList.remove('split-dragging')
      // what it was left resting on is what it is tied to now — never a line that is itself tied back to this one — or
      // nothing, if it was left in the open
      const on =
          [...LINES.values()].filter((r) => lit.includes(r.line) && r.node.ties?.[r.i - 1] !== rec.key)[0]?.key ?? null,
        was = node.ties?.[rec.i - 1] ?? null
      light([])
      const px = kids.map(box),
        grows = (k) => !node.parts[k].fixed && !tiedPart(node, k)
      for (const k of held) {
        const part = node.parts[k]
        if (part.fixed) {
          part.fixed = Math.round(px[k])
          if (part.id) changed('fixed', part)
        }
      } // a panel's own size is the panel's; a group's is the layout's
      node.sizes = kids.map((k, i) =>
        node.parts[i].fixed ? 0 : grows(i) ? +(+k.style.flexGrow).toFixed(3) : +(node.sizes?.[i] ?? 1),
      )
      if (on !== was) {
        // let go of its edge, the part before it shares the room again: as much of it as it was left with
        if (!on && !node.parts[rec.i - 1].fixed) {
          const ref = [...px.keys()].find((k) => k !== rec.i - 1 && grows(k) && px[k] > 0 && node.sizes[k] > 0)
          node.sizes[rec.i - 1] = ref == null ? 1 : +((px[rec.i - 1] / px[ref]) * node.sizes[ref]).toFixed(3)
        }
        node.ties = node.parts.slice(1).map((_, k) => (k === rec.i - 1 ? on : (node.ties?.[k] ?? null)))
        if (!node.ties.some(Boolean)) delete node.ties
      }
      style() // every size from the layout again: the lines tied to this one are worked out afresh
      for (const r of LINES.values()) r.line.classList.toggle('still', !sides(r))
      if (!held.length || held.some((k) => !node.parts[k].id) || on !== was) changed('sizes', node)
    }
    line.addEventListener('pointermove', move)
    line.addEventListener('pointerup', up, { once: true })
    line.addEventListener('pointercancel', up, { once: true })
  }
  holder.append(build(TREE))
  style()
  into?.append(holder)
  return { el: holder, set: style, dispose: () => holder.remove() }
}
