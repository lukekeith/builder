// How Rank flow is laid out and drawn, as SVG. Everything here is a place in the panel: what it stands for is
// lib/rank-flow.js.
//
//   frame(W, H, bars)   where the bars go, and the names beside the last one
//   ribbons(bands, fr)  for each: { bars, flow }, the paths of its bars and of what runs between them
//   lines(flow, fr)     for each: { line, faint, dots, hit }. faint: to or from a bar where it had nothing
const f = (v) => v.toFixed(1)

export function frame(W, H, bars) {
  const foot = H < 110 ? 6 : 26,
    names = W < 260 ? 0 : W < 480 ? 92 : 132,
    right = names ? W - names - 18 : W,
    step = right / (bars - 0.72), // a bar is this much of a step: from one edge to the other
    wide = Math.max(2, step * 0.28)
  return {
    W,
    H,
    bars,
    names,
    right,
    step,
    wide,
    top: 6,
    low: H - foot,
    foot,
    /** the left of a bar · its middle */
    x: (d) => d * step,
    mid: (d) => d * step + wide / 2,
    nearest: (x) => Math.max(0, Math.min(bars - 1, Math.round((x - wide / 2) / step))),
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

/** places: for each, [its place per bar], which may be between two while they move */
export function lines({ list, sums }, places, { mid, wide, top, low }) {
  const pitch = (low - top) / list.length,
    y = (p) => top + pitch * (p + 0.5),
    most = Math.max(...list.flatMap((p) => p.v), 1e-9),
    large = Math.max(2.5, Math.min(13, pitch * 0.36, wide * 0.5))
  return list.map((p, i) => {
    let line = '',
      faint = '',
      dots = '',
      hit = ''
    sums.forEach((_, d) => {
      const at = y(places[i][d])
      if (p.v[d]) {
        const r = Math.max(2, large * Math.sqrt(p.v[d] / most))
        dots += `M${f(mid(d) - r)} ${f(at)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`
      }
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
    return { line, faint, dots, hit, y: y(places[i].at(-1)) }
  })
}
