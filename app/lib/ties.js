// A line of a layout held to another line of it — the same edge at any size of the page — with no script following
// anything: the size of the part before the tied line is worked out once, from the layout's own numbers, as a CSS
// length (a share of its split plus or minus some pixels), and the browser does the rest.
//
// It can be worked out because everything in a layout is a straight line in the size of the page. Along one axis a
// split hands its parts either a number of pixels (fixed), or a share (sizes) of what is left after the fixed ones
// and the 1px lines between them. So where any line sits is `a × page + b` pixels, whatever mix of fixed and shared
// parts leads to it — and so is the size a part must have for its line to sit in the same place.
//
//   tieSizes(layout) → Map(split node → [css or null, …]), one per part: the length a tied part is given
//
// A line is named '<the path of its split>:<the part it is before>' ('1.0:2': in part 0 of part 1 of the layout, the
// line before its part 2); a split keeps the names its lines are tied to in `ties`, one per line. A tie that cannot be
// kept is left out: to a line that is not there or runs the other way, one that depends on itself, or one in a split
// with nothing after it that can give or take the room.
//   bind(lines)        ties lines that are one line to who drew them
//   tieLengths(layout, W, H) → Map(split node → [px or null, …]), the same as numbers, for a page of that size whose
//     lines take no room
const add = (p, q) => [p[0] + q[0], p[1] + q[1]],
  sub = (p, q) => [p[0] - q[0], p[1] - q[1]],
  mul = (p, k) => [p[0] * k, p[1] * k]

/** is part k of this split the one a tie sizes — the part before a tied line */
export const tiedPart = (node, k) => !!node.ties?.[k]

export const tieSizes = (layout) => worked(layout, 1, (t) => t.css) // 1px: how thick a line is drawn (ui/layout/split)
/**
 * lines ({ node, k, key }: the one after part k of a split, and its name) made one line: all of them tied to one. That
 * is one that cannot be tied — the part before a tied line is sized by the tie, so one held to pixels keeps its line,
 * and a part after it, held to nothing, has to give and take the room — or else the one with the most beside it that
 * is held to pixels: tied itself, it would have only what is left after those to give way with.
 */
export function bind(lines) {
  const px = (p) => (p.fixed > 0 ? p.fixed : 0),
    can = ({ node, k }) => !px(node.parts[k]) && node.parts.some((p, j) => j > k && !px(p) && !node.ties?.[j]),
    beside = ({ node }) => node.parts.reduce((s, p) => s + px(p), 0)
  for (const l of lines) untie(l)
  if (lines.length < 2) return
  const held = lines.find((l) => !can(l)) ?? lines.reduce((a, l) => (beside(l) > beside(a) ? l : a))
  for (const l of lines)
    if (l !== held && can(l)) (l.node.ties ??= l.node.parts.slice(1).map(() => null))[l.k] = held.key
}
function untie({ node, k }) {
  if (!node.ties) return
  node.ties[k] = null
  if (!node.ties.some(Boolean)) delete node.ties
}
export const tieLengths = (layout, W, H) =>
  worked(layout, 0, (t, node) => Math.max(0, t[0] * (node.split === 'row' ? W : H) + t[1]))

/** say(size, split) of every tied part; LINE: how thick the lines are */
function worked(layout, LINE, say) {
  const byPath = new Map(),
    up = new Map()
  const walk = (n, path) => {
    byPath.set(path, n)
    ;(n.parts ?? []).forEach((p, i) => {
      if (n.split) up.set(p, [n, i])
      if (p.split) walk(p, path ? `${path}.${i}` : `${i}`)
    })
  }
  walk(layout, '')
  const axis = (n) => (n.split === 'row' ? 'x' : 'y'),
    memo = new Map(),
    busy = new Set()
  /** where a split starts and how big it is along an axis: each `[a, b]`, for a × page + b pixels */
  function extent(node, ax) {
    if (!up.has(node)) return { o: [0, 0], s: [1, 0] }
    const [parent, at] = up.get(node),
      e = extent(parent, ax)
    if (!e || axis(parent) !== ax) return e // a split the other way gives each part all of itself along this axis
    const sz = sizes(parent)
    if (!sz) return null
    let o = e.o
    for (let k = 0; k < at; k++) o = add(add(o, sz[k]), [0, LINE])
    return { o, s: sz[at] }
  }
  /** where a named line sits along an axis, or null if there is no such line that way */
  function lineAt(key, ax) {
    if (typeof key !== 'string') return null
    const cut = key.lastIndexOf(':'),
      node = byPath.get(key.slice(0, cut)),
      i = +key.slice(cut + 1)
    if (!node?.split || axis(node) !== ax || !(i >= 1) || i >= node.parts.length) return null
    const e = extent(node, ax),
      sz = e && sizes(node)
    if (!sz) return null
    let o = e.o
    for (let k = 0; k < i; k++) o = add(o, sz[k])
    return add(o, [0, (i - 1) * LINE])
  }
  /** the size of every part of a split along its own axis; its tied parts carry the css they are given (.css) */
  function sizes(node) {
    if (memo.has(node)) return memo.get(node)
    if (busy.has(node)) return null // asked for while being worked out: something depends on itself
    busy.add(node)
    const out = work(node)
    busy.delete(node)
    if (out) memo.set(node, out)
    return out
  }
  function work(node) {
    const ax = axis(node),
      e = extent(node, ax),
      n = node.parts.length
    if (!e) return null
    const fixed = (k) => (node.parts[k].fixed > 0 ? node.parts[k].fixed : 0),
      grow = (k) => Math.max(0, +(node.sizes?.[k] ?? 1) || 0)
    let ties = []
    for (let k = 0; k < n - 1; k++) {
      const to = node.ties?.[k] && lineAt(node.ties[k], ax)
      if (to) ties.push({ k, T: sub(to, e.o) })
    }
    for (;;) {
      const tied = new Set(ties.map((t) => t.k)),
        shares = (k) => !tied.has(k) && !fixed(k)
      const idx = [...Array(n).keys()],
        G = idx.filter(shares).reduce((s, k) => s + grow(k), 0)
      // before the line after part k: the fixed pixels (lines too), and the share of what is left that is handed out
      const before = (k) => ({
        px: idx.filter((j) => j <= k && !tied.has(j)).reduce((s, j) => s + fixed(j), 0) + k * LINE,
        share: G ? idx.filter((j) => j < k && shares(j)).reduce((s, j) => s + grow(j), 0) / G : 0,
      })
      const c = [0, (n - 1) * LINE + idx.filter((j) => !tied.has(j)).reduce((s, j) => s + fixed(j), 0)]
      let left = sub(e.s, c) // what the sharing parts have between them
      if (ties.length) {
        const last = ties.at(-1),
          b = before(last.k)
        if (!G || 1 - b.share < 1e-9) {
          ties = ties.slice(0, -1)
          continue
        } // nothing after it gives or takes the room: that tie cannot be kept
        left = mul(sub(sub(e.s, c), sub(last.T, [0, b.px])), 1 / (1 - b.share))
      }
      const upTo = (t) => {
        const b = before(t.k)
        return sub(sub(t.T, [0, b.px]), mul(left, b.share))
      } // all the tied parts as far as this one, together
      const out = idx.map((k) =>
        fixed(k) && !tied.has(k) ? [0, fixed(k)] : shares(k) ? mul(left, G ? grow(k) / G : 0) : null,
      )
      ties.forEach((t, j) => {
        const x = sub(upTo(t), j ? upTo(ties[j - 1]) : [0, 0]),
          p = Math.abs(e.s[0]) > 1e-9 ? x[0] / e.s[0] : 0,
          px = x[1] - p * e.s[1]
        out[t.k] = Object.assign(x, {
          css: p
            ? `calc(${+(p * 100).toFixed(4)}% ${px < 0 ? '-' : '+'} ${+Math.abs(px).toFixed(2)}px)`
            : `${+x[1].toFixed(2)}px`,
        })
      })
      return out
    }
  }
  const css = new Map()
  for (const node of byPath.values())
    if (node.split) {
      const sz = sizes(node)
      css.set(
        node,
        node.parts.map((_, k) => (sz?.[k]?.css ? say(sz[k], node) : null)),
      )
    }
  return css
}
