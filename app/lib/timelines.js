// The timelines of a dashboard, and what they are to one another (views/timeline/draw.js). Each shows a stretch of
// time — its window — and they all read one clock. A longer one can draw the windows of the shorter ones, and move
// them.
//
//   a timeline, in the session's list (observed, stores/session/timelines.js): { id: its panel's, title, home: how long
//   it is set to show (ms),
//       span: how long it shows now (zoomed, or home), end: where its window ends (ms; null: at now), zoom: can it be
//       zoomed? }
//
//   timelineOf(id, { title, params })   what a panel's settings make it
//   timelinesIn(leaves)                 those of a layout's leaves: [{ m, params, title, id }]
//   shownOn(self, all, hidden) the others whose windows self draws, longest first: the shorter ones, less those hidden
//   placed(t, end, live)                an end for its window: null where it reaches now
//   carried(t, all, live) the longer ones, moved no more than they must be for t's
//                                       window to be on them: [[id, end]]
//   zoomed(t, span, at, f, live) { span, end } for a window that long with the
//                                       moment `at` staying a share f across it
//   ticks(t0, t1, W)                    the lines to draw over a width: [{ t, day: a midnight?, named }]
import { DAY, HOUR, MINUTE as MIN } from '../schema/units.js'

/** the id of the view that is one (views/timeline/view.js) */
export const TIMELINE = '25fccdb4-1f0e-4e86-9b75-11b7a73149a1',
  LEAST = 10 * MIN,
  MOST = 90 * DAY
const UNIT = { m: MIN, h: HOUR, d: DAY }

export const spanOf = (text) => {
  const m = /^(\d+(?:\.\d+)?)([mhd])$/.exec(text ?? '')
  return m && +m[1] > 0 ? +m[1] * UNIT[m[2]] : null
}
const some = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
export function spanName(ms) {
  if (ms > DAY * 1.5) return some(+(ms / DAY).toFixed(ms < 10 * DAY ? 1 : 0), 'day')
  if (ms >= HOUR) {
    const h = Math.floor(ms / HOUR + 1e-6),
      m = Math.round((ms - h * HOUR) / MIN)
    return m && m < 60 ? `${h} h ${m} min` : some(Math.round(ms / HOUR), 'hour')
  }
  return `${Math.round(ms / MIN)} min`
}
/**
 * its settings, as they were once written: a long view was a kind of its own (?overview=30d), with no controls and a
 * playhead only to look at
 */
export const settingsOf = (p = {}) =>
  p.overview
    ? {
        span: p.overview,
        controls: 'none',
        head: 'show',
        ...Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'overview')),
      }
    : p
/** @param {string} id @param {{ title?: string, params?: any }} [of] */
export function timelineOf(id, { title = '', params } = {}) {
  const p = settingsOf(params ?? {}),
    home = spanOf(p.span) ?? 12 * HOUR
  return { id, title: title || '', home, span: home, end: null, zoom: p.zoom !== 'off' }
}
export const timelinesIn = (leaves) => leaves.filter((c) => c.m === TIMELINE).map((c) => timelineOf(c.id, c))
export const nameOf = (t) => t.title || spanName(t.span)

export const shownOn = (self, all, hidden = []) =>
  all.filter((t) => t.id !== self.id && t.span < self.span && !hidden.includes(t.id)).sort((a, b) => b.span - a.span)
export const placed = (t, end, live) => (end == null || end >= live - Math.max(1500, t.span / 1000) ? null : end)
export function carried(t, all, live) {
  const b = t.end ?? live,
    a = b - t.span,
    out = []
  for (const o of all) {
    if (o.id === t.id || o.span <= t.span) continue
    const ob = o.end ?? live
    if (a < ob - o.span) out.push([o.id, placed(o, a + o.span, live)])
    else if (b > ob) out.push([o.id, placed(o, b, live)])
  }
  return out
}
export function zoomed(t, span, at, f, live) {
  const to = Math.max(LEAST, Math.min(Math.max(MOST, t.home), span))
  return { span: to, end: placed({ span: to }, at + (1 - f) * to, live) }
}

const STEPS = [1, 5, 10, 30, 60, 180, 360, 720].map((m) => m * MIN),
  DAYS = [1, 2, 7, 14, 30]
export function ticks(t0, t1, W) {
  const px = W / (t1 - t0),
    step = STEPS.find((s) => s * px >= 8) ?? null,
    named = STEPS.find((s) => s >= (step ?? 0) && s * px >= 40) ?? null,
    out = []
  const d = new Date(t0)
  d.setHours(0, 0, 0, 0)
  const every = DAYS.find((n) => n * DAY * px >= 54) ?? 90,
    thin = DAY * px >= 3 // a day every so many named; and every day a line, unless they would run together
  for (; +d < t1; d.setDate(d.getDate() + 1)) {
    // the same days whatever the window: it does not flicker as it moves
    const nth = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY) % every === 0
    if (+d > t0 && (thin || nth)) out.push({ t: +d, day: true, named: nth })
    if (step)
      for (let m = step; m < DAY; m += step) {
        const t = +new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, m / MIN)
        if (t > t0 && t < t1) out.push({ t, day: false, named: !!named && m % named === 0 })
      }
  }
  return out
}
