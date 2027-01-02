// How Rank flow is laid out and drawn, as SVG. Everything here is a place in the panel: what it stands for is
// lib/rank-flow.js.
//
//   frame(W, H, bars, side)  where the bars go, and the names: on the right of the last, or the left of the first
//   ribbons(bands, fr)  for each: { bars, flow }, the paths of its bars and of what runs between them
//   widthOf(set, fr, n) how wide the lines of n are: as set, or by the room there is between two of them
//   lines(flow, places, fr, w)  lines w wide, for each: { line, faint, dots, empty, hit, at }
//                       faint: to or from a bar where it had nothing · empty: the dots of those bars · at: where it is
//                       in each. A wide line has its dots inside it, a thin one has them on it
const f = (v) => v.toFixed(1)

export function frame(W, H, bars, side = 'right') {
  const foot = H < 110 ? 6 : 26,
    names = W < 260 ? 0 : W < 480 ? 92 : 132,
    aside = names ? names + 18 : 0,
    left = side === 'left' ? aside : 0,
    right = W - aside + left,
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
    /** the left of a bar · its middle */
    x: (d) => left + d * step,
    mid: (d) => left + d * step + wide / 2,
    nearest: (x) => Math.max(0, Math.min(bars - 1, Math.round((x - left - wide / 2) / step))),
  }
}

export function ribbons(bands, { x, wide, top, low }) {
  const y = (v) => top + v * (low - top)
  return bands.map((band) => {
    let bars = '',
      flow = ''
    band.forEach(([a, b], d) => {
      const has = b - a > 1e-6
      if (has) bars += `M${f(x(d))} ${f(y(a))}h${f(wide)}V${f(Math.max(y(a) + 1, y(b) - 1))}h${f(-wide)}Z`
      const was = band[d - 1]
      if (!d || !(has || was[1] - was[0] > 1e-6)) return
      const l = x(d - 1) + wide,
        r = x(d),
        m = f((l + r) / 2)
      flow +=
        `M${f(l)} ${f(y(was[0]))}C${m} ${f(y(was[0]))} ${m} ${f(y(a))} ${f(r)} ${f(y(a))}` +
        `V${f(y(b))}C${m} ${f(y(b))} ${m} ${f(y(was[1]))} ${f(l)} ${f(y(was[1]))}Z`
    })
    return { bars, flow }
  })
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
export function lines({ list, sums }, places, { mid, wide, top, low }, w) {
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
        dots += ring(mid(d), at, least + (large - least) * Math.sqrt(p.v[d] / most))
        line += `M${f(mid(d))} ${f(at)}h.01` // one alone has no line, and is as wide as one
      } else if (inside) empty += ring(mid(d), at, Math.min(3, w * 0.2))
      if (!d) return
      const l = mid(d - 1),
        r = mid(d),
        m = f((l + r) / 2),
        from = f(y(places[i][d - 1])),
        to = `C${m} ${from} ${m} ${f(at)} ${f(r)} ${f(at)}`,
        part = `M${f(l)} ${from}${to}`
      if (p.v[d] && p.v[d - 1]) line += part
      else faint += part
      hit += part
    })
    return { line, faint, dots, empty, hit, at: places[i].map(y) }
  })
}
