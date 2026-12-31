// Made-up figures for the KPIs (schema/kpi.js): one for every day of the last half year, the same each time. Nothing
// here
// is read from this machine: a KPI's real figure, where the monitor has one, takes its place (stores/domain/kpis.js).
//
//   figure(id, days) { cur, prev, series } for the last `days` days against the `days` before —
//                      series: one value a day
import { KPIS } from '../schema/kpi.js'
import { bucketsOf } from './buckets.js'
const rng = (seed) => {
  let s = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0
  return () =>
    ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)), (s ^= s >>> 16) >>> 0) /
    4294967296
}
const DAYS = 200

// what each is on a usual day · how much the usual day has changed over the half year (+0.4: 40% more now than then) ·
// for one that moves by the second, how: it swings by so much of itself, or climbs to so many minutes and starts over
const USUAL = {
  'agents-now': [6, 0, { swing: 0.45, whole: true }],
  'calls-rate': [42, 0, { swing: 0.5, whole: true }],
  'tokens-rate': [880, 0, { swing: 0.4, whole: true }],
  'spend-rate': [7.4, 0, { swing: 0.35 }],
  'longest-step': [4, 0, { climb: 9 }],
  'active-time': [5.8, 0.35],
  sessions: [3.2, 0.1],
  'agent-runs': [24, 0.6],
  'fleet-runs': [0.7, 0.5],
  'tool-calls': [1450, 0.4],
  spend: [46, 0.45],
  'active-days': [0.86, 0],
  'peak-agents': [5, 0.5],
  commits: [14, 0.4],
  'files-changed': [38, 0.3],
  'lines-added': [1180, 0.3],
  'features-landed': [0.9, 0.7],
  'tasks-done': [9.5, 0.6],
  'test-runs': [41, 0.4],
  'first-pass': [0.78, 0.08],
  'fix-rounds': [0.34, -0.2],
  'failed-steps': [0.046, 0.3],
  'lasting-code': [0.88, 0.03],
  waiting: [38, -0.3],
  'open-waits': [1, 0],
  'lead-time': [262, -0.25],
  forecast: [0.81, 0.1],
  'cost-per-feature': [31, -0.15],
  'focus-share': [0.44, 0.1],
  projects: [3, 0.2],
  switches: [4.2, 0.2],
  'tasks-per-hour': [1.64, 0.2],
  'cost-per-task': [4.8, -0.1],
  response: [14, -0.3],
  leverage: [3.4, 0.5],
  autonomy: [0.71, 0.12],
  parallelism: [2.3, 0.4],
  consistency: [0.86, 0.02],
}
const CATALOG = KPIS.map((k) => {
    const [base, drift, motion] = USUAL[k.id]
    return { ...k, base, drift, motion }
  }),
  byId = Object.fromEntries(CATALOG.map((k) => [k.id, k]))

// one usual day after another: quieter at the weekend, a little noise, drifting to where it is now
const daily = (k) => {
  const r = rng(k.id),
    out = []
  for (let d = 0; d < DAYS; d++) {
    const age = (DAYS - 1 - d) / (DAYS - 1),
      level = k.base * (1 + k.drift * (0.5 - age)),
      dow = (d + 3) % 7,
      off = dow >= 5
    const wave = 1 + 0.18 * Math.sin(d / 9 + k.base),
      noise = 0.65 + r() * 0.7
    const quiet = k.how === 'sum' || k.how === 'days' ? (off ? 0.25 + r() * 0.3 : 1) : 1
    out.push(
      k.how === 'days'
        ? r() < (off ? 0.55 : 0.97)
          ? 1
          : 0
        : k.how === 'rate' || k.how === 'mid'
          ? level * (0.9 + r() * 0.2) * (1 + 0.05 * Math.sin(d / 7))
          : level * wave * noise * quiet,
    )
  }
  return out
}
const SERIES = Object.fromEntries(CATALOG.map((k) => [k.id, daily(k)]))
const mid = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null
}
const over = (k, xs) => {
  const sum = xs.reduce((a, b) => a + b, 0)
  const v =
    k.how === 'sum' || k.how === 'days'
      ? sum
      : k.how === 'max'
        ? Math.max(...xs)
        : k.how === 'mid'
          ? mid(xs)
          : k.how === 'last'
            ? xs.at(-1)
            : sum / xs.length
  return k.unit === 'percent' ? v * 100 : k.unit === 'count' ? Math.round(v) : v
}
// The line of a tile has a value for each bucket of the period (buckets.js), as the real ones do: a day's hours, days,
// or weeks.
/**
 * a day cut into its hours: what is counted is shared out over the hours people work; a rate wanders about its day's
 * value
 */
function hourly(k, v) {
  const r = rng(`fine:${k.id}`),
    counted = k.how === 'sum' || k.how === 'max' || k.how === 'days'
  let drift = 0
  const w = Array.from(
      { length: 24 },
      (_, hour) =>
        Math.max(
          0.02,
          Math.exp(-((hour - 11) ** 2) / 14) + 0.8 * Math.exp(-((hour - 16) ** 2) / 10) + (r() < 0.12 ? 0.5 : 0),
        ) *
        (0.45 + r() * 1.1),
    ),
    sum = w.reduce((a, b) => a + b, 0),
    top = Math.max(...w)
  return w.map((x) =>
    k.how === 'days'
      ? x > 0.3
        ? 1
        : 0
      : k.how === 'max'
        ? Math.round((v * x) / top)
        : counted
          ? (v * x) / sum
          : v * (1 + (drift = drift * 0.7 + (r() - 0.5) * 0.09)),
  )
}
const weekly = (k, xs) =>
  Array.from({ length: Math.floor(xs.length / 7) }, (_, w) => {
    const l = xs.slice(w * 7, w * 7 + 7),
      sum = l.reduce((a, b) => a + b, 0)
    return k.how === 'sum' || k.how === 'days' ? sum : k.how === 'max' ? Math.max(...l) : sum / 7
  })
const cut = (k, all, days, back) => {
  const n = days === 90 ? 91 : days,
    xs = all.slice(all.length - n * (back + 1), all.length - n * back)
  return (days === 1 ? hourly(k, xs[0]) : days === 90 ? weekly(k, xs) : xs).map((v) =>
    k.unit === 'percent' ? v * 100 : v,
  )
}
// a motion KPI's figure at a moment: made of slow and quick waves, the same for the same second — or, for one that
// climbs (a step running long), a count up that starts over when the step ends
export const MOTION = { step: 2000, n: 90 } // a point every two seconds, three minutes of them
const at = (k, ms) => {
  const t = ms / 1000,
    m = k.motion,
    ph = k.base
  if (m.climb) return ((t / 60 + ph) % m.climb) + 0.2 * Math.sin(t / 5)
  const v =
    k.base *
    Math.max(
      0.05,
      1 +
        m.swing * (0.55 * Math.sin(t / 47 + ph) + 0.3 * Math.sin(t / 13 + 2 * ph) + 0.15 * Math.sin(t / 2.9 + 3 * ph)),
    )
  return m.whole ? Math.round(v) : v
}
function moving(k, now = Date.now()) {
  const end = Math.floor(now / MOTION.step) * MOTION.step,
    line = (to, n = MOTION.n) => Array.from({ length: n }, (_, i) => at(k, to - (n - 1 - i) * MOTION.step))
  // the line runs one point past the step that has begun: the chart slides it in over that step, so it is drawn without
  // a jump
  const series = line(end + MOTION.step, MOTION.n + 1),
    span = MOTION.n * MOTION.step
  return {
    days: 1,
    motion: true,
    end,
    cur: at(k, now),
    prev: at(k, now - span),
    series,
    detail: series,
    step: MOTION.step,
    before: line(end - span),
  }
}
export function figure(id, days) {
  if (byId[id].motion) return moving(byId[id])
  const k = byId[id],
    all = SERIES[id],
    n = days === 90 ? 91 : days,
    cur = all.slice(-n),
    prev = all.slice(-2 * n, -n)
  const series = cur.map((v) => (k.unit === 'percent' ? v * 100 : v))
  const { by, at: starts } = bucketsOf(days),
    f = {
      days,
      by,
      at: starts,
      cur: over(k, cur),
      prev: over(k, prev),
      series,
      detail: cut(k, all, days, 0),
      before: cut(k, all, days, 1),
    }
  if (id === 'open-waits') {
    f.cur = 1
    f.prev = 0
    f.detail = f.detail.map((_, i, l) => (i > l.length - 3 || (i * 7) % 11 === 3 ? 1 : 0))
    f.series = f.detail
    f.before = f.detail.map(() => 0)
  }
  return f
}
