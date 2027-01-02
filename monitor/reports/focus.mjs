// Where the time, spend and commits went, by project and feature, for the Focus view.
//
//   focusOf(db, { agents, now, commits })
import { bucketsOf } from '../../app/lib/buckets.js'
import { ACTS } from '../../app/lib/work.js'
import { about, projectNames } from './tokens.mjs'
import { atWork, pour } from './shares.mjs'
import { beganAt, KEPT } from './kpis/rows.mjs'
import { HOUR, PERIODS as LENGTHS } from '../../app/schema/units.js'

const PERIODS = LENGTHS.map(([days]) => days)

/**
 * Where the time, spend, tokens and commits of each period went, for the treemap (app/lib/treemap.js puts them
 * together any way it is asked): { now, 1: { had, rows }, 7: … }, a row for each project, feature, kind of work and
 * model that had some: { project, feature, work, model, time, spend, tokens, commits, was: { the same, in the period
 * before }, act }.
 *   had    is the period before on record: { time, spend, tokens, commits }
 *   time   hours, shared out: where several are at work at once an hour is one hour, the projects' an equal part each,
 *          and
 *          in a project its agents' — so any grouping of the rows adds up to the time something was being worked on
 *   act    how its hours went, in the order of ACTS (app/lib/work.js)
 * Spend is that of headless runs, as the KPI's is; commits are known by their project alone. The rest that can be
 * counted (tool calls, lines, files…) is counts.mjs's, by the names of the KPIs; reading: those of them still being
 * counted for the first time.
 */
export function focusOf(db, { agents, now = Date.now(), commits = null }) {
  const who = about(db),
    names = projectNames(db),
    first = beganAt(db, now) - KEPT
  const spans = PERIODS.map((d) => {
    const b = bucketsOf(d, now),
      a = b.at[0] - 1,
      before = b.before[0] - 1
    return { d, a, before, then: now - (b.at[0] - b.before[0]) - 1 }
  })
  const cuts = spans.flatMap((p) => [
    [p.a, now],
    [p.before, p.then],
  ])
  const all = spans.map(() => new Map()),
    KEYS = ['project', 'feature', 'work', 'model']
  const row = (i, x) => {
    const k = KEYS.map((n) => x[n] ?? '').join('\n'),
      m = all[i]
    return m.get(k) ?? m.set(k, { ...Object.fromEntries(KEYS.map((n) => [n, x[n] ?? null])), was: {} }).get(k)
  }
  /** v of a measure, for the i-th of cuts: an even one is a period, the odd one after it the period before */
  const add = (i, x, key, v) => {
    const r = row(i >> 1, x),
      o = i & 1 ? r.was : r
    o[key] = (o[key] ?? 0) + v
    return r
  }
  const events = (key, t, x, v) => {
    for (let i = 0; i < cuts.length; i++) if (t > cuts[i][0] && t <= cuts[i][1]) add(i, x, key, v)
  }

  const counts = pour(
    db,
    { who, names, cuts, now, commits, from: (t) => Math.max(t, first) },
    { event: events, whole: (key, i, x, n) => add(i, x, key, n) },
  )
  const { shared, own } = atWork(db, { who, cuts, now })
  const calls = agents.callTimes(spans.map((p) => p.a))
  for (const [id, s] of shared)
    for (let i = 0; i < cuts.length; i++) {
      if (!s[i]) continue
      const r = add(i, who.get(id), 'time', s[i] / HOUR)
      if (i & 1) continue
      const c = [...(calls.get(id)?.[i >> 1] ?? ACTS.map(() => 0))],
        used = c.reduce((x, y) => x + y, 0),
        mine = own.get(id)[i] // calls made side by side can come to more than the time there was
      c[0] = Math.max(0, mine - used)
      const sum = c.reduce((x, y) => x + y, 0) || 1
      r.act ??= ACTS.map(() => 0)
      c.forEach((v, k) => {
        r.act[k] += (s[i] / HOUR) * (v / sum)
      })
    }
  const since = {
      time: first,
      spend: first,
      tokens: db.get('select 1 x from agent where counted is null limit 1') ? Infinity : first,
      commits: commits ? 0 : Infinity,
      ...counts.since,
    },
    round = (v) => +v.toPrecision(5)
  return {
    now,
    reading: counts.reading,
    ...Object.fromEntries(
      spans.map((p, i) => [
        p.d,
        {
          had: Object.fromEntries(Object.entries(since).map(([k, t]) => [k, t <= p.before + 1])),
          rows: [...all[i].values()].map((r) => ({
            ...r,
            ...Object.fromEntries(
              Object.keys(since)
                .filter((k) => r[k])
                .map((k) => [k, round(r[k])]),
            ),
            was: Object.fromEntries(Object.entries(r.was).map(([k, v]) => [k, round(v)])),
            ...(r.act ? { act: r.act.map((v) => +v.toPrecision(3)) } : null),
          })),
        },
      ]),
    ),
  }
}
