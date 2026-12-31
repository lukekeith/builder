// Text for the screen: escaping, moments, and lengths of time. Each way a length is written has a name of its own, as
// views differ in how exact they need to be; a view that keeps time in other units than these turns its own into them.
import { DAY, HOUR, MINUTE } from '../schema/units.js'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** safe inside HTML and SVG, in text and in an attribute; nothing is '' */
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c])

// a moment (a Date, or epoch ms)
export const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) // 14:05
export const clockSeconds = (t) =>
  new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) // 14:05:09
export const monthDay = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) // Dec 16
export const weekday = (t) =>
  new Date(t).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) // Tue, Dec 16

const two = (n) => String(Math.floor(n)).padStart(2, '0')
// a length of time, in minutes
/** 26 h 05 m · 12 min · 40 s */
export const duration = (m) =>
  m >= 60 ? `${Math.floor(m / 60)} h ${two(m % 60)} m` : m >= 1 ? `${Math.round(m)} min` : `${Math.round(m * 60)} s`
/** the same, in days from the first one on: 1 d 2 h */
export const durationDays = (m) =>
  m >= 1440 ? `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h` : duration(m)

// a length of time, in ms
/** 1 d 2 h · 3 h 05 m · 12 min, and never less than a minute */
export const durationMinutes = (ms) =>
  ms >= DAY
    ? `${Math.floor(ms / DAY)} d ${Math.floor((ms % DAY) / HOUR)} h`
    : ms >= HOUR
      ? `${Math.floor(ms / HOUR)} h ${two((ms % HOUR) / MINUTE)} m`
      : `${Math.max(1, Math.round(ms / MINUTE))} min`

/** a count and what is counted: 1 run · 1,204 runs */
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
