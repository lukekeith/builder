// What the KPIs are made of: each lot of rows is read when first asked for, and once in a build. Nothing is written.
//
//   rowsOf(db, { now, commits, lasting })  → of(name): the rows of that name, for this build
//   ROWS        name → how its rows are read, from { db, of, now, commits, lasting }
//   taskKey(r)  a row → its plan's task
//   doneTasks(rows, now)   rows { id, p, f, parent, task, role, b } → Map taskKey → { id, at }: the tasks built
//   beganAt(db, now)       when the monitor began
//
// The KPIs leave throwaway projects out of these; counts.mjs, which uses doneTasks, leaves none out.
import { stretches } from '../../fleets/waits.mjs'
import { THROWAWAY } from '../work.mjs'
import { middle } from './math.mjs'

// the same task given to a second agent is still one
export const taskKey = (r) => `${r.p}|${r.f ?? r.parent}|${r.task}`

/** a task is done by who was last at it; one just heard from may still be at it */
export function doneTasks(rows, now) {
  const done = new Map()
  for (const r of rows) {
    if (r.role === 'fix' || now - r.b <= 120000) continue
    const k = taskKey(r),
      had = done.get(k)
    if (!had || r.b >= had.at) done.set(k, { id: r.id, at: r.b })
  }
  return done
}

// the change log does not go back for ever, so it is written down (monitor.mjs, as it tidies)
export const beganAt = (db, now) => +(db.meta('first_read') ?? db.get('select min(at) t from change')?.t ?? now)

export function rowsOf(db, { now, commits = null, lasting = null }) {
  const had = new Map()
  const of = (name) => {
    if (!had.has(name)) had.set(name, ROWS[name]({ db, of, now, commits, lasting }))
    return had.get(name)
  }
  return of
}

export const ROWS = {
  stretches: ({ db }) =>
    db.all('select a.kind, a.project_id p, s.a, s.b from stretch s join agent a on a.id = s.agent_id'),
  /** what headless runs cost, [t, usd] */
  spend: ({ db }) =>
    db
      .all(
        "select s.step, sum(s.usd) usd from spend s join agent a on a.id = s.agent_id where a.kind != 'session' group by s.step order by s.step",
      )
      .map((r) => [r.step * 6e5, r.usd]),
  landed: ({ db }) =>
    db.all('select landed_at t, picked_up p from feature where landed_at is not null order by landed_at'),
  /** the projects that are only throwaway copies */
  spare: ({ db }) => {
    const paths = db.all('select project_id p, root from project_path'),
      spare = new Set(paths.filter((r) => THROWAWAY.test(r.root)).map((r) => r.p))
    for (const r of paths) if (!THROWAWAY.test(r.root)) spare.delete(r.p)
    return spare
  },
  tasks: ({ db, of, now }) =>
    doneTasks(
      db
        .all(
          "select project_id p, feature f, parent_id parent, task, role, b from agent where role in ('implement', 'fix') and task is not null and b is not null",
        )
        .filter((r) => !of('spare').has(r.p)),
      now,
    ),
  /** the fixes sent out for a task that was built: it did not pass at once */
  fixes: ({ db, of }) =>
    db
      .all(
        "select project_id p, feature f, parent_id parent, task, b t from agent where role = 'fix' and task is not null and b is not null order by b",
      )
      .filter((r) => !of('spare').has(r.p) && of('tasks').has(taskKey(r))),
  started: ({ db, of }) =>
    db
      .all('select kind k, a t, project_id p from agent where a is not null order by a')
      .filter((r) => !of('spare').has(r.p)),
  fleetRuns: ({ db, of }) =>
    db.all('select a t, project_id p from fleet_run order by a').filter((r) => !of('spare').has(r.p)),
  calls: ({ db }) =>
    db
      .all('select a, bins from stretch where bins is not null')
      .flatMap((s) => {
        const b = JSON.parse(s.bins),
          out = []
        for (let i = 0; i < b.length; i += 2) out.push({ t: s.a + b[i] * 30000, n: b[i + 1] })
        return out
      })
      .sort((x, y) => x.t - y.t),
  /** what the fleet was paid for */
  paid: ({ db }) =>
    db.all(
      'select s.step * 600000 t, sum(s.usd) n from spend s join agent a on a.id = s.agent_id where a.fleet = 1 group by 1 order by 1',
    ),
  /** the tasks the fleet built: { t, k, f: its feature, held: a stop for a person was on the way to it } */
  made: ({ db, of }) => {
    const fleet = new Map(
      db
        .all(
          "select distinct project_id p, feature f, task from agent where role = 'implement' and fleet = 1 and task is not null and feature is not null",
        )
        .map((r) => [taskKey(r), `${r.p}|${r.f}`]),
    )
    const made = [...of('tasks')]
      .filter(([k]) => fleet.has(k))
      .map(([k, d]) => ({ t: d.at, k, f: fleet.get(k), held: false }))
      .sort((x, y) => x.t - y.t)
    for (const s of db.all('select project_id p, feature f, at from stop order by at')) {
      const next = made.find((m) => m.f === `${s.p}|${s.f}` && m.t >= s.at)
      if (next) next.held = true
    } // the first task to land after a stop is the one it held up
    return made
  },
  /** when a feature stood still for a person; one left out of the count (ignored) is out of this too */
  waits: ({ db }) =>
    stretches(
      db,
      db.all(
        "select f.id, max(s.at) at from feature f join stop s on s.project_id = f.project_id and s.feature = f.name left join ignored i on i.feature_id = f.id where f.open = 1 and f.status in ('parked', 'failed') group by f.id having i.at is null or i.at < max(s.at)",
      ),
    ),
  /**
   * How near an estimate made when its plan was written came to when each feature merged: [merged, 0…1], the shorter of
   * the two times over the longer. No estimate is kept, so it is made again here from what was known then: the
   * project's features that had landed before this one was picked up — the usual build time a task, and the usual time
   * around the build.
   */
  forecasts: ({ db }) => {
    const build = new Map(
      db
        .all("select feature_id id, sum(b - a) ms from run where stage = 'build' and b is not null group by 1")
        .map((r) => [r.id, r.ms]),
    )
    const fs = db
      .all(
        "select id, project_id p, picked_up a, landed_at b, json_extract(case when json_valid(size) then size end, '$.tasks') tasks from feature where landed_at > picked_up order by landed_at",
      )
      .filter((f) => f.tasks > 0 && build.get(f.id) > 0)
    return fs.flatMap((f) => {
      const had = fs.filter((x) => x.p === f.p && x.b <= f.a)
      if (had.length < 3) return []
      const guess =
          middle(had.map((x) => build.get(x.id) / x.tasks)) * f.tasks +
          middle(had.map((x) => Math.max(0, x.b - x.a - build.get(x.id)))),
        took = f.b - f.a
      return [[f.b, Math.min(guess, took) / Math.max(guess, took)]]
    })
  },
  /** what the steps of the transcripts came to (agents/tally.mjs) */
  tally: ({ db }) =>
    db.all(
      'select step * 600000 t, sum(steps) steps, sum(failed) failed, sum(tests) tests, sum(added) added from tally group by 1 order by 1',
    ),
  files: ({ db }) =>
    db.all(
      "select t.step * 600000 t, a.project_id || '|' || t.file k from touched t join agent a on a.id = t.agent_id order by t.step",
    ),
  /** when what a person asked for was in another project than what they asked for before it */
  switches: ({ db, of }) => {
    let was = null
    return db
      .all(
        "select k.at t, a.project_id p from asked k join agent a on a.id = k.agent_id where a.kind = 'session' order by k.at",
      )
      .filter((r) => !of('spare').has(r.p))
      .filter((r) => {
        const moved = was != null && was !== r.p
        was = r.p
        return moved
      })
  },
  /** what git said, as the build was given it */
  commits: ({ commits }) => commits,
  lasting: ({ lasting }) => lasting,
}
