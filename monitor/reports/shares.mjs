// What things came to and whose they were, over any stretches of time: for the treemap (focus.mjs) and for the
// bars by the day (daysView). Both say the same of the same time.
//
//   cuts  the stretches [a, b], from just after a up to b · who, names: tokens.mjs about, projectNames
//   pour(db, { who, names, cuts, now, commits, from, only }, { event(key, t, whose, n), whole(key, i, whose, n) })
//        everything but time: tokens, spend, commits and all that is counted (counts.mjs, whose `since` and `reading`
//        it gives). only: the one figure wanted · whole: of the i-th of cuts, for what does not add up from moments
//   atWork(db, { who, cuts, now })  → { shared, own }: agent → ms in each of cuts. shared: among those at work at
//        once, by project and then by agent, so it adds up to the time anything was at work · own: all of its time
//   DAYS  the figures daysView has: the datasets that can be shared out (app/schema/datasets.js)
//   daysView(db, id, { days, now, commits, project })  → { now, measure, by, at: [start, …], reading, rows: { project:
//        [{ name, v: [per bar] }], work, model } }, the largest first: 24 hours by the hour, 7 and 30 days by the day,
//        90 by the week. project: the id of the one whose work it is of; without, of all
import { bucketsOf } from '../../app/lib/buckets.js'
import { workOf } from '../../app/lib/work.js'
import { having } from '../../app/schema/datasets.js'
import { HOUR, MINUTE } from '../../app/schema/units.js'
import { modelOf } from '../agents/tokens.mjs'
import { countsOf } from './counts.mjs'
import { about, place, projectNames, sums } from './tokens.mjs'

const TEN = 10 * MINUTE

export function pour(db, { who, names, cuts, now, commits = null, from = (t) => t, only = null }, { event, whole }) {
  const oldest = Math.min(...cuts.map((c) => c[0])),
    wanted = (key) => !only || only === key
  if (wanted('tokens'))
    for (const r of db.all(
      'select agent_id id, minute, model, out from tokens where minute >= ? and out > 0',
      Math.floor(oldest / MINUTE),
    )) {
      const a = who.get(r.id)
      if (a) event('tokens', r.minute * MINUTE, { ...a, model: r.model }, r.out)
    }
  if (wanted('spend'))
    for (const r of db.all(
      "select s.agent_id id, s.step, s.role, s.model, s.usd, a.kind, run.stage from spend s join agent a on a.id = s.agent_id left join run on run.id = a.run_id where a.kind != 'session' and s.step >= ?",
      Math.floor(oldest / TEN),
    )) {
      const a = who.get(r.id)
      if (a) event('spend', r.step * TEN, { ...a, work: workOf(r), model: modelOf(r.model) }, r.usd)
    }
  if (wanted('commits'))
    for (const [t, p] of commits ?? []) if (names.has(p)) event('commits', t, { project: names.get(p) }, 1)
  const counts = countsOf(db, { who, names, cuts, now, from, only })
  for (const [key, t, x, n] of counts.events) event(key, t, x, n)
  for (const [key, i, x, n] of counts.whole) whole(key, i, x, n)
  return counts
}

export function atWork(db, { who, cuts, now }) {
  const oldest = Math.min(...cuts.map((c) => c[0]))
  // from one moment something started or stopped to the next, shared among those at work in between
  const edges = db
    .all('select agent_id id, a, b from stretch where b > ? and b > a', oldest)
    .filter((s) => who.has(s.id))
    .flatMap((s) => [
      [s.a, 1, s.id],
      [Math.min(s.b, now), -1, s.id],
    ])
    .sort((x, y) => x[0] - y[0])
  const on = new Map(),
    shared = new Map(),
    own = new Map() // project → agent → how many stretches of it are under way
  let last = 0
  for (const [t, d, id] of edges) {
    if (t > last && on.size)
      for (let i = 0; i < cuts.length; i++) {
        const len = Math.min(t, cuts[i][1]) - Math.max(last, cuts[i][0])
        if (len <= 0) continue
        for (const agents of on.values())
          for (const a of agents.keys()) {
            const s = shared.get(a) ?? shared.set(a, new Float64Array(cuts.length)).get(a),
              o = own.get(a) ?? own.set(a, new Float64Array(cuts.length)).get(a)
            s[i] += len / on.size / agents.size
            o[i] += len
          }
      }
    last = t
    const p = who.get(id).pid,
      agents = on.get(p) ?? on.set(p, new Map()).get(p),
      n = (agents.get(id) ?? 0) + d
    if (n > 0) agents.set(id, n)
    else {
      agents.delete(id)
      if (!agents.size) on.delete(p)
    }
  }
  return { shared, own }
}

export const DAYS = having('shares')
export function daysView(db, id, { days = 30, now = Date.now(), commits = null, project = null } = {}) {
  const { by, at } = bucketsOf(days, now),
    cuts = at.map((t, i) => [t - 1, i === at.length - 1 ? now : at[i + 1] - 1]),
    who = about(db),
    names = projectNames(db),
    all = sums(at.length),
    mine = (x) => project == null || x.project === names.get(project)
  let reading = false
  if (id === 'active-time') {
    for (const [agent, ms] of atWork(db, { who, cuts, now }).shared)
      if (mine(who.get(agent))) ms.forEach((v, i) => v && all.add(who.get(agent), i, v / HOUR))
  } else {
    const counts = pour(
      db,
      { who, names, cuts, now, commits, only: id },
      {
        event: (_, t, x, n) => t >= at[0] && t <= now && mine(x) && all.add(x, place(at, t), n),
        whole: (_, i, x, n) => mine(x) && all.add(x, i, n),
      },
    )
    reading = counts.reading.includes(id)
  }
  return { now, measure: id, by, at, reading, rows: all.rows((v) => +v.toPrecision(5)) }
}
