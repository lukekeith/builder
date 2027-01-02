// What Running now draws, from rows already worked out (draw.js). Flat: solids, and the same let through.
//
//   paint(g, { w, h, T, x, per, above, scroll, rows, each, drawn, back, lit })
//     T       the moment · x(t) its px, per px a ms
//     above   is a name over what it names, or under it · rows, each: all of them and their heights
//     drawn   those in sight: a row of lib/running-now.js with { y, h, color } and
//               a feature   { level, segs, ahead }   times in minutes from its start · ahead: { path, end, sd } | null
//               the rest    { laid }   { A, steps, bars, agents, lanes }, times in minutes from A; null: not read yet
//     back    T is a while ago: its time is said, in place of now · lit: the key of the row that is pointed at, or null
//   roomOf(h)        px there are for rows
//   under(drawn, y, h)   the one of those drawn at that height, or null
//   agentRoom(h)     how many lines of agents a row that high has room for
//   short(ms)        a length in few letters: 7m, 2h, 3d
import { INK, fade } from '../../lib/palette.js'
import { marksOf, moreOf, outside } from '../../lib/running-now.js'
import { ACTS } from '../../lib/stages.js'
import { clock } from '../../lib/text.js'
import { DAY, HOUR, MINUTE } from '../../schema/units.js'

const TOP = 8, // over the first row
  FOOT = 26, // the times, along the bottom
  NAME = 22, // the gap a name is in
  EDGE = 4, // and the one on a row's other side
  LINE = 3, // a line of an agent
  GREY = INK.grey76

export const roomOf = (h) => Math.max(0, h - FOOT - TOP - 2)
export const under = (drawn, y, h) => (y < h - FOOT && drawn.find((r) => y >= TOP + r.y && y < TOP + r.y + r.h)) || null
export const agentRoom = (h) => Math.max(1, Math.floor((h - NAME - EDGE) / 2 / (LINE + 1)))
export const short = (ms) => {
  const m = Math.max(1, Math.round(ms / MINUTE))
  return m < 60 ? `${m}m` : ms < 2 * DAY ? `${Math.round(ms / HOUR)}h` : `${Math.round(ms / DAY)}d`
}

const font = (size, weight = 400) => `${weight} ${size}px system-ui, sans-serif`
function text(g, s, x, y, { color = INK.text, size = 11, weight = 400, align = 'left', most = Infinity } = {}) {
  g.font = font(size, weight)
  g.textAlign = align
  g.fillStyle = color
  if (g.measureText(s).width > most) {
    while (s.length > 1 && g.measureText(`${s}…`).width > most) s = s.slice(0, -1)
    s += '…'
  }
  g.fillText(s, x, y)
  return g.measureText(s).width
}
function box(g, x, y, w, h, color) {
  g.fillStyle = color
  g.fillRect(x, y, w, h)
}
function line(g, points, color, width) {
  g.beginPath()
  for (const [x, y] of points) g.lineTo(x, y)
  g.strokeStyle = color
  g.lineWidth = width
  g.stroke()
}
/** words on a plate, its left edge or its right one at x → its width */
function tag(g, s, x, y, color, { right = false, h = 18 } = {}) {
  g.font = font(11, 600)
  const w = g.measureText(s).width + 12
  box(g, right ? x - w : x, y - h / 2, w, h, color)
  text(g, s, (right ? x - w : x) + 6, y + 4, { color: INK.bright, weight: 600 })
  return w
}

function times(g, { w, T, x, per }, bottom) {
  const now = x(T)
  for (const t of marksOf(T - now / per, T + (w - now) / per, per)) {
    const at = x(t)
    line(
      g,
      [
        [at, TOP],
        [at, bottom],
      ],
      fade(INK.grey30, 0.35),
      1,
    )
    if (at > 20 && at < w - 20 && Math.abs(at - now) > 34)
      text(g, clock(t), at, bottom + 16, { color: INK.faint, align: 'center' })
  }
}

/** of one that has stopped to ask: red from when it stopped to now, and that it does → px the words end at */
function asking(g, { x, T, till }, y, words = y) {
  line(
    g,
    [
      [x(till), y],
      [x(T), y],
    ],
    INK.redHot,
    2,
  )
  return x(T) + 8 + tag(g, 'needs you', x(T) + 8, words, INK.redHot)
}
/** what came of one that is over: after its end, or past the line at now where it would lie across that */
function ended(g, { x, T, till, mark }, y) {
  g.font = font(11, 600)
  const at = x(till) + 8,
    across = at + g.measureText(mark).width > x(T) - 4
  text(g, mark, across ? x(T) + 8 : at, y + 4, { weight: 600 })
}

function feature(g, row) {
  const { w, x, T, a, till, state, top, base, color, level, segs, ahead } = row,
    at = (min) => x(a + min * MINUTE),
    high = (p) => base - 3 - p * (base - top - 6),
    to = (till - a) / MINUTE,
    here = high(level),
    parts = []
  for (const s of segs) {
    if (s.a >= to) break
    const b = Math.min(s.b, to)
    parts.push({ ...s, b, p1: s.p0 + ((s.p1 - s.p0) * (b - s.a)) / (s.b - s.a) })
  }
  const end = state === 'over' ? x(till) : x(T)
  g.beginPath()
  g.moveTo(at(0), base)
  for (const s of parts) {
    g.lineTo(at(s.a), high(s.p0))
    g.lineTo(at(s.b), high(s.p1))
  }
  if (!parts.length) g.lineTo(at(0), here)
  g.lineTo(end, here)
  g.lineTo(end, base)
  g.fillStyle = fade(color, 0.2)
  g.fill()
  for (const s of parts) {
    const from = at(s.a),
      until = at(s.b)
    if (until < 0) continue
    line(
      g,
      [
        [from, high(s.p0)],
        [until, high(s.p1)],
      ],
      fade(s.c ?? GREY, s.c ? (s.soft ? 0.55 : 1) : 0.45),
      2.5,
    )
    if (s.c) box(g, from, base, Math.max(1, until - from), 3, s.c)
  }
  if (ahead) future(g, row, { at, high })
  if (state === 'over') return ended(g, row, Math.max(here, top + 8))
  let words = x(T) + 8,
    under = here + 15 <= base - 5 ? Math.max(top + 11, here + 15) : here - 7 // clear of the line ahead
  if (state === 'asks') {
    const middle = Math.min(base - 9, Math.max(top + 9, here)) // the plate stays in its row
    words = asking(g, row, here, middle) + 6
    under = middle + 4
  }
  g.beginPath()
  g.arc(x(T), here, 3.5, 0, 7)
  g.fillStyle = INK.bright
  g.fill()
  const wide = text(g, `${Math.round(level * 100)}%`, words, under, { weight: 600 })
  if (!ahead || at(ahead.end) <= w - 8) return
  const rest = `${short((ahead.end - to) * MINUTE)} to go`
  g.font = font(11)
  if (words + wide + 8 + g.measureText(rest).width < w - 12)
    text(g, rest, w - 12, base - 6, { color: INK.dim, align: 'right' })
}

/** the way it may go to its merge, and how sure that is */
function future(g, { base, ahead }, { at, high }) {
  const end = at(ahead.end),
    from = Math.max(at(ahead.path[0].t), at(ahead.end - ahead.sd)) // never before now
  box(g, from, high(1) - 1, at(ahead.end + ahead.sd) - from, 3, fade(INK.green, 0.45))
  line(
    g,
    ahead.path.map(({ t, level }) => [at(t), high(level)]),
    fade(GREY, 0.45),
    1.5,
  )
  line(
    g,
    [
      [end, high(1)],
      [end, base],
    ],
    fade(GREY, 0.3),
    1.5,
  )
  g.beginPath()
  g.arc(end, base, 4, 0, 7)
  g.fillStyle = INK.bg
  g.fill()
  g.strokeStyle = INK.green
  g.lineWidth = 2
  g.stroke()
}

function session(g, row) {
  const { w, x, T, a, till, state, top, base, laid } = row,
    high = base - top,
    middle = top + high / 2
  if (!laid) box(g, x(a), top, Math.max(1, x(till) - x(a)), high, fade(GREY, 0.12))
  else {
    const at = (min) => x(laid.A + min * MINUTE),
      now = x(T),
      lines = laid.lanes ? laid.lanes * (LINE + 1) + 1 : 0,
      foot = Math.min(5, high / 3)
    for (const s of laid.bars) {
      const from = at(s.a),
        to = Math.min(at(s.b), now)
      if (to >= 0) box(g, from, top + lines, Math.max(1, to - from - 1), high - lines, fade(ACTS[s.act][1], 0.3))
    }
    let last = null // steps on one px are one tick
    for (const s of laid.steps) {
      const px = Math.round(at(s.a))
      if (px === last || px < -2 || px > w) continue
      last = px
      box(g, px, base - foot, 2, foot, ACTS[s.act][1])
    }
    for (const s of laid.agents) {
      const from = at(s.a),
        to = Math.min(at(s.b), now)
      if (to >= 0) box(g, from, top + s.lane * (LINE + 1), Math.max(2, to - from), LINE, s.color)
    }
  }
  if (state === 'asks') asking(g, row, middle)
  if (state === 'over') ended(g, row, middle)
}

export function paint(g, { w, h, T, x, per, above, scroll, rows, each, drawn, back, lit }) {
  const bottom = h - FOOT,
    now = x(T)
  times(g, { w, T, x, per }, bottom)
  g.save()
  g.beginPath()
  g.rect(0, TOP - 2, w, bottom - TOP + 2)
  g.clip()
  for (const r of drawn) {
    const y = TOP + r.y,
      top = y + (above ? NAME : EDGE),
      base = y + r.h - (above ? EDGE : NAME),
      name = above ? y + 15 : base + 17
    if (r.key === lit) box(g, 0, y, w, r.h, fade(INK.bright, 0.05))
    g.globalAlpha = r.state === 'over' ? 0.4 : 1
    box(g, 10, name - 8, 8, 8, r.color)
    text(g, r.name, 24, name, { size: 12, weight: r.kind === 'feature' ? 600 : 400, most: now - 40 })
    const row = { ...r, w, x, T, top, base }
    if (r.kind === 'feature') feature(g, row)
    else session(g, row)
  }
  g.restore()
  line(
    g,
    [
      [now, TOP - 2],
      [now, bottom],
    ],
    INK.bright,
    1.5,
  )
  text(g, back ? clock(T) : 'now', now, bottom + 16, { color: INK.bright, weight: 600, align: 'center' })
  const out = outside(rows, each, scroll, roomOf(h)),
    more = (side, y) => {
      if (out[side].n)
        tag(g, moreOf(out[side], side), w - 8, y, out[side].asks ? INK.redHot : INK.plate, { right: true, h: 20 })
    }
  more('above', TOP + 10)
  more('below', bottom - 14)
}
