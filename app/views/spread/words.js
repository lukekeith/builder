// What Spread draws over its humps: the scale along the front of the plate, a line from each hump down to its name and
// its usual figure, and the runs at work as dots.
//
//   words(g, { w, h, three, m, list, hues, labels, dots, late })   dots: [{ x, y, slow, near, gone }], on the screen
//   footOf(w, h, labels)      how much room is left for words under the plate
//   outline(three, list, i)   a hump as it is on the screen: { top: [{ x, y }], foot: [{ x, y }] }
//   inside(outline, x, y)     how far along a hump a place on the screen is, 0 to 1; null: it is not on it
import { INK } from '../../lib/palette.js'
import { place, STEPS } from '../../lib/spread.js'

const FONT = 'system-ui, sans-serif',
  SCALE = 26,
  NAMES = 62,
  EVERY = 3 // one in so many of a curve's points will do for the pointer

export const footOf = (w, h, labels) => (labels && w >= 420 && h >= 250 ? SCALE + NAMES : SCALE)

export function outline(three, list, i) {
  const top = [],
    foot = []
  for (let k = 0; k <= STEPS; k += EVERY) {
    top.push(three.at(i, k / STEPS, list[i].curve[k]))
    foot.push(three.at(i, k / STEPS, 0))
  }
  return { top, foot }
}
export function inside({ top, foot }, x, y) {
  for (let k = 1; k < top.length; k++) {
    if (x < foot[k - 1].x || x > foot[k].x) continue
    const f = (x - foot[k - 1].x) / (foot[k].x - foot[k - 1].x || 1),
      high = top[k - 1].y + (top[k].y - top[k - 1].y) * f,
      low = foot[k - 1].y + (foot[k].y - foot[k - 1].y) * f
    // where it is flat on the plate it is not there
    return y >= high - 2 && y <= low + 1 && low - high > 2 ? (k - 1 + f) / (top.length - 1) : null
  }
  return null
}

function scale(g, { w, three, m }) {
  g.font = `11px ${FONT}`
  g.fillStyle = INK.dim
  g.textAlign = 'center'
  let to = -Infinity
  for (const t of m.ticks) {
    const name = m.tick(t),
      half = g.measureText(name).width / 2,
      p = three.plate(place(m, t), 1),
      x = Math.max(half + 4, Math.min(p.x, w - 4 - half))
    if (x - half < to) continue
    to = x + half + 14
    g.fillText(name, x, p.y + 20)
  }
}

/** the names, side by side in the order of what they are of, each as near under it as there is room */
function seats(g, { w, three, m, list, hues }) {
  let all = list.map((of, i) => {
    g.font = `600 17px ${FONT}`
    const figure = (m.figure ?? m.tick)(of.usual),
      big = g.measureText(figure).width
    g.font = `11px ${FONT}`
    const wide = Math.max(big, g.measureText(of.name).width) + 18,
      x = place(m, of.usual)
    return { of, i, figure, wide, x, at: three.plate(x, 1).x, hue: hues[i] }
  })
  // those of the fewest runs go first, where there is no room for all
  while (all.length && all.reduce((n, l) => n + l.wide, 0) > w - 16)
    all = all.filter((l) => l !== all.reduce((p, n) => (n.of.n < p.of.n ? n : p)))
  all.sort((a, b) => a.at - b.at)
  let edge = 8
  for (const l of all) {
    l.left = Math.max(edge, l.at - l.wide / 2)
    edge = l.left + l.wide
  }
  edge = w - 8
  for (const l of [...all].reverse()) {
    l.left = Math.min(l.left, edge - l.wide)
    edge = l.left
  }
  return all
}
function names(g, all, { h, three }) {
  for (const l of all) {
    const x = l.left + l.wide / 2,
      peak = l.of.curve[Math.round(l.x * STEPS)],
      from = three.at(l.i, l.x, peak * 0.45),
      foot = three.at(l.i, l.x, 0),
      front = three.plate(l.x, 1),
      down = front.y + SCALE + 4,
      to = h - 42
    g.strokeStyle = g.fillStyle = l.hue
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(from.x, from.y)
    // down the hump, along the plate to where the scale says it, and to its name
    g.lineTo(foot.x, foot.y)
    g.lineTo(front.x, front.y)
    g.moveTo(front.x, down)
    g.lineTo(x, to)
    g.stroke()
    g.beginPath()
    g.arc(from.x, from.y, 3, 0, 7)
    g.fill()
    g.textAlign = 'center'
    g.font = `11px ${FONT}`
    g.fillStyle = INK.dim
    g.fillText(l.of.name, x, h - 32)
    g.font = `600 17px ${FONT}`
    g.fillStyle = INK.text
    g.fillText(l.figure, x, h - 14)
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
    if (!d.slow) continue
    // it may lie on a tail of its own color
    g.lineWidth = 1.5
    g.strokeStyle = INK.bright
    g.stroke()
  }
  g.globalAlpha = 1
}
export function words(g, at) {
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  if (footOf(at.w, at.h, at.labels) > SCALE) names(g, seats(g, at), at)
  scale(g, at)
  runs(g, at.dots, at.late)
}
