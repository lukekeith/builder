// The container a view is tried in (configure.js): a rectangle on the stage, taken by any edge or corner.
//   room: { w, h, x } the stage; x: how much of its left is taken by something else (none, unless it says) · a
//   rectangle: { x, y, w, h }, all in px
export const EDGES = ['n', 'e', 's', 'w', 'ne', 'se', 'sw', 'nw']
export const LEAST = { w: 120, h: 48 },
  MARGIN = 24,
  HEAD = 44 // HEAD: above it there is a line that says its size

import { clamp } from '../../lib/num.js'
const within = (v, lo, hi) => clamp(v, lo, Math.max(lo, hi)) // where there is no room, the least it may be
/** a size put on the stage: no bigger than it, in the middle — or where it was, as far as it still fits there */
export function placed({ w, h }, room, at = null) {
  const left = room.x ?? 0
  const W = Math.round(within(w, LEAST.w, room.w - left - 2 * MARGIN)),
    H = Math.round(within(h, LEAST.h, room.h - HEAD - MARGIN))
  return {
    x: Math.round(within(at?.x ?? (left + room.w - W) / 2, left + MARGIN, room.w - MARGIN - W)),
    y: Math.round(within(at?.y ?? HEAD + (room.h - HEAD - MARGIN - H) / 2, HEAD, room.h - MARGIN - H)),
    w: W,
    h: H,
  }
}
/** the edge moved by dx, dy: the one across from it stays where it is */
export function resized(r, edge, dx, dy, room) {
  let { x, y } = r,
    right = x + r.w,
    foot = y + r.h
  if (edge.includes('e')) right = within(right + dx, x + LEAST.w, room.w - MARGIN)
  if (edge.includes('w')) x = Math.min(right - LEAST.w, Math.max((room.x ?? 0) + MARGIN, x + dx))
  if (edge.includes('s')) foot = within(foot + dy, y + LEAST.h, room.h - MARGIN)
  if (edge.includes('n')) y = Math.min(foot - LEAST.h, Math.max(HEAD, y + dy))
  return { x: Math.round(x), y: Math.round(y), w: Math.round(right - x), h: Math.round(foot - y) }
}
/** '900x420' → { w, h }, or null */
export const sizeOf = (text) => {
  const m = /^(\d{2,4})x(\d{2,4})$/.exec(text ?? '')
  return m ? { w: +m[1], h: +m[2] } : null
}
