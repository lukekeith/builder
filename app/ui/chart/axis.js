// Where the marks of an axis go. Each chart draws them its own way.
import { clock, monthDay } from '../../lib/text.js'
import { DAY, HOUR } from '../../schema/units.js'

/** the round step nearest above one */
const roundStep = (raw) => {
  const mag = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
}
/** round values across lo…hi, about n of them */
export const roundValues = (lo, hi, n) => {
  const step = roundStep((hi - lo || Math.abs(hi) || 1) / n),
    out = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step)
    out.push(Math.abs(v) < step * 1e-6 ? 0 : v)
  return out
}
/** up to three round values above nothing, on a scale that ends at top */
export const upTo = (top) => {
  const s = roundStep(top / 3)
  return [s, 2 * s, 3 * s].filter((v) => v <= top * 1.001)
}

const STEPS = [HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 'month', 'quarter', 'year']
/**
 * the marks of time between t0 and t1, at a spacing that leaves room for their names over a width: [when, its name, is
 * it a major one]
 */
export function timeMarks(t0, t1, W) {
  const px = W / (t1 - t0),
    len = (s) => (s === 'month' ? 30.4 * DAY : s === 'quarter' ? 91 * DAY : s === 'year' ? 365 * DAY : s)
  const step = STEPS.find((s) => len(s) * px >= 64) ?? 'year',
    out = []
  const d = new Date(t0)
  if (typeof step === 'string') {
    const m = step === 'month' ? 1 : step === 'quarter' ? 3 : 12
    d.setHours(0, 0, 0, 0)
    d.setDate(1)
    d.setMonth(Math.floor(d.getMonth() / m) * m)
    for (; +d <= t1; d.setMonth(d.getMonth() + m))
      if (+d >= t0)
        out.push([
          +d,
          d.getMonth() === 0 ? String(d.getFullYear()) : d.toLocaleDateString('en-US', { month: 'short' }),
          d.getMonth() === 0,
        ])
  } else if (step >= DAY) {
    d.setHours(0, 0, 0, 0)
    const n = step / DAY,
      day0 = Math.floor((+d - +new Date(d.getFullYear(), 0, 1)) / DAY)
    d.setDate(d.getDate() - (day0 % n))
    for (; +d <= t1; d.setDate(d.getDate() + n)) if (+d >= t0) out.push([+d, monthDay(+d), d.getDate() === 1])
  } else {
    const h = step / HOUR
    d.setMinutes(0, 0, 0)
    d.setHours(Math.floor(d.getHours() / h) * h)
    for (; +d <= t1; d.setHours(d.getHours() + h))
      if (+d >= t0) out.push([+d, d.getHours() === 0 ? monthDay(+d) : clock(+d), d.getHours() === 0])
  }
  return out
}
