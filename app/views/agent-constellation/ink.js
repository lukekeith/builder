// What the layouts draw with, and how things glide to where they belong.
import { fade, INK } from '../../lib/palette.js'

const font = (size, weight) => `${weight} ${size}px system-ui, sans-serif`

/** g: a canvas context. Words give way: what say() writes never covers what is written, or blocked, already */
export function ink({ g, w, h }) {
  const taken = []
  const wide = (s, size = 12, weight = 400) => {
    g.font = font(size, weight)
    return g.measureText(s).width
  }
  const text = (s, x, y, color, { weight = 400, size = 12, align = 'left' } = {}) => {
    g.font = font(size, weight)
    g.textAlign = align
    g.textBaseline = 'middle'
    g.fillStyle = color
    g.fillText(s, x, y)
  }
  const block = (x0, y0, x1, y1) => taken.push([x0, y0, x1, y1])
  const dot = (x, y, r, fill, stroke, width = 1.5) => {
    g.beginPath()
    g.arc(x, y, Math.max(0, r), 0, 7)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (stroke) {
      g.strokeStyle = stroke
      g.lineWidth = width
      g.stroke()
    }
  }
  return {
    g,
    w,
    h,
    wide,
    text,
    block,
    dot,
    /** as much of it as there is room for */
    fit(s, room, size, weight) {
      if (wide(s, size, weight) <= room) return s
      let n = s.length
      while (n > 1 && wide(s.slice(0, n) + '…', size, weight) > room) n--
      return s.slice(0, n) + '…'
    },
    say(s, x, y, color, { size = 12, weight = 400, align = 'left' } = {}) {
      const long = wide(s, size, weight),
        x0 = align === 'right' ? x - long : align === 'center' ? x - long / 2 : x,
        b = [x0 - 3, y - size * 0.65, x0 + long + 3, y + size * 0.65]
      if (b[0] < 0 || b[1] < 0 || b[2] > w || b[3] > h) return false
      if (taken.some((a) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1])) return false
      block(...b)
      text(s, x, y, color, { size, weight, align })
      return true
    },
    line(from, to, color, width = 1, dash = []) {
      g.beginPath()
      g.moveTo(...from)
      g.lineTo(...to)
      g.strokeStyle = color
      g.lineWidth = width
      g.setLineDash(dash)
      g.stroke()
      g.setLineDash([])
    },
    /** part of a circle, from one angle to another */
    arc(x, y, r, a0, a1, color, width = 1) {
      g.beginPath()
      g.arc(x, y, Math.max(0, r), Math.min(a0, a1), Math.max(a0, a1))
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke()
    },
    /** it has stopped for a person */
    needs(x, y, align) {
      const long = 66,
        x0 = align === 'right' ? x - long : align === 'center' ? x - long / 2 : x
      g.fillStyle = INK.redHot
      g.fillRect(x0, y - 9, long, 18)
      text('needs you', x0 + long / 2, y, INK.bright, {
        weight: 600,
        align: 'center',
      })
      block(x0 - 3, y - 11, x0 + long + 3, y + 11)
    },
    faded: fade,
  }
}

const PACE = 160 // ms: in this long it covers two thirds of what is left
const FRAME = 34 // ms: the most one drawing counts for. The one before may be long ago, when nothing moved
/**
 * Numbers that glide: ease(key, to, from) is where that one is now, on its way to `to`; from: where it starts when
 * it is new. What a drawing did not ask for is forgotten.
 */
export function glide() {
  const held = new Map()
  let share = 1,
    used = new Set(),
    moving = false
  return {
    /** before a drawing: ms since the last one, still: nothing glides */
    start(ms, still) {
      share = still || !held.size ? 1 : 1 - Math.exp(-Math.min(ms, FRAME) / PACE)
      used = new Set()
      moving = false
    },
    ease(key, to, from = to) {
      const was = held.has(key) ? held.get(key) : from,
        near = Math.abs(to - was) < 0.002,
        now = near ? to : was + (to - was) * share
      if (!near && share < 1) moving = true
      used.add(key)
      held.set(key, now)
      return now
    },
    end() {
      for (const key of held.keys()) if (!used.has(key)) held.delete(key)
    },
    get moving() {
      return moving
    },
  }
}
