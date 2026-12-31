// The heatmap of the token monitor: a cell for each stretch of the day.
import { INK } from '../../lib/palette.js'
import { nameOf } from '../../lib/buckets.js'
import { shade, STEPS } from '../../lib/heat.js'

export function heated(S, { state, ONE, onHeat, cleared }) {
  function drawHeat() {
    const { g, w, h } = cleared(onHeat)
    S.H = null
    if (!S.past || w < 60 || h < 30) return
    const short = ['live', 'hour', '1'].includes(state.period),
      days = short ? 0 : +state.period,
      cells = [],
      end = S.past.now
    const down = h > w * 0.9 // taller than it is wide: time goes down it, not across
    let cols,
      rows,
      left,
      foot = h >= 74 ? 16 : 0
    const names = [],
      under = []
    if (down && short) {
      cols = 6
      rows = 24
      left = 36
      foot = 0
      S.past.tens.v.forEach((v, i) => {
        const t = S.past.tens.at + i * 6e5
        if (t <= end) cells.push({ c: i % 6, r: Math.floor(i / 6), v, t, len: 6e5 })
      })
      for (let r = 0; r < 24; r += h < 200 ? 6 : 3) names.push([r, nameOf('hour', S.past.tens.at + r * 36e5)])
    } else if (short) {
      cols = 24
      rows = 6
      left = 0
      S.past.tens.v.forEach((v, i) => {
        const t = S.past.tens.at + i * 6e5
        if (t <= end) cells.push({ c: Math.floor(i / 6), r: i % 6, v, t, len: 6e5 })
      })
      for (let c = 0; c < 24; c += w < 380 ? 6 : 3) under.push([c, nameOf('hour', S.past.tens.at + c * 36e5)])
    } else {
      const at = S.past.hours.at.slice(-days),
        v = S.past.hours.v.slice(-days),
        wide = days > 7 && !down,
        each = !wide ? 1 : h - foot >= 96 ? 1 : h - foot >= 48 ? 2 : 4 // hours a cell
      cols = wide ? days : 24
      rows = wide ? 24 / each : days
      left = wide ? 0 : days > 7 ? 40 : 34
      at.forEach((d, i) => {
        for (let k = 0; k < 24; k += each) {
          const t = new Date(d).setHours(k)
          if (t <= end)
            cells.push({
              c: wide ? i : k,
              r: wide ? k / each : i,
              v: v[i].slice(k, k + each).reduce((a, b) => a + b, 0),
              t,
              len: each * 36e5,
            })
        }
      })
      if (wide)
        for (let c = days - 1; c >= 0; c -= Math.ceil(days / Math.max(2, Math.floor(w / 80))))
          under.unshift([c, nameOf('day', at[c])])
      else {
        const every = days > 7 ? Math.ceil((days * 16) / (h - foot)) : 1
        at.forEach((d, i) => {
          if ((days - 1 - i) % every === 0)
            names.push([
              i,
              days > 7 ? nameOf('day', d) : new Date(d).toLocaleDateString(undefined, { weekday: 'short' }),
            ])
        })
        for (let k = 0; k < 24; k += w < 200 ? 12 : w < 380 ? 6 : 3)
          under.push([k, nameOf('hour', new Date(at[0]).setHours(k))])
      }
    }
    const x0 = 10 + left,
      y0 = 9,
      cw = (w - x0 - 10) / cols,
      ch = Math.min((h - y0 - 7 - foot) / rows, down ? Math.max(14, cw * 1.6) : Infinity),
      gap = Math.min(cw, ch) > 6 ? 2 : Math.min(cw, ch) > 3 ? 1 : 0.4,
      top = Math.max(1, ...cells.map((c) => c.v))
    for (const c of cells) {
      const s = shade(c.v, top)
      g.fillStyle = s ? ONE : INK.bright
      g.globalAlpha = STEPS[s]
      g.fillRect(x0 + c.c * cw, y0 + c.r * ch, cw - gap, ch - gap)
    }
    g.globalAlpha = 1
    g.fillStyle = INK.dim
    g.textBaseline = 'middle'
    g.font = '10px system-ui, sans-serif'
    if (ch >= 8 || days > 7 || (down && short))
      for (const [r, t] of names) {
        g.textAlign = 'left'
        g.fillText(t, 10, y0 + (r + 0.5) * ch - gap / 2)
      }
    if (foot) {
      let to = 0
      for (const [c, t] of under) {
        const half = g.measureText(t).width / 2,
          x = Math.max(x0 + half, Math.min(w - 8 - half, x0 + (c + 0.5) * cw))
        if (x - half < to) continue
        to = x + half + 8
        g.textAlign = 'center'
        g.fillText(t, x, down ? y0 + rows * ch + 8 : h - 11)
      }
    }
    S.H = {
      at: (x, y) => {
        const c = Math.floor((x - x0) / cw),
          r = Math.floor((y - y0) / ch)
        return cells.find((k) => k.c === c && k.r === r)
      },
    }
  }

  return { drawHeat }
}
