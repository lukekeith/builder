// The chart of the token monitor: tokens over the time on show, against what they are held to.
import { INK, fade } from '../../lib/palette.js'
import { upTo } from '../../ui/chart/axis.js'
import { tag } from '../../ui/chart/tag.js'
import { nameOf } from '../../lib/buckets.js'

export function charted(
  S,
  { state, ONE, SPAN, BEHIND, onChart, n, rate, clock, live, added, against, cleared, strip },
) {
  function drawChart() {
    const { g, w, h } = cleared(onChart)
    if (!S.plot?.length || w < 40 || h < 30) {
      S.C = null
      return
    }
    const len = S.plot[0].v.length,
      sums = added(S.plot, len),
      box = { x: 10, y: state.by === 'none' ? 14 : 28, r: 10, b: h > 90 ? 22 : 6 },
      L = live(),
      p = L ? null : S.past.periods[state.period]
    box.w = w - box.x - box.r
    box.h = h - box.y - box.b
    const B = against(),
      most = Math.max(...sums, L ? 5 : 1, B?.v ?? 0) * 1.08,
      whole = state.by === 'none',
      bars = state.chart === 'bars'
    S.high = L && S.high ? S.high + (most - S.high) * 0.08 : most
    const Y = (v) => box.y + box.h - (v / S.high) * box.h,
      foot = box.y + box.h,
      right = box.x + box.w,
      hue = (v) => (!B ? ONE : v >= B.v ? state.above : state.below)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    const scale = upTo(S.high)
    for (const v of scale) {
      const y = Math.round(Y(v)) + 0.5
      g.strokeStyle = fade(INK.bright, 0.07)
      g.beginPath()
      g.moveTo(box.x, y)
      g.lineTo(right, y)
      g.stroke()
    }
    g.strokeStyle = INK.edge
    g.beginPath()
    g.moveTo(box.x, foot + 0.5)
    g.lineTo(right, foot + 0.5)
    g.stroke()
    const mark = (text, x) => {
      const t = g.measureText(text).width / 2
      g.fillStyle = INK.dim
      g.textAlign = 'center'
      g.fillText(text, Math.max(box.x + t, Math.min(right - t, x)), h - 9)
    }
    // where a point is, and which point is where: live, by its moment, sliding; else side by side
    const end = Date.now() - BEHIND,
      at = (i) => S.now.end - (len - 1 - i) * S.now.step,
      each = box.w / len,
      slide = L ? box.w * (S.now.step / SPAN) : 0
    const X = L
      ? (i) => right - ((end - at(i)) / SPAN) * box.w
      : bars
        ? (i) => box.x + (i + 0.5) * each
        : (i) => box.x + (len > 1 ? i / (len - 1) : 1) * box.w
    const index = L
      ? (x) => len - 1 - (S.now.end - (end - ((right - x) / box.w) * SPAN)) / S.now.step
      : bars
        ? (x) => (x - box.x) / each - 0.5
        : (x) => ((x - box.x) / box.w) * (len - 1)
    const between = (xs, x) => {
      const t = Math.max(0, Math.min(len - 1, index(x))),
        i = Math.min(len - 2, Math.floor(t))
      return len < 2 ? xs[0] : xs[i] + (xs[i + 1] - xs[i]) * (t - i)
    }
    let base = new Array(len).fill(0)
    const bands = S.plot.map((s) => {
      const from = base,
        to = base.map((v, i) => v + s.v[i])
      base = to
      return { c: s.c, from, to }
    })
    g.save()
    g.beginPath()
    g.rect(box.x, 0, box.w + (L ? 0 : 4), h)
    g.clip()
    if (bars) {
      const wide = L ? slide : each,
        gap = wide > 12 ? 3 : wide > 5 ? 1 : 0.5
      for (const b of bands)
        b.to.forEach((v, i) => {
          if (v === b.from[i]) return
          const bar = (c, lo, hi) => {
            g.fillStyle = c
            g.fillRect(X(i) - wide / 2 + gap / 2, Y(hi), wide - gap, Y(lo) - Y(hi))
          }
          g.globalAlpha = !L && i === len - 1 ? 0.55 : 1
          if (!whole || !B) return bar(whole ? ONE : b.c, b.from[i], v)
          bar(state.below, 0, Math.min(v, B.v))
          if (v > B.v) bar(state.above, B.v, v)
        }) // the last is not over: paler
      g.globalAlpha = 1
    } else {
      const line = (xs, from = 0, to = len - 1) => {
        for (let i = from; i <= to; i++) i === from ? g.moveTo(X(i), Y(xs[i])) : g.lineTo(X(i), Y(xs[i]))
      }
      if (state.chart === 'dots') {
        // a grid of dots under the line, full size against it and thinner the further below
        const GAP = w * h > 5e5 ? 6 : w > 500 ? 5 : 4
        const row = (y) => Math.floor((foot - (GAP >> 1) - y) / GAP),
          rows = row(box.y) + 1 // the rows of the grid, from the foot up
        // rows first down to last, in a colour: the strip's own dots from its skip-th on
        const put = (x, c, first, last, far, skip = 0) => {
          const many = first - last + 1
          if (many <= 0) return
          const el = strip(c, GAP, rows, far),
            k = el.width / GAP,
            tall = Math.min(rows - skip, many) * GAP
          if (tall > 0)
            g.drawImage(
              el,
              0,
              skip * GAP * k,
              el.width,
              tall * k,
              x - GAP / 2,
              foot - (GAP >> 1) - first * GAP - GAP / 2,
              GAP,
              tall,
            )
        }
        const cut = B ? row(Y(B.v)) : null // the first row under the line it is held against
        for (let x = box.x + (GAP >> 1); x <= right; x += GAP)
          for (const b of bands) {
            const first = row(Y(between(b.to, x)) + 1),
              last = Math.max(0, row(Y(between(b.from, x))))
            if (!whole) put(x, b.c, first, last, box.h * 0.4)
            else if (!B) put(x, ONE, first, 0, box.h * 0.9)
            else {
              put(x, state.above, first, cut + 1, box.h * 1.1)
              const from = Math.min(first, cut)
              put(x, state.below, from, 0, Math.max(40, (foot - Y(B.v)) * 1.5), cut - from)
            } // under the line every column thins out alike, by how far under it is
          }
      } else
        for (const b of bands) {
          const fill = (c) => {
            g.fillStyle = c
            g.globalAlpha = whole ? 0.2 : 0.5
            g.beginPath()
            line(b.to)
            for (let i = len - 1; i >= 0; i--) g.lineTo(X(i), Y(b.from[i]))
            g.fill()
          }
          if (whole) sided(fill)
          else fill(b.c)
        }
      g.globalAlpha = 1
      g.lineJoin = 'round'
      for (const b of bands) {
        const draw = (c) => {
          g.strokeStyle = c
          g.lineWidth = 1.75
          g.beginPath()
          line(b.to, 0, L ? len - 1 : Math.max(0, len - 2))
          g.stroke()
          if (!L && len > 1) {
            g.setLineDash([3, 4])
            g.beginPath()
            line(b.to, len - 2)
            g.stroke()
            g.setLineDash([])
          }
        } // to the last point in dashes: it is not over
        if (whole) sided(draw)
        else draw(b.c)
      }
      g.lineWidth = 1
    }
    g.restore()
    /** the same thing drawn twice, each time only on its side of the line it is held against */
    function sided(draw) {
      if (!B) return draw(ONE)
      const y = Y(B.v)
      for (const [c, a, z] of [
        [state.above, 0, y],
        [state.below, y, h],
      ]) {
        if (z <= a) continue
        g.save()
        g.beginPath()
        g.rect(box.x - 2, a, box.w + 8, z - a)
        g.clip()
        draw(c)
        g.restore()
      }
    }
    // what the lines across are: over the chart, each on a dark ground of its own, so the chart has the whole width
    let said = null // where the name of the line it is held against is, at the left
    if (B) {
      const y = Math.round(Y(B.v)) + 0.5,
        text = `${B.name} ${L ? rate(B.v) : n(Math.round(B.v))}`,
        ty = y - 11 < box.y ? y + 11 : y - 11
      g.setLineDash([2, 4])
      g.strokeStyle = fade(INK.bright, 0.45)
      g.beginPath()
      g.moveTo(box.x, y)
      g.lineTo(right, y)
      g.stroke()
      g.setLineDash([])
      tag(g, text, box.x, ty, { color: INK.grey80 })
      said = { y: ty, to: box.x + g.measureText(text).width + 8 }
    }
    for (const v of scale) {
      // the scale, at the right: clear of the point at the live end
      const text = L ? rate(v) : n(v),
        x = right - 10 - g.measureText(text).width - 8,
        y = Math.max(8, Math.round(Y(v)))
      if (said && x < said.to + 4 && Math.abs(y - said.y) < 16) continue // no room for both
      tag(g, text, x, y, { color: INK.grey71 })
    }
    const spot = (x, v, ring) => {
      if (ring) {
        g.fillStyle = INK.bg
        g.beginPath()
        g.arc(x, Y(v), 5.5, 0, 6.2832)
        g.fill()
      }
      g.fillStyle = whole ? hue(v) : INK.text
      g.beginPath()
      g.arc(x, Y(v), 3.5, 0, 6.2832)
      g.fill()
    }
    if (!bars) spot(L ? right : X(len - 1), L ? between(sums, right) : sums[len - 1])
    if (box.b > 10) {
      if (L)
        for (let k = 0; k <= 5; k += box.w < 170 ? 5 : box.w < 380 ? 2.5 : 1)
          mark(k ? `${k % 1 ? '2½' : k} min ago` : 'now', right - (k / 5) * box.w)
      else {
        const every = Math.max(1, Math.ceil(len / Math.max(2, Math.floor(box.w / 72))))
        for (let i = len - 1; i >= 0; i -= every) mark(p.by === 'minute' ? clock(p.at[i]) : nameOf(p.by, p.at[i]), X(i))
      }
    }
    const i = (x) => Math.max(0, Math.min(len - 1, Math.round(index(x))))
    S.C = { box, at, i, sums, B }
    if (S.pointer?.on === 'chart' && S.pointer.x >= box.x && S.pointer.x <= right) {
      const k = i(S.pointer.x),
        x = Math.max(box.x, Math.min(right, X(k)))
      g.setLineDash([1, 3])
      g.strokeStyle = fade(INK.bright, 0.5)
      g.beginPath()
      g.moveTo(Math.round(x) + 0.5, box.y)
      g.lineTo(Math.round(x) + 0.5, foot)
      g.stroke()
      g.setLineDash([])
      if (!bars) spot(x, sums[k], true)
    }
  }

  return { drawChart }
}
