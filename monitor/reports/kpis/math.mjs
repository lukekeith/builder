// The sums the KPIs are made with, over lists already in hand: nothing here reads a record.
//
//   counted, ones, hours, most   what a stretch of time (a, b] holds of events and of stretches
//   earliest, firstAfter     the first moment of some rows; where in a list of moments those after one begin
//   READING                  a KPI still being counted for the first time: said so, never nought
//   ratio, median, middle    a rate of two of those, and the middle of some values
//   midnight, daysOf         the days a stretch of time is made of
//   figureOf(k, days, now)   a KPI over a period: its figure, the one before, and their lines
import { bucketsOf, startOf } from '../../../app/lib/buckets.js'
import { DAY, HOUR } from '../../../app/schema/units.js'

/** events [t, v] in order of time → what they add up to in a stretch (a, b] */
export function counted(events) {
  const ts = events.map((e) => e[0]),
    sums = [0]
  for (const [, v] of events) sums.push(sums.at(-1) + v)
  return (a, b) => sums[firstAfter(ts, b)] - sums[firstAfter(ts, a)]
}
/** how many of the moments, in order, are at or before t: where those after it begin */
export function firstAfter(ts, t) {
  let lo = 0,
    hi = ts.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (ts[m] <= t) lo = m + 1
    else hi = m
  }
  return lo
}
/** events { t, n } → what they add up to in a stretch; one without an n counts once */
export const ones = (list) => counted(list.map((r) => [r.t, r.n ?? 1]))
/** the first moment of rows [t, …]; null when there are none */
export const earliest = (xs) => (xs.length ? xs.reduce((m, x) => Math.min(m, x[0]), Infinity) : null)
export const READING = { at: () => null, since: null, reading: true }
/** stretches [a, b] → how many hours of them fall in a stretch; once: where they overlap they count once */
export function hours(spans, once = false) {
  let xs = spans.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])
  if (once) {
    const out = []
    for (const [a, b] of xs) {
      const l = out.at(-1)
      if (l && a <= l[1]) l[1] = Math.max(l[1], b)
      else out.push([a, b])
    }
    xs = out
  }
  // the hours up to a moment, from where each stretch starts and ends: how many are under way, and what had gone by
  // then
  const edges = xs
      .flatMap(([a, b]) => [
        [a, 1],
        [b, -1],
      ])
      .sort((p, q) => p[0] - q[0]),
    ts = [],
    had = [],
    on = []
  let n = 0,
    sum = 0,
    last = 0
  for (const [t, d] of edges) {
    sum += n * (t - last)
    n += d
    last = t
    ts.push(t)
    had.push(sum)
    on.push(n)
  }
  const upTo = (t) => {
    let lo = 0,
      hi = ts.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (ts[m] <= t) lo = m + 1
      else hi = m
    }
    return lo ? had[lo - 1] + on[lo - 1] * (t - ts[lo - 1]) : 0
  }
  return (a, b) => (upTo(b) - upTo(a)) / HOUR
}
export const ratio =
  (num, den, by = 1) =>
  (a, b) => {
    const d = den(a, b)
    return d > 0 ? (num(a, b) / d) * by : null
  }
export const median = (samples) => (a, b) => {
  const s = samples
    .filter(([t]) => t > a && t <= b)
    .map((x) => x[1])
    .sort((x, y) => x - y)
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null
}

/** the most stretches under way at once in a stretch of time */
export function most(spans) {
  const edges = spans
      .filter(([a, b]) => b > a)
      .flatMap(([a, b]) => [
        [a, 1],
        [b, -1],
      ])
      .sort((p, q) => p[0] - q[0] || p[1] - q[1]),
    ts = edges.map((e) => e[0]),
    on = []
  let n = 0
  for (const [, d] of edges) on.push((n += d))
  return (a, b) => {
    let lo = 0,
      hi = ts.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (ts[m] <= a) lo = m + 1
      else hi = m
    }
    let top = lo ? on[lo - 1] : 0
    for (let i = lo; i < ts.length && ts[i] <= b; i++) top = Math.max(top, on[i])
    return top
  }
}
export const midnight = (a) => startOf('day', a + 1) >= a
/**
 * the days from a to b: those of the calendar when a is a midnight, else the 24 hours before b, the 24 before those, …
 * (the last of them what is left)
 */
export const daysOf = (a, b) => {
  if (midnight(a)) {
    const out = []
    for (let s = startOf('day', a + 1); s < b;) {
      const e = startOf('day', s, 1)
      out.push([s, Math.min(e, b)])
      s = e
    }
    return out
  }
  const n = Math.max(1, Math.ceil((b - a) / DAY - 0.05))
  return Array.from({ length: n }, (_, i) => [i === n - 1 ? a : b - (i + 1) * DAY, b - i * DAY])
}
export const middle = (xs) => {
  const s = [...xs].sort((x, y) => x - y)
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null
}

/**
 * A KPI { at(a, b), sum: is it counted?, over: how far back a point of its line looks at least, since } over the last
 * `days` days. Its line has a value for each bucket of the period (app/lib/buckets.js): what is counted, as much as
 * fell in it; the most of anything, the most in it; a rate or a median, that of the bucket — but an hour holds too few
 * for that, so by the hour it is over the day up to then. look: how far back a point does look, when that is further
 * than its bucket.
 */
export function figureOf(k, days, now, buckets = bucketsOf(days, now)) {
  const start = buckets.at[0] - 1,
    over = k.sum ? 0 : (k.over ?? (buckets.by === 'hour' ? DAY : 0))
  const line = (at, end) => {
    // what is counted is counted after a and up to b: a millisecond back, so that what is on the hour itself is in the
    // hour it begins
    const xs = at.map((a, i) => {
      const e = Math.min(at[i + 1] ?? end, now),
        b = e === now ? e : e - 1
      return k.at(over ? Math.min(a - 1, b - over) : a - 1, b)
    })
    const first = xs.find((v) => v != null)
    if (first === undefined) return []
    let had = first // nothing to take a rate of: it stands where it stood
    return xs.map((v) => +(had = v ?? had).toPrecision(6))
  }
  const covered = k.since != null && k.since <= buckets.before[0],
    width = buckets.at[1] - buckets.at[0]
  return {
    days,
    cur: k.at(start, now),
    prev: covered ? k.at(buckets.before[0] - 1, now - (buckets.at[0] - buckets.before[0]) - 1) : null,
    detail: line(buckets.at, now),
    before: covered ? line(buckets.before, buckets.at[0]) : [],
    ...(over > width * 1.1 ? { look: over } : null),
    ...(k.n ? { n: k.n(start, now) } : k.reading ? { reading: true } : null),
  }
}
