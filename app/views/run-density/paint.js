// What Run density draws: the finished runs (ground), and the ones at work over them (dots).
//
//   ground(g, { w, h, past, m, drawn, totals, hue })  → where things are, for the pointer and the dots
//     m: what the runs are held to (MEASURES)
//     { left, up, pw, ph, field, cellAt(x, y), outline(g, cell) }  x, y in the plot's own pixels
//   dots(g, at, dots, { w, near })   dots: [{ x, y, odd, gone, name, path }], in the canvas's pixels
import { INK } from '../../lib/palette.js'
import { STEPS, shade } from '../../lib/heat.js'
import { SHARES, field, placeOf, xOf, yOf } from '../../lib/density.js'

export const FONT = '11px system-ui, sans-serif'
const TIMES = [
    [10, '10 s'],
    [30, '30 s'],
    [60, '1 min'],
    [180, '3 min'],
    [600, '10 min'],
    [1800, '30 min'],
    [3600, '1 h'],
    [10800, '3 h'],
  ],
  FILL = [0.34, 0.22, 0.16, 0.14] // of each line, the innermost first

function axes(g, { left, up, pw, ph, w, h, m }) {
  g.fillStyle = INK.dim
  g.textAlign = 'right'
  let last = Infinity
  for (const n of m.ticks) {
    const y = up + (1 - yOf(n, m)) * ph
    if (last - y < 18) continue
    last = y
    g.fillText(m.tick(n), left - 16, y)
  }
  g.textAlign = 'center'
  let to = -Infinity
  for (const [s, name] of TIMES) {
    const half = g.measureText(name).width / 2,
      x = Math.min(left + xOf(s) * pw, w - 4 - half)
    if (x - half < to) continue
    to = x + half + 14
    g.fillText(name, x, h - 12)
  }
}

/** rows of hexagons over a plot, every other one half a hexagon along: { cells, cellAt, outline, all } */
function comb(points, pw, ph) {
  const r = Math.max(6, Math.min(12, pw / 52)),
    dx = r * Math.sqrt(3),
    dy = r * 1.5,
    rows = Math.floor(ph / dy),
    off = (j) => (j % 2 ? dx / 2 : 0),
    cells = new Map()
  /** the nearest center, of the two rows a place may be in */
  const nearest = (x, y) => {
    const j0 = Math.min(rows, Math.floor(y / dy))
    let best = null
    for (let j = j0; j <= Math.min(rows, j0 + 1); j++) {
      const i = Math.max(0, Math.min(Math.floor((pw - off(j)) / dx), Math.round((x - off(j)) / dx))),
        cx = i * dx + off(j),
        d = Math.hypot(x - cx, y - j * dy)
      if (!best || d < best.d) best = { key: `${i},${j}`, x: cx, y: j * dy, d }
    }
    return best
  }
  for (const { x, y, run } of points) {
    const c = nearest(x, y)
    if (!cells.has(c.key)) cells.set(c.key, { ...c, runs: [] })
    cells.get(c.key).runs.push(run)
  }
  return {
    dx,
    dy,
    cells,
    cellAt: (x, y) => cells.get(nearest(x, y).key) ?? null,
    outline(g, c, less = 0) {
      g.beginPath()
      for (let a = 0; a < 6; a++)
        g.lineTo(c.x + (r - less) * Math.sin((a * Math.PI) / 3), c.y + (r - less) * Math.cos((a * Math.PI) / 3))
      g.closePath()
    },
    *empty() {
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i * dx + off(j) <= pw; i++) if (!cells.has(`${i},${j}`)) yield { x: i * dx + off(j), y: j * dy }
    },
  }
}

function hexagons(g, C, hue) {
  const most = Math.max(1, ...[...C.cells.values()].map((c) => c.runs.length))
  g.fillStyle = INK.bright
  g.globalAlpha = STEPS[0]
  for (const c of C.empty()) {
    C.outline(g, c, 1.1)
    g.fill()
  }
  g.fillStyle = hue
  for (const c of C.cells.values()) {
    g.globalAlpha = STEPS[shade(c.runs.length, most)]
    C.outline(g, c, 1.1)
    g.fill()
  }
}

function contours(g, F, { pw, ph, m }, hue) {
  g.strokeStyle = INK.bright
  g.globalAlpha = 0.06
  g.lineWidth = 1
  g.beginPath()
  for (const [s] of TIMES) {
    const x = Math.round(xOf(s) * pw) + 0.5
    g.moveTo(x, 0)
    g.lineTo(x, ph)
  }
  for (const n of m.ticks) {
    const y = Math.round((1 - yOf(n, m)) * ph) + 0.5
    g.moveTo(0, y)
    g.lineTo(pw, y)
  }
  g.stroke()
  g.save()
  g.beginPath()
  g.rect(0, 0, pw, ph)
  g.clip()
  g.fillStyle = g.strokeStyle = hue
  g.lineJoin = 'round'
  for (let k = SHARES.length - 1; k >= 0; k--) {
    const outer = k === SHARES.length - 1,
      path = new Path2D()
    for (const ring of F.rings(SHARES[k])) {
      ring.forEach(([x, y], i) => path[i ? 'lineTo' : 'moveTo'](x * pw, (1 - y) * ph))
      path.closePath()
    }
    g.globalAlpha = FILL[k]
    g.fill(path, 'evenodd')
    g.globalAlpha = outer ? 0.95 : 0.6
    g.lineWidth = outer ? 1.5 : 1
    g.stroke(path)
  }
  g.restore()
}

/** what each time and each number of calls comes to, along the top and down the right */
function bars(g, points, { pw, ph, up, right }, C, hue) {
  const nx = Math.round(pw / C.dx),
    ny = Math.round(ph / C.dy),
    across = new Array(nx).fill(0),
    down = new Array(ny).fill(0)
  for (const p of points) {
    across[Math.min(nx - 1, Math.floor((p.x / pw) * nx))]++
    down[Math.min(ny - 1, Math.floor((p.y / ph) * ny))]++
  }
  const long = (v, most, room) => v && Math.max(1, (v / most) * room),
    mx = Math.max(...across),
    my = Math.max(...down)
  g.fillStyle = hue
  g.globalAlpha = 0.6
  across.forEach((v, i) => {
    const t = long(v, mx, up - 26)
    g.fillRect((i * pw) / nx, -18 - t, pw / nx - 2, t)
  })
  down.forEach((v, i) => g.fillRect(pw + 18, (i * ph) / ny, long(v, my, right - 26), ph / ny - 2))
}

export function ground(g, { w, h, past, m, drawn, totals, hue }) {
  const sums = totals && w >= 420 && h >= 240,
    left = w < 240 ? 36 : 46,
    right = sums ? 66 : 16,
    up = sums ? 52 : 14,
    pw = w - left - right,
    ph = h - up - 28
  if (pw < 60 || ph < 40) return null
  const spots = past.map((r, i) => placeOf(r, i, m)),
    F = field(spots),
    points = spots.map((p, i) => ({ x: p.x * pw, y: (1 - p.y) * ph, run: past[i] })),
    C = comb(points, pw, ph),
    at = { left, up, pw, ph, w, h, right, m }
  g.font = FONT
  g.textBaseline = 'middle'
  axes(g, at)
  g.save()
  g.translate(left, up)
  if (drawn === 'hexagons') hexagons(g, C, hue)
  else contours(g, F, at, hue)
  if (sums && past.length) bars(g, points, at, C, hue)
  g.restore()
  return { ...at, field: F, cellAt: C.cellAt, outline: C.outline }
}

export function dots(g, at, all, { w, near }) {
  g.font = FONT
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.lineJoin = 'round'
  // the way it came, of those that are unusual and the one pointed at
  for (const d of all) {
    if (!d.odd && d !== near) continue
    g.globalAlpha = (1 - d.gone) * 0.8
    g.strokeStyle = d.odd ? INK.amberSoft : INK.bright
    g.lineWidth = 1.5
    g.beginPath()
    for (const [s, n] of d.path) g.lineTo(at.left + xOf(s) * at.pw, at.up + (1 - yOf(n, at.m)) * at.ph)
    g.lineTo(d.x, d.y)
    g.stroke()
  }
  const taken = []
  for (const d of [...all].sort((a, b) => Number(a.odd) - Number(b.odd))) {
    g.globalAlpha = 1 - d.gone
    g.lineWidth = 4
    g.strokeStyle = INK.bg
    g.beginPath()
    g.arc(d.x, d.y, 4.5, 0, 7)
    g.stroke()
    g.fillStyle = d.odd ? INK.amberSoft : INK.bright
    g.fill()
    if (!d.odd || w <= 420) continue
    const long = g.measureText(d.kind).width,
      x = d.x + 12 + long > w - 6 ? d.x - 11 - long : d.x + 11
    if (taken.some((t) => Math.abs(t.y - d.y) < 14 && x < t.b && x + long > t.a)) continue
    taken.push({ y: d.y, a: x, b: x + long })
    g.strokeText(d.kind, x, d.y)
    g.fillStyle = INK.text
    g.fillText(d.kind, x, d.y)
  }
  g.globalAlpha = 1
}
