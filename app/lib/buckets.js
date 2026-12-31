// The buckets a period is broken down into for a KPI's chart, on the clock and the calendar of this machine: 24 hours
// by
// the hour, 7 and 30 days by the day, 90 days by the week (from Monday). The last one is the hour, day or week it is
// now,
// and is not over. The monitor works the figures out by them (monitor/feeds/kpis.mjs) and the charts name them, so both
// agree.
//
//   bucketsOf(days, now) { by: 'hour' | 'day' | 'week', at: [start, …], end: now, before: [start, …] } before: as many
//   before those
//   nameOf(by, at)         what a bucket is called under a chart: "3 PM" · "Dec 30"
//   rangeOf(figure, i) the time a point covers: "Tue, Dec 30, 3 PM – 4 PM" · "Tue, Dec 30, 12 AM – 11:59 PM" · "Mon,
//   Dec 21 – Sun, Dec 27"
const KINDS = { 1: ['hour', 24], 7: ['day', 7], 30: ['day', 30], 90: ['week', 13] }

/**
 * the start of the bucket that is n before (or after) the one that holds t; by the calendar, so a day the clocks change
 * is still a day
 */
export function startOf(by, t, n = 0) {
  const d = new Date(t)
  if (by === 'hour') {
    d.setMinutes(0, 0, 0)
    return d.getTime() + n * 36e5
  }
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + (by === 'week' ? 7 * n - ((d.getDay() + 6) % 7) : n))
  return d.getTime()
}
export function bucketsOf(days, now = Date.now()) {
  const [by, n] = KINDS[days] ?? ['day', days],
    from = (k) => Array.from({ length: n }, (_, i) => startOf(by, now, i - k))
  return { by, at: from(n - 1), end: now, before: from(2 * n - 1) }
}

const say = (t, o) => new Date(t).toLocaleString(undefined, o)
export const nameOf = (by, at) => say(at, by === 'hour' ? { hour: 'numeric' } : { month: 'short', day: 'numeric' })
const dayOf = (t) => say(t, { weekday: 'short', month: 'short', day: 'numeric' }),
  timeOf = (t) => say(t, new Date(t).getMinutes() ? { hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' })
/**
 * the time a point of the chart covers: figure { by, at, look }, its i-th bucket. look: a point that looks further back
 * than its bucket says so
 */
export function rangeOf({ by, at, look = 0 }, i, now = Date.now()) {
  const last = i === at.length - 1,
    a = at[i],
    b = last ? Math.max(now, a) : at[i + 1],
    end = last ? ' · so far' : ''
  if (look) return `${dayOf(b - look)}, ${timeOf(b - look)} – ${dayOf(b)}, ${timeOf(b)}`
  if (by === 'week' && dayOf(a) !== dayOf(b - 1)) return `${dayOf(a)} – ${dayOf(b - 1)}${end}`
  // a whole day ends at 11:59 PM, not at 12 AM of the next
  return `${dayOf(a)}, ${timeOf(a)} – ${timeOf(by === 'hour' || last ? b : b - 6e4)}${end}`
}
/** how many days there are in a bucket: what a target of so much a day comes to in it */
export const DAYS_IN = { hour: 1 / 24, day: 1, week: 7 }
/** the days a figure is over so far — a week on a Tuesday morning is not seven — and the calendar days it touches */
export const daysSoFar = (at, now = Date.now()) => Math.max(1, (now - at[0]) / 864e5)
export const daysIn = ({ by, at }, now = Date.now()) =>
  by === 'hour' ? 1 : Math.round((startOf('day', now) - at[0]) / 864e5) + 1
export const NOW = { hour: 'now', day: 'today', week: 'this week' }
/** the usual bucket: the average, and for what is counted without the last one, which is not over */
export const usual = (xs, counted) => {
  const l = counted && xs.length > 1 ? xs.slice(0, -1) : xs
  return l.reduce((a, b) => a + b, 0) / l.length
}
