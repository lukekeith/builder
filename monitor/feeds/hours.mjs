// When things happen, for the heatmap (app/views/token-heatmap): the last 24 hours by ten minutes and 91 days by the
// hour, for every figure that adds up over them. Tokens have a feed of their own (tokens.mjs), in the same shape.
//
//   hoursOf(db, { now, commits })  → { now, reading: [id], tens: { at: the first, v: { id: [144] } },
//                                      hours: { at: [day, …], v: { id: [[24], …] } } }
//       active-time  hours in which anything was at work: overlapping work counts once, as its KPI has it
//       the rest     by the names of their KPIs (counts.mjs) · reading: being counted for the first time, none said yet
//
// Different files are not in it: one changed in two hours is one of each, and the hours would not add up to a day.
import { startOf } from '../../app/lib/buckets.js'
import { HOUR } from '../../app/schema/units.js'
import { countsOf } from './counts.mjs'
import { about, projectNames } from './tokens.mjs'

const TEN = 600000,
  DAYS = 91
export const WHEN = [
  'active-time',
  'spend',
  'commits',
  'tool-calls',
  'agent-runs',
  'sessions',
  'lines-added',
  'test-runs',
  'failed-steps',
  'tasks-done',
  'features-landed',
]

export function hoursOf(db, { now = Date.now(), commits = null } = {}) {
  const days = Array.from({ length: DAYS }, (_, i) => startOf('day', now, i - DAYS + 1)),
    first = startOf('hour', now) - 23 * HOUR,
    tens = Object.fromEntries(WHEN.map((id) => [id, new Array(144).fill(0)])),
    hours = Object.fromEntries(WHEN.map((id) => [id, days.map(() => new Array(24).fill(0))])),
    names = projectNames(db)
  const add = (id, t, n) => {
    if (t < days[0] || t > now || !hours[id]) return
    const ten = Math.floor((t - first) / TEN)
    if (ten >= 0) tens[id][ten] += n
    let d = Math.min(DAYS - 1, Math.floor((t - days[0]) / (24 * HOUR)))
    if (t < days[d]) d--
    else if (t >= days[d + 1]) d++ // a day the clocks change is not 24 hours
    hours[id][d][new Date(t).getHours()] += n
  }
  const { events, reading } = countsOf(db, {
    who: about(db),
    names,
    cuts: [[days[0] - 1, now]],
    now,
    from: (t) => t,
    fine: true,
  })
  for (const [id, t, , n] of events) add(id, t, n)
  for (const [t, p] of commits ?? []) if (names.has(p)) add('commits', t, 1)
  for (const r of db.all(
    "select s.step, sum(s.usd) usd from spend s join agent a on a.id = s.agent_id where a.kind != 'session' and s.step >= ? group by 1",
    Math.floor(days[0] / TEN),
  ))
    add('spend', r.step * TEN, r.usd)
  // from each moment on, up to where what is under way ends, ten minutes at a time
  let to = days[0]
  for (const s of db.all('select a, b from stretch where b > ? and b > a order by a', days[0]))
    for (let t = Math.max(to, s.a), end = Math.min(s.b, now); t < end; t = to) {
      to = Math.min(end, (Math.floor(t / TEN) + 1) * TEN)
      add('active-time', t, (to - t) / HOUR)
    }
  const round = (v) => +v.toPrecision(5)
  return {
    now,
    reading: reading.filter((id) => WHEN.includes(id)),
    tens: { at: first, v: Object.fromEntries(WHEN.map((id) => [id, tens[id].map(round)])) },
    hours: { at: days, v: Object.fromEntries(WHEN.map((id) => [id, hours[id].map((d) => d.map(round))])) },
  }
}
