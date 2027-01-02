// Bloom and Hive: each feature a figure of its own, side by side, as large as they can all be.
//   · bloom   a petal for each agent, clockwise in the order they were sent out, as long as it has worked. The dashed
//     ring is how long its kind usually takes
//   · hive    a cell for each agent, round the middle one, which is the feature itself. It fills as the agent works
import { INK } from '../../lib/palette.js'
import { clamp } from '../../lib/num.js'

/** n figures in w × h, with foot px under each for its name → [{ x, y, size }…] */
function places(n, w, h, foot) {
  let best = 0,
    cols = 1
  for (let c = 1; c <= n; c++) {
    const size = Math.min(w / c, h / Math.ceil(n / c) - foot)
    if (size > best) [best, cols] = [size, c]
  }
  const high = h / Math.ceil(n / cols)
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols),
      across = Math.min(cols, n - row * cols),
      wide = Math.min(w / cols, best * 1.35)
    return {
      x: w / 2 + wide * ((i % cols) - (across - 1) / 2),
      y: high * row + (high - foot) / 2,
      size: best,
      room: wide - 10,
    }
  })
}
const footOf = (w, h, n) => (h < 130 ? 0 : h / Math.ceil(n / Math.max(1, Math.round(w / 200))) > 190 ? 40 : 20)

/** in the middle of a figure: how far a feature is, or of a session how many agents it has at work */
const amount = (f) =>
  !f.begun ? '–' : f.alone ? String(f.agents.filter((a) => a.live).length || '') : `${Math.round(f.level * 100)}%`

function caption(pen, f, x, y, { size, room }, foot) {
  if (size < 60 || !foot) return
  const small = size < 150,
    under = foot >= 40 && !small,
    top = Math.min(y, pen.h - (under ? 32 : 10)),
    o = { align: 'center', weight: 600, size: small ? 11 : 13 },
    color = f.stop && !under ? INK.redHot : !f.begun || f.merged || f.over ? INK.dim : INK.text
  pen.say(pen.fit(f.label, room, o.size, 600), x, top, color, o)
  if (!under) return
  if (f.stop) return pen.needs(x, top + 20, 'center')
  const n = f.agents.filter((a) => a.live).length,
    word =
      f.merged || !f.begun || f.alone
        ? f.word
        : n
          ? `${n} at work`
          : !f.going
            ? 'waiting'
            : f.known
              ? 'between agents'
              : 'planning'
  pen.say(pen.fit(f.several ? `${f.project} · ${word}` : word, room), x, top + 19, f.merged ? INK.green : INK.dim, {
    align: 'center',
  })
}

const TURN = Math.PI * 2
export function bloom(pen, scene) {
  const { g, w, h, dot, text, say, block, faded } = pen,
    { teams, ease, tint, ring, dimmed, hit, colorOf, usual } = scene,
    foot = footOf(w, h, teams.length),
    later = []
  places(teams.length, w, h, foot).forEach((to, i) => {
    const f = teams[i],
      x = ease(`${f.name} bx`, to.x),
      y = ease(`${f.name} by`, to.y),
      R = Math.max(8, ease(`${f.name} br`, to.size / 2 - (to.size > 150 ? 16 : 5), 0)),
      core = R * 0.25,
      rim = R * 0.62, // as long as is usual
      long = rim - core - 3,
      slot = TURN / ease(`${f.name} bn`, Math.max(14, f.agents.length + f.ahead.length)),
      quiet = (f.merged ? 0.55 : 1) * dimmed(f)
    g.setLineDash([3, 4])
    dot(x, y, rim, null, faded(INK.text, 0.28 * dimmed(f)), 1)
    g.setLineDash([])
    const petal = (k, len, fill, stroke) => {
      const a0 = -TURN / 4 + slot * k + 0.02,
        a1 = a0 + Math.max(0.01, slot - 0.04)
      g.beginPath()
      g.arc(x, y, core + 3, a0, a1)
      g.arc(x, y, core + 3 + len, a1, a0, true)
      g.closePath()
      if (fill) {
        g.fillStyle = fill
        g.fill()
      }
      if (stroke) {
        g.strokeStyle = stroke
        g.lineWidth = 1
        g.stroke()
      }
    }
    f.ahead.forEach((a, k) => petal(f.agents.length + k, long, null, faded(colorOf(a.role), 0.28 * quiet)))
    f.agents.forEach((a, k) => {
      const live = ease(`${a.id} bw`, a.live ? 1 : 0, 1),
        most = R - core - 3,
        per = long / usual(a.role),
        len = Math.max(0, ease(`${a.id} bl`, Math.min(Math.max(a.amount * per, 2), most), 0)),
        color = colorOf(a.role),
        alpha = tint(a) * (f.merged ? 0.55 : 1),
        lit = ring(a),
        mid = -TURN / 4 + slot * (k + 0.5),
        [c, s] = [Math.cos(mid), Math.sin(mid)]
      petal(k, len, faded(color, (0.34 + 0.66 * live) * alpha), lit > 0.01 ? faded(INK.bright, lit) : null)
      if (R > 60 && scene.notch) {
        g.strokeStyle = faded(INK.bg, 0.25 + 0.4 * live)
        g.lineWidth = 1
        for (let n = 0; n < a.n; n++) {
          const r = scene.notch(a, n) * per
          if (r > len) break
          g.beginPath()
          g.arc(x, y, core + 3 + r, mid - slot / 2 + 0.02, mid + slot / 2 - 0.02)
          g.stroke()
        }
      }
      for (let r = core + 4; r < core + 4 + Math.max(len, 1); r += 9)
        hit(a, x + c * r, y + s * r, Math.max(2, (r * slot) / 2))
      if (a.live && R > 78 && scene.names)
        later.push(() => {
          const r = core + len + 12
          if (alpha > 0.5)
            say(a.name, x + c * r, y + s * r, INK.text, {
              size: 11,
              align: c > 0.25 ? 'left' : c < -0.25 ? 'right' : 'center',
            })
        })
    })
    const lit = ring(f),
      color = f.stop ? INK.redHot : f.merged ? INK.green : f.color
    dot(x, y, core, INK.bg, faded(color, (f.begun ? 1 : 0.35) * dimmed(f)), 2)
    if (lit > 0.01) dot(x, y, core + 3 * lit, null, faded(INK.bright, lit))
    if (f.begun) hit(f, x, y, core - 2)
    if (R > 26)
      text(amount(f), x, y, faded(f.begun ? INK.text : INK.dim, dimmed(f)), {
        align: 'center',
        weight: 600,
        size: clamp(core * 0.62, 8, 20),
      })
    block(x - core, y - core, x + core, y + core)
    later.push(() => caption(pen, f, x, to.y + to.size / 2 + (to.size > 150 ? 2 : 8), to, foot))
  })
  for (const draw of later) draw()
}

/** where the cells of a honeycomb are, the middle one first and then ring by ring */
const CELLS = (() => {
  const out = [[0, 0]],
    steps = [
      [1, 0],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [0, -1],
      [1, -1],
    ]
  for (let k = 1; k < 10; k++) {
    let [q, r] = [0, -k]
    for (const [a, b] of steps)
      for (let i = 0; i < k; i++) {
        out.push([q, r])
        q += a
        r += b
      }
  }
  return out
})()
const WIDE = Math.sqrt(3)

export function hive(pen, scene) {
  const { g, w, h, text, faded } = pen,
    { teams, ease, tint, ring, dimmed, hit, colorOf, usual } = scene,
    foot = footOf(w, h, teams.length),
    later = []
  const hex = (x, y, r) => {
    g.beginPath()
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k + Math.PI / 6
      g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a))
    }
    g.closePath()
  }
  const outline = (x, y, r, color, width) => {
    hex(x, y, r)
    g.strokeStyle = color
    g.lineWidth = width
    g.stroke()
  }
  places(teams.length, w, h, foot).forEach((to, i) => {
    const f = teams[i],
      all = Math.min(f.agents.length + f.ahead.length, CELLS.length - 1)
    let rings = 2
    while (3 * rings * (rings + 1) < all) rings++
    const R = Math.max(2, ease(`${f.name} hr`, (to.size / 2 - 6) / ((rings + 0.5) * WIDE), 0)),
      x = ease(`${f.name} hx`, to.x),
      y = ease(`${f.name} hy`, to.y),
      r = Math.max(1, R - Math.min(1.5, R * 0.12)),
      spot = (k) => [x + R * WIDE * (CELLS[k][0] + CELLS[k][1] / 2), y + R * 1.5 * CELLS[k][1]]
    f.ahead.forEach((a, k) => {
      if (f.agents.length + 1 + k >= CELLS.length) return
      const [px, py] = spot(f.agents.length + 1 + k)
      hex(px, py, r)
      g.fillStyle = faded(colorOf(a.role), 0.06 * dimmed(f))
      g.fill()
      outline(px, py, r, faded(colorOf(a.role), 0.25 * dimmed(f)), 1)
    })
    f.agents.slice(0, CELLS.length - 1).forEach((a, k) => {
      const [hx, hy] = spot(k + 1),
        px = ease(`${a.id} hx`, hx, x),
        py = ease(`${a.id} hy`, hy, y),
        live = ease(`${a.id} hw`, a.live ? 1 : 0, 1),
        full = ease(`${a.id} hf`, a.live ? clamp(a.amount / usual(a.role), 0.06, 1) : 1, 0),
        alpha = tint(a) * (f.merged ? 0.55 : 1),
        color = colorOf(a.role),
        lit = ring(a)
      hex(px, py, r)
      g.fillStyle = INK.bg
      g.fill()
      g.fillStyle = faded(color, 0.15 * alpha)
      g.fill()
      g.save()
      g.clip()
      g.fillStyle = faded(color, (0.4 + 0.6 * live) * alpha)
      g.fillRect(px - R, py + R - full * R * 2, R * 2, full * R * 2)
      g.restore()
      if (live > 0.05) outline(px, py, r, faded(color, live * alpha), 1.5)
      if (lit > 0.01) outline(px, py, r, faded(INK.bright, lit), 2)
      if (R > 14)
        text(
          a.task ? `T${a.task}` : a.name[0].toUpperCase(),
          px,
          py,
          faded(a.live ? INK.bright : INK.text, (0.55 + 0.45 * live) * alpha),
          {
            align: 'center',
            size: clamp(R * 0.5, 9, 13),
            weight: a.live ? 600 : 400,
          },
        )
      hit(a, px, py, R * 0.8)
    })
    const lit = ring(f)
    hex(x, y, r)
    g.fillStyle = INK.bg
    g.fill()
    const color = f.stop ? INK.redHot : f.merged ? INK.green : f.begun ? f.color : INK.edge
    outline(x, y, r, faded(color, dimmed(f)), Math.min(2, R * 0.2) + lit)
    if (f.begun) hit(f, x, y, R * 0.7)
    if (R > 15)
      text(amount(f), x, y, faded(INK.text, dimmed(f)), {
        align: 'center',
        weight: 600,
        size: clamp(R * 0.48, 8, 14),
      })
    later.push(() => caption(pen, f, x, to.y + to.size / 2 + 4, to, foot))
  })
  for (const draw of later) draw()
}
