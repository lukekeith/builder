// What Spread draws over its land: the scale along the front, the runs at work as dots, and a name and a figure over
// each summit.
//
//   words(g, { w, h, three, m, names, dots, late })
//     names: [{ name, value, hue }] in the order of the peaks, or none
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
      y = p.y + 14
    if (x - half < 4 || x + half > w - 4 || y > h - 6) continue
    if (said.some((s) => Math.abs(s.x - x) < s.half + half + 12 && Math.abs(s.y - y) < 14)) continue
    said.push({ x, y, half })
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
}

/** each name over its summit; where another is in the way, a little to the side or higher, whichever is nearer */
function summits(g, { w, three, names }) {
  const taken = []
  const all = names.map((n, i) => ({ ...n, p: three.top(i) })).sort((a, b) => a.p.y - b.p.y)
  for (const { name, value, hue, p } of all) {
    g.font = `600 16px ${FONT}`
    const big = g.measureText(value).width
    g.font = `11px ${FONT}`
    const half = Math.max(big, g.measureText(name).width) / 2 + 5,
      free = []
    for (let up = 0; up < 5; up++)
      for (let off = -4; off <= 4; off++) {
        const x = Math.max(half + 4, Math.min(w - half - 4, p.x + off * 26)),
          y = p.y - STEM - up * 18
        if (y - HIGH < 2 || taken.some((t) => Math.abs(t.x - x) < t.half + half && Math.abs(t.y - y) < HIGH + 2))
          continue
        free.push({ x, y, half, far: Math.hypot(x - p.x, up * 18) })
      }
    const at = free.sort((a, b) => a.far - b.far)[0]
    if (!at) continue // no room for it: it is said when pointed at
    taken.push(at)
    const { x, y } = at
    g.strokeStyle = fade(hue, 0.7)
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(p.x, p.y - 3)
    g.lineTo(x, y + 2)
    g.stroke()
    g.textAlign = 'center'
    g.lineWidth = 5
    g.strokeStyle = fade(INK.bg, 0.92)
    g.strokeText(name, x, y - 25)
    g.fillStyle = INK.dim
    g.fillText(name, x, y - 25)
    g.font = `600 16px ${FONT}`
    g.strokeText(value, x, y - 8)
    g.fillStyle = INK.text
    g.fillText(value, x, y - 8)
  }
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
  scale(g, at)
  runs(g, at.dots, at.late)
  if (at.names.length && fits(at.w, at.h)) summits(g, at)
}
