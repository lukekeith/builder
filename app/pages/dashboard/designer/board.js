// What is being drawn on the drawing board: a layout, laid out on a board of W × H, and what can be done to it. It
// draws nothing and hears nothing: the designer does (designer.js).
//   const b = drawingBoard() → b.size(W, H) · b.tree, and b.past, what it was before each change · b.L, all of it laid
//   out: every node's
//   rectangle and parent, the panels, the lines between them, as of the last b.relay()
//     a line lineAt(p) · run(line), those that make one straight line with it,
//     together(line), and those tied to it further off · selOf(lines), one picked out ·
//     endsOf(sel)
//     drawn       plan(down, p) → where a drag would cut · cut(leaf, kind, pos)
//     moved       moveTo(move, v) · slide(slide, v), a panel between its neighbours · handles() · handleAt(p)
//     its ends    stopsFor(sel, end) → where an end can rest, and the panels there would be · reshape(panels)
//     taken off   remove(leaf): those beside it take its room
//     a size      sizeOf(leaf, kind) · resize(leaf, kind, value, unit) · measures(rect)
//     keep() before a change · undo() · handed(), the layout to save, the lines that make one straight line tied
import { fixedOf, lay } from '../../../lib/layout.js'
import { clamp, sum } from '../../../lib/num.js'
import { cells } from '../matrix.js'
import { oneLine, seam, settle } from './seams.js'

const MINC = 2 // cells: the least a panel can be, across or down
export const E = 0.5 // px: nearer than this is the same place
/** every leaf of a layout as a rectangle, in a board w by h */
export function rects(tree, w = 1, h = 1) {
  const out = []
  lay(tree, { x0: 0, y0: 0, x1: w, y1: h }, (n, r) => {
    if (!n.split) out.push({ ...r, leaf: n })
  })
  return out
}
/** the least a part can be along a split of this kind, when every panel in it must keep m px */
function least(n, kind, m) {
  if (!n.split) return m
  const c = n.parts.map((p) => least(p, kind, m))
  if (n.split !== kind) return Math.max(...c)
  const fx = n.parts.map(fixedOf),
    wsum = sum(n.sizes.filter((_, k) => !fx[k])) || 1
  let flex = 0
  n.parts.forEach((p, k) => {
    if (!fx[k]) flex = Math.max(flex, (c[k] * wsum) / (n.sizes[k] || 1e-9))
  })
  return sum(fx) + flex
}
/** a split's parts given these extents (px): a fixed part keeps to pixels, the others share by them */
const setExt = (n, ext) =>
  n.parts.forEach((p, k) => {
    if (fixedOf(p)) p.fixed = Math.max(1, Math.round(ext[k]))
    else n.sizes[k] = Math.max(ext[k], 1e-6)
  })
/** a layout as it is handed over: its sizes in hundredths, each panel that was already there by its id */
export const tidy = (n) => {
  if (!n.split)
    return {
      ...(n.panel ? { panel: n.panel } : null),
      ...(n.fixed > 0 ? { fixed: Math.round(n.fixed) } : n.panel ? { fixed: null } : null),
    } // a panel that is already there is named, so it keeps its view
  const fx = n.parts.map(fixedOf),
    wsum = sum(n.sizes.filter((_, k) => !fx[k])) || 1
  return {
    split: n.split,
    sizes: n.sizes.map((v, k) => (fx[k] ? 0 : +((v / wsum) * 100).toFixed(3))),
    parts: n.parts.map(tidy),
    ...(n.fixed > 0 ? { fixed: Math.round(n.fixed) } : null),
    ...(n.ties?.some(Boolean) ? { ties: n.ties } : null),
  }
}
export const selOf = (group) => ({
  hz: group[0].hz,
  pos: group[0].pos,
  a0: Math.min(...group.map((d) => d.a0)),
  a1: Math.max(...group.map((d) => d.a1)),
})
export const endsOf = (l) => [l.a0, l.a1].map((a) => (l.hz ? [l.pos, a] : [a, l.pos]))

export function drawingBoard() {
  let W = 1,
    H = 1,
    cw = 1,
    ch = 1,
    tree = {},
    past = [],
    L = null
  const keep = () => past.push(structuredClone(tree))
  // The board at another size shows the same layout, and must not become another one: a panel squeezed in a small
  // window is as large as it was once there is room. So what the lines were tied as is kept, for this layout and each
  // that can be undone to, as long as it is as the board left it. Changed by hand, it is taken as it stands.
  let kept = new Map()
  const as = (t) => JSON.stringify(t),
    whatIs = (t) => kept.get(as(t)) ?? seam(structuredClone(t), W, H)
  function refit(change) {
    const all = [tree, ...past].map((t) => [t, whatIs(t)])
    change()
    kept = new Map()
    for (const [t, was] of all) kept.set(as(settle(t, was, W, H)), was)
  }
  function relay() {
    const rect = new Map(),
      parent = new Map(),
      leaves = [],
      lines = []
    lay(tree, { x0: 0, y0: 0, x1: W, y1: H }, (n, r, p, i) => {
      rect.set(n, r)
      if (p) parent.set(n, [p, i])
      if (!n.split) leaves.push({ ...r, leaf: n })
    })
    for (const [n, r] of rect)
      if (n.split)
        for (let k = 0; k < n.parts.length - 1; k++) {
          const hz = n.split === 'row',
            c = rect.get(n.parts[k])
          lines.push({
            n,
            k,
            hz,
            pos: hz ? c.x1 : c.y1,
            a0: hz ? r.y0 : r.x0,
            a1: hz ? r.y1 : r.x1,
            link: n.parts[k + 1].link,
          })
        }
    return (L = { rect, parent, leaves, lines })
  }
  /** the part whose size along a split of this kind is this panel's: itself, or the column (or row) it sits in */
  const partOf = (leaf, kind) => {
    for (let n = leaf; ;) {
      const pr = L.parent.get(n)
      if (!pr) return null
      if (pr[0].split === kind) return { node: n, par: pr[0], i: pr[1] }
      n = pr[0]
    }
  }
  const lineAt = (p) => {
    let best = null
    for (const d of L.lines) {
      const off = Math.abs((d.hz ? p.x : p.y) - d.pos),
        along = d.hz ? p.y : p.x
      if (off <= 5 && along >= d.a0 - 1 && along <= d.a1 + 1 && (!best || off < best.off)) best = { ...d, off }
    }
    return best
  }
  /** the lines that make one straight line with d: on the same course, end to end */
  const run = (d) => oneLine(d, L.lines, false)
  /** those that move with d: the same, and any it is tied to further off */
  const together = (d) => oneLine(d, L.lines)

  // A panel with a panel either side of it in its row (or above and below it in its column) has a handle at its
  // middle: dragged, the panel moves along the row whole — the lines either side of it go together, so it keeps its
  // size and its neighbours take up and give the room. One move, in place of dragging both lines in turn.
  // It is the part of the row that has the handle — one panel, or a panel since cut into several: lines drawn inside it
  // leave it one unit to move.
  const handles = () =>
    [...L.rect].flatMap(([n, r]) => {
      const pr = L.parent.get(n)
      return pr && pr[1] > 0 && pr[1] < pr[0].parts.length - 1 && r.x1 - r.x0 >= 64 && r.y1 - r.y0 >= 48
        ? [{ leaf: n, par: pr[0], i: pr[1], hz: pr[0].split === 'row', x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }]
        : []
    })
  const handleAt = (p) => handles().find((h) => Math.hypot(p.x - h.x, p.y - h.y) <= 10) ?? null
  function slide(sl, v) {
    const { par, i, hz, ext, p0, start, span } = sl,
      step = hz ? cw : ch,
      m = MINC * step
    const lo = -(ext[i - 1] - least(par.parts[i - 1], par.split, m)),
      hi = ext[i + 1] - least(par.parts[i + 1], par.split, m)
    // its leading edge comes to rest as a line would
    const d = clamp(snap(start + (v - p0), step, [[0, hz ? W : H], span]) - start, Math.min(lo, 0), Math.max(hi, 0))
    const e = ext.slice()
    e[i - 1] += d
    e[i + 1] -= d
    setExt(par, e)
    if (Math.abs(d) > E) sl.moved = true
  }

  /** where a line at v comes to rest: on the matrix — unless it is near a key level of the page or of a container it
   *  sits in (spans, each [from, to]): the half above all, then the quarters and thirds, which need not be on the
   *  matrix */
  const snap = (v, step, spans) => {
    let best = null
    for (const [a, b] of spans)
      for (const [f, reach] of [
        [0.5, 12],
        [0.25, 6],
        [0.75, 6],
        [1 / 3, 6],
        [2 / 3, 6],
      ]) {
        const at = a + (b - a) * f,
          off = Math.abs(at - v)
        if (off <= reach && (!best || off / reach < best.w)) best = { at, w: off / reach }
      }
    return best ? best.at : Math.round(v / step) * step
  }
  /** the line the drag from `down` to p would draw: across (h) or up-and-down, where (pos), the panels it could run
   *  through (chain) and the ones it will cut (white) */
  function plan(down, p) {
    const dx = p.x - down.x,
      dy = p.y - down.y
    if (Math.hypot(dx, dy) < 8) return null // not yet a direction
    const h = Math.abs(dx) >= Math.abs(dy),
      all = L.leaves,
      r0 = all.find((r) => r.leaf === down.leaf)
    const lo = h ? 'y0' : 'x0',
      hi = h ? 'y1' : 'x1',
      a0 = h ? 'x0' : 'y0',
      a1 = h ? 'x1' : 'y1',
      step = h ? ch : cw,
      m = MINC * step
    if (!r0 || r0[hi] - r0[lo] < 2 * m - E) return null // a panel too small to cut this way
    const pos = clamp(
      snap(h ? down.y : down.x, step, [
        [0, h ? H : W],
        [r0[lo], r0[hi]],
      ]),
      r0[lo] + m,
      r0[hi] - m,
    )
    const fits = (r) => pos >= r[lo] + m - E && pos <= r[hi] - m + E
    const chain = [r0]
    for (let c = r0; ;) {
      const nx = all.find((r) => Math.abs(r[a0] - c[a1]) < E && r[lo] < pos - E && r[hi] > pos + E)
      if (!nx || !fits(nx)) break
      chain.push(nx)
      c = nx
    }
    for (let c = r0; ;) {
      const nx = all.find((r) => Math.abs(r[a1] - c[a0]) < E && r[lo] < pos - E && r[hi] > pos + E)
      if (!nx || !fits(nx)) break
      chain.unshift(nx)
      c = nx
    }
    const from = Math.min(h ? p.x : p.y, h ? down.x : down.y),
      to = Math.max(h ? p.x : p.y, h ? down.x : down.y)
    return { h, pos, chain, white: chain.filter((r) => r === r0 || (r[a1] > from + E && r[a0] < to - E)), a0, a1 }
  }
  /** a panel cut in two at pos. Cut inside a split of the same kind, the halves join it as its own parts. */
  function cut(leaf, kind, pos) {
    relay()
    const r = L.rect.get(leaf),
      pr = L.parent.get(leaf),
      a = pos - (kind === 'row' ? r.x0 : r.y0),
      b = (kind === 'row' ? r.x1 : r.y1) - pos
    if (pr && pr[0].split === kind) {
      const [par, i] = pr,
        was = par.sizes[i],
        fx = fixedOf(leaf)
      if (fx) leaf.fixed = Math.round(a)
      // the first half is still the panel that was there, with whatever view it shows
      par.parts.splice(i, 1, leaf, fx ? { fixed: Math.round(b) } : {})
      par.sizes.splice(i, 1, (was * a) / (a + b), (was * b) / (a + b))
    } else {
      // its fixed size is along the split it sits in: the pair keeps it
      const made = /** @type {any} */ ({
        split: kind,
        sizes: [a, b],
        parts: [leaf, {}],
        ...(fixedOf(leaf) ? { fixed: leaf.fixed } : null),
      })
      delete leaf.fixed
      if (leaf.link) made.link = leaf.link
      delete leaf.link
      if (pr) pr[0].parts[pr[1]] = made
      else tree = made
    }
  }
  /**
   * the line being moved, taken to v — as far as the panels either side allow. Near another line it comes to rest on
   * it, and is tied to it when it is let go there (settleOn); free: it does not
   */
  function moveTo(mv, v, free = false) {
    relay()
    let lo = -Infinity,
      hi = Infinity
    const items = mv.group.map(({ n, k }) => {
      const hz = n.split === 'row',
        A = L.rect.get(n.parts[k]),
        B = L.rect.get(n.parts[k + 1]),
        m = MINC * (hz ? cw : ch),
        s = hz ? A.x0 : A.y0,
        e = hz ? B.x1 : B.y1
      lo = Math.max(lo, s + least(n.parts[k], n.split, m))
      hi = Math.min(hi, e - least(n.parts[k + 1], n.split, m))
      return { n, k, s, e, hz }
    })
    if (lo > hi) return
    const step = mv.hz ? cw : ch,
      on = free
        ? null
        : L.lines
            .filter(
              (l) =>
                l.hz === mv.hz &&
                Math.abs(l.pos - v) <= 8 &&
                l.pos >= lo &&
                l.pos <= hi &&
                !mv.group.some((g) => g.n === l.n && g.k === l.k),
            )
            .sort((a, b) => Math.abs(a.pos - v) - Math.abs(b.pos - v))[0],
      pos = clamp(
        on?.pos ??
          snap(v, step, [
            [0, mv.hz ? W : H],
            ...items.flatMap(({ n, s, e, hz }) => {
              const r = L.rect.get(n)
              return [[s, e], hz ? [r.x0, r.x1] : [r.y0, r.y1]]
            }),
          ]),
        lo,
        hi,
      ) // the page, the two panels the line parts, the row or column they are in
    for (const { n, k, s, e, hz } of items) {
      const ext = n.parts.map((p) => {
        const r = L.rect.get(p)
        return hz ? r.x1 - r.x0 : r.y1 - r.y0
      })
      ext[k] = pos - s
      ext[k + 1] = e - pos
      setExt(n, ext)
    }
    if (Math.abs(pos - mv.pos0) > E) mv.moved = true
    mv.pos = pos
    mv.on = on ? { n: on.n, k: on.k } : null
  }
  /** let go on another line, the two are one from now on */
  function settleOn(mv) {
    if (!mv.on) return
    const parts = [...mv.group, mv.on].map(({ n, k }) => n.parts[k + 1]),
      links = new Set(parts.map((p) => p.link).filter(Boolean)),
      link = [...links][0] ?? `on ${past.length} ${mv.pos}`
    for (const l of L.lines) if (links.has(l.link)) l.n.parts[l.k + 1].link = link
    for (const p of parts) p.link = link
  }

  // ── a line's ends: picked out, a line shows a handle at each end. An end dragged back along the line shortens it —
  // the panels either side of what is taken away join; dragged on, it runs through the next panel. An end can only
  // rest where another line or the board's edge meets it, so it moves from one such stop to the next. ──
  const whole = () => ({ x0: 0, y0: 0, x1: W, y1: H })
  /** a layout for these panels: splits found by looking for lines that cross the whole of a region. null when the
   *  panels cannot be made by splitting alone (a pinwheel). */
  function build(rs, b, prefer) {
    if (rs.length === 1) return rs[0].leaf
    for (const kind of prefer === 'col' ? ['col', 'row'] : ['row', 'col']) {
      const lo = kind === 'row' ? 'x0' : 'y0',
        hi = kind === 'row' ? 'x1' : 'y1',
        seen = new Set()
      const cuts = rs
        .map((r) => r[hi])
        .filter(
          (c) =>
            c < b[hi] - E &&
            !rs.some((r) => r[lo] < c - E && r[hi] > c + E) &&
            !seen.has(Math.round(c)) &&
            seen.add(Math.round(c)),
        )
        .sort((x, y) => x - y)
      if (!cuts.length) continue
      const edges = [b[lo], ...cuts, b[hi]],
        parts = [],
        sizes = []
      for (let i = 0; i < edges.length - 1; i++) {
        const n = build(
          rs.filter((r) => r[lo] >= edges[i] - E && r[hi] <= edges[i + 1] + E),
          { ...b, [lo]: edges[i], [hi]: edges[i + 1] },
          kind === 'row' ? 'col' : 'row',
        )
        if (!n) return null
        parts.push(n)
        sizes.push(edges[i + 1] - edges[i])
      }
      return { split: kind, sizes, parts }
    }
    return null
  }
  /** where an end of the line l can rest (end 0: its top or left), each with the panels the board would then have */
  function stopsFor(l, end) {
    const al0 = l.hz ? 'y0' : 'x0',
      al1 = l.hz ? 'y1' : 'x1',
      p0 = l.hz ? 'x0' : 'y0',
      p1 = l.hz ? 'x1' : 'y1',
      m = MINC * (l.hz ? cw : ch)
    const near = end ? al1 : al0,
      far = end ? al0 : al1,
      other = end ? l.a0 : l.a1,
      eq = (a, b) => Math.abs(a - b) < E
    const out = [{ v: end ? l.a1 : l.a0, rects: null }]
    let rs = L.leaves.map((r) => ({ ...r })),
      cur = out[0].v
    while (!eq(cur, other)) {
      // shorter: the panels either side of the end join, a pair at a time
      const A = rs.find((r) => eq(r[p1], l.pos) && eq(r[near], cur)),
        B = rs.find((r) => eq(r[p0], l.pos) && eq(r[near], cur))
      if (!A || !B || !eq(A[far], B[far])) break
      rs = [
        ...rs.filter((r) => r !== A && r !== B),
        {
          x0: Math.min(A.x0, B.x0),
          y0: Math.min(A.y0, B.y0),
          x1: Math.max(A.x1, B.x1),
          y1: Math.max(A.y1, B.y1),
          leaf: A.leaf.panel || !B.leaf.panel ? A.leaf : B.leaf,
        },
      ] // joined, the pair is one panel: the first's, or whichever already shows a view
      cur = A[far]
      out.push({ v: cur, rects: rs })
    }
    rs = L.leaves.map((r) => ({ ...r }))
    cur = out[0].v
    for (;;) {
      // longer: on through the next panel
      const R = rs.find((r) => eq(r[far], cur) && r[p0] < l.pos - E && r[p1] > l.pos + E)
      if (!R || l.pos - R[p0] < m - E || R[p1] - l.pos < m - E) break
      rs = [...rs.filter((r) => r !== R), { ...R, [p1]: l.pos }, { ...R, [p0]: l.pos, leaf: {} }]
      cur = R[near]
      out.push({ v: cur, rects: rs })
    }
    return out.filter((o) => !o.rects || build(o.rects, whole(), tree.split))
  }
  /**
   * the board given these panels. A part held to a fixed size keeps it where it is still a part of the same kind of
   * split.
   */
  function reshape(rs) {
    keep()
    relay()
    const held = [],
      links = L.lines.filter((l) => l.link)
    for (const [n, r] of L.rect) {
      const pr = L.parent.get(n)
      if (pr && fixedOf(n)) held.push({ r, kind: pr[0].split })
      delete n.fixed
      delete n.link
    }
    tree = build(rs, whole(), tree.split)
    relay()
    for (const [n, r] of L.rect) {
      const pr = L.parent.get(n)
      if (
        pr &&
        held.some((h) => h.kind === pr[0].split && ['x0', 'y0', 'x1', 'y1'].every((k) => Math.abs(h.r[k] - r[k]) < 1))
      )
        n.fixed = Math.round(pr[0].split === 'row' ? r.x1 - r.x0 : r.y1 - r.y0)
    }
    for (const l of L.lines) {
      const was = links.find((o) => o.hz === l.hz && Math.abs(o.pos - l.pos) < E && o.a0 < l.a1 - E && o.a1 > l.a0 + E)
      if (was) l.n.parts[l.k + 1].link = was.link
    }
  }

  /** what can be said of a panel's size one way (kind 'row' = its width): the part it belongs to, the size, the unit */
  function sizeOf(leaf, kind) {
    const t = partOf(leaf, kind),
      r = L.rect.get(leaf),
      px = kind === 'row' ? r.x1 - r.x0 : r.y1 - r.y0,
      of = kind === 'row' ? W : H
    if (!t) return /** @type {any} */ ({ px, of, whole: true })
    const others = t.par.parts.filter((p, k) => k !== t.i && !fixedOf(p)).length
    return { ...t, px, of, fixed: !!fixedOf(t.node), others, shared: t.node !== leaf }
  }
  function resize(leaf, kind, value, unit) {
    relay()
    const s = sizeOf(leaf, kind)
    if (s.whole || !(value > 0) || !s.others) return // nothing beside it can give or take the room
    const { par, i, node, of } = s,
      hz = kind === 'row',
      m = MINC * (hz ? cw : ch)
    const ext = par.parts.map((p) => {
      const r = L.rect.get(p)
      return hz ? r.x1 - r.x0 : r.y1 - r.y0
    })
    // the room comes from, or goes to, the nearest part beside it that is not held to a fixed size
    const order = [i + 1, i - 1, ...par.parts.map((_, k) => k)].filter(
        (k, at, all) => k >= 0 && k < par.parts.length && k !== i && !fixedOf(par.parts[k]) && all.indexOf(k) === at,
      ),
      j = order[0]
    const want = clamp(
      unit === 'px' ? value : (value / 100) * of,
      least(node, kind, m),
      ext[i] + ext[j] - least(par.parts[j], kind, m),
    )
    keep()
    ext[j] -= want - ext[i]
    ext[i] = want
    if (unit === 'px') node.fixed = Math.round(want)
    else delete node.fixed
    setExt(par, ext)
  }
  /**
   * a panel taken off the board, those beside it sharing its room as they shared the rest; one left alone takes the
   * place of the pair, and the size the pair was held to. The only panel stays.
   */
  function remove(leaf) {
    relay()
    const [par, i] = L.parent.get(leaf) ?? []
    if (!par) return false
    const [up, at] = L.parent.get(par) ?? []
    keep()
    par.parts.splice(i, 1)
    par.sizes.splice(i, 1)
    if (par.parts.length > 1) {
      // all of them held to a size, none would take the room
      if (par.parts.every(fixedOf)) {
        delete par.parts.at(-1).fixed
        par.sizes[par.sizes.length - 1] = 1
      }
      return true
    }
    const [only] = par.parts
    if (fixedOf(par)) only.fixed = par.fixed
    else delete only.fixed
    if (par.link) only.link = par.link
    else delete only.link
    if (up) up.parts[at] = only
    else tree = only
    return true
  }
  /** where a panel's two measures run: through its middle, crossing there. Each value sits on its own line, halfway
   *  from the crossing to the edge — on the side of the crossing that is nearer the middle of the board — and the
   *  panel's name is in its corner */
  const measures = (r) => {
    const w = r.x1 - r.x0,
      h = r.y1 - r.y0,
      cx = r.x0 + w / 2,
      cy = r.y0 + h / 2
    return {
      r,
      row: { x: r.x0 + w * (cx > W / 2 + 1 ? 0.25 : 0.75), y: cy },
      col: { x: cx, y: r.y0 + h * (cy > H / 2 + 1 ? 0.25 : 0.75) },
    }
  }
  return {
    size(w, h) {
      if (w === W && h === H) return
      refit(() => {
        W = w
        H = h
        ;({ cw, ch } = cells(W, H))
      })
    },
    get W() {
      return W
    },
    get H() {
      return H
    },
    get cw() {
      return cw
    },
    get ch() {
      return ch
    },
    get L() {
      return L
    },
    get tree() {
      return tree
    },
    set tree(t) {
      tree = t
    },
    get past() {
      return past
    },
    start(t) {
      tree = t
      past = []
      kept = new Map([[as(t), structuredClone(t)]]) // as it came: how big the board is may not be known yet
      refit(() => {})
    },
    undo() {
      if (!past.length) return false
      tree = past.pop()
      return true
    },
    keep,
    handed: () => tidy(whatIs(tree)),
    relay,
    lineAt,
    run,
    together,
    settleOn,
    handles,
    handleAt,
    plan,
    cut,
    moveTo,
    slide,
    stopsFor,
    reshape,
    sizeOf,
    resize,
    remove,
    measures,
  }
}
