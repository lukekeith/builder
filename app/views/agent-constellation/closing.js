// Closing in: every feature on one circle. It starts at the rim and works its way in, to the ring that is main; its
// agents stay beside its line where they were sent out, on the ring it was at.
import { INK } from '../../lib/palette.js'
import { clamp } from '../../lib/num.js'
import { seats, sideOf } from '../../lib/constellation.js'

const HUB = 0.13 // the radius of main, of the whole
const LEAST = 0.035 // no agent is nearer the rim than this, or it would be over it

export function closing(pen, scene) {
  const { g, w, h, dot, line, arc, say, block, text, faded } = pen,
    { teams, ease, tint, ring, dimmed, hit, calls, colorOf } = scene,
    small = Math.min(w / 1.5, h) < 290,
    named = w > 240 && h > 150,
    size = small ? 11 : 13,
    longest = Math.max(0, ...teams.map((f) => pen.wide(f.name, size, 600))),
    aside = named ? clamp(longest + 22, 60, w * 0.27) : 12,
    over = named ? (small ? 20 : 34) : 10,
    R = Math.max(30, Math.min(h / 2 - over, w / 2 - aside)),
    cx = w / 2,
    cy = h / 2,
    hub = small ? 0.15 : HUB,
    slice = ease('slice', (Math.PI * 2) / teams.length),
    first = teams.length > 1 ? 0.5 : 0, // where the first line is, in slices from the top: one alone points up
    spread = clamp(Math.sqrt(6 / teams.length), 1, 1.7), // fewer have more room
    far = (p) => R * (hub + (1 - hub) * (1 - p)),
    at = (r, angle) => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r],
    later = [] // over everything else

  for (const p of [0, 0.25, 0.5, 0.75]) arc(cx, cy, far(p), 0, 7, faded(INK.bright, p ? 0.07 : 0.14))
  teams.forEach((f, i) => {
    const mid = ease(`${f.name} turn`, -Math.PI / 2 + ((Math.PI * 2) / teams.length) * (i + first)),
      p = ease(`${f.name} level`, f.level),
      on = ease(`${f.name} on`, f.begun ? 1 : 0, 0),
      out = ease(`${f.name} out`, f.merged ? 1 : 0),
      seen = on * dimmed(f),
      dim = (1 - out * 0.65) * seen,
      r = far(p),
      head = at(r, mid),
      color = f.stop ? INK.redHot : f.color,
      side = Math.cos(mid),
      edge = (way, r) => mid + (way * slice) / 2 - (teams.length > 1 ? (way * 1.5) / r : 0)
    if (named) nameOf(f, mid, side)
    if (f.begun) block(head[0] - 7, head[1] - 7, head[0] + 7, head[1] + 7)

    // the way it has come is filled
    if (r < R) {
      g.beginPath()
      g.arc(cx, cy, R, edge(-1, R), edge(1, R))
      g.arc(cx, cy, r, edge(1, r), edge(-1, r), true)
      g.closePath()
      g.fillStyle = faded(color, 0.1 * on * (1 - out * 0.6))
      g.fill()
      arc(cx, cy, r, edge(-1, r), edge(1, r), faded(color, 0.75 * on * (1 - out)), 2)
    }
    line(at(R, mid), head, faded(INK.text, 0.55 * dim), 2)
    if (!f.merged) line(head, at(far(1), mid), faded(INK.text, 0.16 * dim), 1, [2, 5])
    f.ahead.forEach((x, n) => {
      const q = ease(`${f.name} ahead ${f.ahead.length - n}`, x.p),
        [x0, y0] = at(far(q), mid)
      if (q > p) dot(x0, y0, small ? 1.8 : 2.6, INK.bg, faded(colorOf(x.role), 0.7 * dim), 1.2)
    })

    const room = (r) => {
      const half = (r * slice) / 2,
        gap = Math.min((small ? 16 : 38) * spread, half / 3.5)
      return { gap, most: Math.max(1, Math.floor(half / gap - 0.4)) }
    }
    const rings = f.agents.map((x) => far(Math.max(Math.min(x.p, 0.97), LEAST))),
      seat = seats(
        f.agents.map((x, n) => ({ side: sideOf(x.role), r: rings[n] })),
        { room, near: small ? 7 : 12 },
      )
    f.agents.forEach((x, n) => {
      const r = rings[n],
        { gap } = room(r),
        way = sideOf(x.role),
        turn = (k) => mid + (way * gap * k) / r,
        [hx, hy] = at(r, turn(seat[n].n)),
        live = ease(`${x.id} live`, x.live ? 1 : 0, 0),
        px = ease(`${x.id} x`, hx, head[0]),
        py = ease(`${x.id} y`, hy, head[1]),
        ended = Math.min(gap * 0.42, (small ? 1.5 : 2.2) + Math.sqrt(x.n) * (small ? 0.45 : 0.85)),
        busy = (small ? 4.6 : 7.5) + Math.min(3, x.rate),
        size = ease(`${x.id} r`, x.live ? busy : ended, 0),
        alpha = tint(x) * (1 - out * 0.5) * on,
        color = colorOf(x.role),
        lit = ring(x)
      // the twig it sits on runs along its ring, from the one before it there or from the line
      arc(cx, cy, r, turn(seat[n].from), turn(seat[n].n), faded(color, 0.45 * (1 - live) * alpha))
      if (live > 0.02) {
        line(head, [px, py], faded(color, 0.9 * live * alpha), 2)
        // a call: a short stretch of the line itself, brighter, going back to what sent the agent out
        for (const k of calls(x)) {
          const on = (u) => [px + (head[0] - px) * clamp(u, 0, 1), py + (head[1] - py) * clamp(u, 0, 1)]
          line(on(k - 0.12), on(k + 0.12), faded(INK.bright, 0.9 * live * alpha), 2)
        }
      }
      dot(px, py, size, INK.bg)
      dot(px, py, size, faded(color, (0.5 + 0.5 * live) * alpha))
      if (lit > 0.01) dot(px, py, size + 4 * lit, null, faded(INK.bright, lit))
      hit(x, px, py, size)
      block(px - size, py - size, px + size, py + size)
      if (x.live && named && !small)
        later.push(() => {
          if (alpha < 0.5) return
          const right = px >= head[0],
            o = { size: 11 }
          say(x.name, px + (right ? size + 6 : -size - 6), py, INK.text, {
            ...o,
            align: right ? 'left' : 'right',
          }) ||
            say(x.name, px, py + size + 10, INK.text, {
              ...o,
              align: 'center',
            }) ||
            say(x.name, px, py - size - 10, INK.text, {
              ...o,
              align: 'center',
            })
        })
    })
    if (!f.begun) return
    hit(f, ...head, small ? 4 : 5.5)
    later.push(() => {
      const r = small ? 4 : 5.5,
        lit = ring(f)
      dot(...head, r, INK.bg, faded(INK.text, seen * (1 - out)), 2)
      if (out > 0.01) dot(...head, r, null, faded(INK.green, out * seen), 2)
      if (f.going && !f.merged) dot(...head, small ? 1.5 : 2, faded(INK.text, seen))
      if (lit > 0.01) dot(...head, r + 4 * lit, null, faded(INK.bright, lit))
    })
  })

  /** beside the rim, at the end of its line: the name, and how far it is */
  function nameOf(f, mid, side) {
    const x = cx + side * (R + 12),
      y = cy + Math.sin(mid) * (R + 14),
      align = Math.abs(side) < 0.25 ? 'center' : side > 0 ? 'left' : 'right',
      room = align === 'center' ? w / 2 : (align === 'left' ? w - x : x) - 6,
      quiet = !f.begun || f.merged,
      color = f.stop && (small || align === 'center') ? INK.redHot : quiet ? INK.dim : INK.text,
      two = !small && align !== 'center',
      name = align === 'center' && !small ? `${f.name}  ${f.word}` : f.name
    say(pen.fit(name, room, size, 600), x, two ? y - 8 : y, color, {
      align,
      weight: 600,
      size,
    })
    if (!two) return
    if (f.stop) pen.needs(x, y + 11, align)
    else say(f.word, x, y + 9, f.merged ? INK.green : INK.dim, { align })
  }

  const merged = teams.filter((f) => f.merged).length
  dot(cx, cy, R * hub, INK.bg, faded(INK.green, 0.9), 2)
  const room = R * hub > 30
  text(room ? 'main' : String(merged), cx, cy - (room ? 7 : 0), INK.text, {
    weight: 600,
    size: small ? 11 : 13,
    align: 'center',
  })
  if (room)
    text(`${merged} merged`, cx, cy + 9, merged ? INK.green : INK.dim, {
      size: 11,
      align: 'center',
    })
  block(cx - R * hub, cy - R * hub, cx + R * hub, cy + R * hub)
  for (const draw of later) draw()
}
