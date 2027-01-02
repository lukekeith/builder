// How Rank flow is laid out and drawn, as SVG. Everything here is a place in the panel: what it stands for is
// lib/rank-flow.js.
//
//   frame(W, H, bars, side)  where the bars go, and the names: right of the last, left of the first, on both sides or
//                       on none
//   widthOf(set, fr, n) how wide the lines of n are: as set, or by the room there is between two of them
//   lines(flow, places, fr, { w, dots, idle })  lines w wide, for each: { line, faint, all, dots, empty, hit, at }
//                       faint: to or from a bar where it had nothing · all: both · empty: the dots of those bars ·
//                       at: where it is in each. A wide line has its dots inside it, a thin one has them on it
const f = (v) => v.toFixed(1)

export function frame(W, H, bars, side = 'right') {
  const foot = H < 110 ? 6 : 26,
    names = W < 260 ? 0 : W < 480 ? 92 : 132,
    aside = names && side !== 'none' ? names + 18 : 0,
    // on both sides where there is room for it, and on the right where there is not
    left = side === 'left' || (side === 'both' && W >= 480) ? aside : 0,
    right = side === 'left' ? W : W - aside,
    step = (right - left) / (bars - 0.72), // a bar is this much of a step: from one edge to the other
    wide = Math.max(2, step * 0.28)
  return {
    W,
    H,
    bars,
    names,
    left,
    right,
    step,
    wide,
    top: 6,
    low: H - foot,
    foot,
    /** the middle of a bar */
    mid: (d) => left + d * step + wide / 2,
    nearest: (x) => Math.max(0, Math.min(bars - 1, Math.round((x - left - wide / 2) / step))),
  }
}

const WIDTH = { thin: 2.5, medium: 8, thick: 18 },
  THIN = 2.5
export function widthOf(set, { top, low, wide }, n) {
  const pitch = (low - top) / n,
    w = WIDTH[set] ?? Math.min(26, (pitch - 20) * 0.28)
  return Math.max(THIN, Math.min(w, pitch * 0.45, wide * 0.8))
}

/** a line this wide has its dots inside it */
export const INSIDE = 8

/** places: for each, [its place per bar], which may be between two while they move */
export function lines({ list, sums }, places, { mid, wide, top, low }, { w, dots: how = 'amount', idle = 'faint' }) {
  const pitch = (low - top) / list.length,
    y = (p) => top + pitch * (p + 0.5),
    most = Math.max(...list.flatMap((p) => p.v), 1e-9),
    inside = w >= INSIDE,
    least = inside ? 1.5 : Math.max(2, w / 2 + 0.5),
    large = inside ? Math.max(2, w * 0.36) : Math.max(least + 0.5, Math.min(13 + w / 2, pitch * 0.36, wide * 0.5)),
    ring = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`
  return list.map((p, i) => {
    let line = '',
      faint = '',
      dots = '',
      empty = '',
      hit = ''
    sums.forEach((_, d) => {
      const at = y(places[i][d])
      if (p.v[d]) {
        const much = how === 'even' ? 0.4 : Math.sqrt(p.v[d] / most)
        if (how !== 'none') dots += ring(mid(d), at, least + (large - least) * much)
        line += `M${f(mid(d))} ${f(at)}h.01` // one alone has no line, and is as wide as one
      } else if (inside && how !== 'none' && idle === 'faint') empty += ring(mid(d), at, Math.min(3, w * 0.2))
      if (!d) return
      const l = mid(d - 1),
        r = mid(d),
        m = f((l + r) / 2),
        from = f(y(places[i][d - 1])),
        to = `C${m} ${from} ${m} ${f(at)} ${f(r)} ${f(at)}`,
        part = `M${f(l)} ${from}${to}`
      if (p.v[d] && p.v[d - 1]) line += part
      else if (idle === 'faint') faint += part
      hit += part
    })
    return { line, faint, all: faint + line, dots, empty, hit, at: places[i].map(y) }
  })
}
