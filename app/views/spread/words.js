// What Spread draws over its land: the scale along the side facing us, the runs at work as dots, and a name and a
// figure over each summit.
//
//   words(g, { w, h, three, m, scaled, names, kept, dots, late }) → is something still on its way to its place?
//     scaled: with the scale · names: [{ name, value, hue, idle }] in the order of the peaks, or none
//     solid: the land is a smooth surface · kept: a Map of its own, for where they are
//     dots: [{ x, y, slow, near, gone }], on the screen
//   roomOf(w, h, labels)      { head, foot }: how much is left for words over and under the land
import { INK, fade } from '../../lib/palette.js'
import { place } from '../../lib/spread.js'

const FONT = 'system-ui, sans-serif',
  STEM = 18, // from a summit up to its figure
  HIGH = 34 // of a name and its figure
const fits = (w, h) => w >= 240 && h >= 160
export const roomOf = (w, h, labels) => ({ head: labels && fits(w, h) ? 60 : 18, foot: 34 })

function scale(g, { w, h, three, m }) {
  g.font = `11px ${FONT}`
  g.textAlign = 'center'
  const said = []
  for (const t of m.ticks) {
    const name = m.tick(t),
      half = g.measureText(name).width / 2,
      p = three.scale(place(m, t)),
      x = p.x,
      y = p.y + 14,
      // it goes by degrees, at the sides of the panel and as the scale is turned away
      k = p.k * Math.max(0, Math.min(1, (Math.min(x - half, w - x - half, h - 6 - y) - 2) / 24))
    if (k <= 0) continue
    // room for each of them, from whichever side: none comes and goes for its neighbor
    if (said.some((s) => Math.hypot(s.x - x, (s.y - y) * 2) < (s.half + half) * 0.9)) continue
    said.push({ x, y, half })
    g.globalAlpha = k
    g.fillStyle = INK.faint
    g.beginPath()
    g.arc(p.x, p.y, 1.5, 0, 7)
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = INK.bg
    g.strokeText(name, x, y)
    g.fillStyle = INK.dim
    g.fillText(name, x, y)
  }
  g.globalAlpha = 1
}

/**
 * each name over its summit; where another is in the way, a little to the side or higher, whichever is nearer. As it
 * turns, a name keeps the place it has beside its summit while it can, and glides to another → is one on its way?
 */
function summits(g, { w, three, names, kept, solid }) {
  const taken = []
  let moving = false
  const all = names
    .map((n, i) => ({ ...n, p: three.top(i) }))
    .sort(
      // where there is no room for all, those where nothing goes on are the ones without
      (a, b) => Number(a.idle) - Number(b.idle) || a.p.y - b.p.y,
    )
  for (const { name, value, hue, p } of all) {
    g.font = `600 16px ${FONT}`
    const big = g.measureText(value).width
    g.font = `11px ${FONT}`
    const half = Math.max(big, g.measureText(name).width) / 2 + 5,
      had = kept.get(name),
      free = []
    for (let up = 0; up < 5; up++)
      for (let off = -4; off <= 4; off++) {
        const x = Math.max(half + 4, Math.min(w - half - 4, p.x + off * 26)),
          y = p.y - STEM - up * 18
        if (y - HIGH < 2 || taken.some((t) => Math.abs(t.x - x) < t.half + half && Math.abs(t.y - y) < HIGH + 2))
          continue
        const far = Math.hypot(x - p.x, up * 18) + (had ? Math.hypot(off - had.off, up - had.up) * 14 : 0)
        free.push({ x, y, half, off, up, far })
      }
    const to = free.sort((a, b) => a.far - b.far)[0]
    if (to) taken.push(to)
    const at = had ?? { dx: to ? to.x - p.x : 0, dy: to ? to.y - p.y : -STEM, k: to ? 1 : 0, off: 0, up: 0 }
    kept.set(name, at)
    // no room for it: it goes, and is said when pointed at
    const k = to ? 1 : 0,
      dx = to ? to.x - p.x : at.dx,
      dy = to ? to.y - p.y : at.dy
    if (to) Object.assign(at, { off: to.off, up: to.up })
    if (Math.abs(dx - at.dx) + Math.abs(dy - at.dy) > 0.5 || Math.abs(k - at.k) > 0.02) {
      moving = true
      at.dx += (dx - at.dx) * 0.12
      at.dy += (dy - at.dy) * 0.12
      at.k += (k - at.k) * 0.12
    } else Object.assign(at, { dx, dy, k })
    if (!at.k) continue
    const x = p.x + at.dx,
      y = p.y + at.dy
    g.globalAlpha = at.k
    g.strokeStyle = fade(hue, 0.7)
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(p.x, p.y - 3)
    g.lineTo(x, y + 2)
    g.stroke()
    g.textAlign = 'center'
    // over a smooth surface, which can be as pale as the words: a soft shade behind them, with no edge
    if (solid) Object.assign(g, { shadowColor: INK.bg, shadowBlur: 9 * devicePixelRatio })
    g.fillStyle = INK.text
    for (let i = 0; i < (solid ? 3 : 1); i++) g.fillText(name, x, y - 25)
    g.font = `600 16px ${FONT}`
    g.fillStyle = INK.text
    for (let i = 0; i < (solid ? 3 : 1); i++) g.fillText(value, x, y - 8)
    g.shadowBlur = 0
  }
  g.globalAlpha = 1
  return moving
}
function runs(g, dots, late) {
  for (const d of [...dots].sort((a, b) => Number(a.slow) - Number(b.slow))) {
    g.globalAlpha = 1 - d.gone
    g.lineWidth = 4
    g.strokeStyle = INK.bg
    g.fillStyle = d.slow ? late : INK.bright
    g.beginPath()
    g.arc(d.x, d.y, d.near ? 6 : 4.5, 0, 7)
    g.stroke()
    g.fill()
  }
  g.globalAlpha = 1
}
export function words(g, at) {
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  if (at.scaled) scale(g, at)
  runs(g, at.dots, at.late)
  return at.names.length > 0 && fits(at.w, at.h) && summits(g, at)
}
