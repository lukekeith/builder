// The KPIs' figures, from the records (docs/specs/2026-12-29-kpi-panels-design.md). Those of this minute are
// pace.mjs's.
// A KPI that has none is shown with its sample figure, and the tile says so.
//
//   kpisView(db, { now, commits, lasting })   { now, buckets, kpis: { id: { since, 1: figure, 7: …, 30: …, 90: … } } }
//       figure: { days, cur, prev, detail, before, look } — cur: over the buckets of the period, up to now; prev: over
//       as many before them, up to the same point of the last; or
//       null when the records do not reach back over all of it; detail and before: the line of each, a value for each
//       bucket
//       of the period (figureOf) — buckets: { 1: { by, at }, … }, when each began: by the hour, the day or the week
//   commitsOf(db)                    the person's own commits, from git: [ms, …]; read again at most once a minute
//
// What each is, and what it leaves out:
//   active-time      hours in which anything was at work: overlapping work counts once
//   leverage         hours of headless runs and agents, for each hour of the person's own sessions
//   spend what headless runs recorded as their cost, and one still going an estimate until it does; a session at
//                    the keyboard records one only when it ends, so none of them are in it
//   features-landed  fleet features merged · lead-time: from picked up to merged, the median, in minutes
//   tasks-done       plan tasks built, each counted once, when it was last worked on
//   first-pass       of those, the share no fix was sent out for
//   lasting-code of the code in the person's own commits, the share still there 14 days later: each commit counts the
//                    same, on the day its 14 were up (lasting.mjs); n: how many commits that is. reading: not known yet
//   commits          the person's (git's user.email) in the projects on record, the same commit on two branches once
//   sessions · agent-runs · fleet-runs · tool-calls   how many were started, or made
//   active-days · consistency of the days of the period, those with any work: how many, and what share (of those on
//   record)
//   peak-agents · parallelism   sessions and agents at work at once: the most, and on average while anything was
//   files-changed different files edited or created · lines-added · test-runs · failed-steps: from the transcripts'
//   steps
//                    (collect/tally.mjs). reading: they are still being counted for the first time
//   fix-rounds       fixes sent out for a task, for each task built · tasks-per-hour: tasks built, for each active hour
//   waiting minutes features stood stopped (parked or failed), one waiting now up to now; ignored ones left out
//   response         how long each stop had waited when the feature was taken up again: the median, in minutes
//   forecast         how near an estimate made when its plan was written came to a feature's merge (forecasts, below)
//   cost-per-feature · cost-per-task   what the fleet cost, for each feature it landed and each task it built
//   autonomy         of the tasks the fleet built, the share with no stop for a person on the way to them
//   focus-share · projects   active time by project: the share of the one with the most, and how many had any
//   switches times what a person asked for was in another project than what they asked for before it: the median day
//
//   focusOf(db, { commits })     where the time, spend and commits went, by project and feature, for the Focus view
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { stretches } from './waits.mjs'
import { bucketsOf, startOf } from '../../app/lib/buckets.js'
import { workOf, ACT, ACTS } from '../../app/lib/work.js'
import { modelOf } from '../collect/tokens.mjs'
import { about, projectNames } from './tokens.mjs'
import { countsOf } from './counts.mjs'
import { THROWAWAY } from '../repo/work.mjs'
import { DAY, HOUR, PERIODS as LENGTHS } from '../../app/schema/units.js'

const PERIODS = LENGTHS.map(([days]) => days)
// how long Claude Code keeps a transcript: before the monitor's first reading there is no more than this
const KEPT = 30 * DAY

/** events [t, v] in order of time → what they add up to in a stretch (a, b] */
export function counted(events) {
  const ts = events.map((e) => e[0]),
    sums = [0]
  for (const [, v] of events) sums.push(sums.at(-1) + v)
  const upTo = (t) => {
    let lo = 0,
      hi = ts.length
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (ts[m] <= t) lo = m + 1
      else hi = m
    }
    return lo
  }
  return (a, b) => sums[upTo(b)] - sums[upTo(a)]
}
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
const ratio =
  (num, den, by = 1) =>
  (a, b) => {
    const d = den(a, b)
    return d > 0 ? (num(a, b) / d) * by : null
  }
const median = (samples) => (a, b) => {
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
const midnight = (a) => startOf('day', a + 1) >= a
/**
 * the days from a to b: those of the calendar when a is a midnight, else the 24 hours before b, the 24 before those, …
 * (the last of them what is left)
 */
const daysOf = (a, b) => {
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
const middle = (xs) => {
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

function kpis(db, now, commits, lasting) {
  // kept: the change log does not go back for ever
  if (db.meta('first_read') == null) db.meta('first_read', db.get('select min(at) t from change')?.t ?? now)
  const first = +db.meta('first_read')
  // what comes from transcripts is whole only from here on
  const from = (t) => (t == null ? null : Math.max(t, first - KEPT))
  const earliest = (xs) => (xs.length ? xs.reduce((m, x) => Math.min(m, x[0]), Infinity) : null)
  const spans = { session: [], work: [] }
  for (const s of db.all('select a.kind, s.a, s.b from stretch s join agent a on a.id = s.agent_id'))
    spans[s.kind === 'session' ? 'session' : 'work'].push([s.a, s.b])
  const every = [...spans.session, ...spans.work],
    seen = from(earliest(every))
  const spend = db
    .all(
      "select s.step, sum(s.usd) usd from spend s join agent a on a.id = s.agent_id where a.kind != 'session' group by s.step order by s.step",
    )
    .map((r) => [r.step * 6e5, r.usd])
  const landed = db.all('select landed_at t, picked_up p from feature where landed_at is not null order by landed_at')
  const spare = new Set(
    db
      .all('select project_id p, root from project_path')
      .filter((r) => THROWAWAY.test(r.root))
      .map((r) => r.p),
  )
  for (const r of db.all('select project_id p, root from project_path')) if (!THROWAWAY.test(r.root)) spare.delete(r.p)
  // a task is its plan's: the same task given to a second agent is still one, and a fix sent out for it means it did
  // not pass at once
  const tasks = new Map(),
    fixed = new Set(),
    key = (r) => `${r.p}|${r.f ?? r.parent}|${r.task}`
  for (const r of db.all(
    "select project_id p, feature f, parent_id parent, task, role, b from agent where role in ('implement', 'fix') and task is not null and b is not null",
  )) {
    if (spare.has(r.p)) continue
    if (r.role === 'fix') fixed.add(key(r))
    // one just heard from may still be at it
    else if (now - r.b > 12e4) tasks.set(key(r), Math.max(tasks.get(key(r)) ?? 0, r.b))
  }
  const done = [...tasks].map(([k, t]) => [t, k]).sort((a, b) => a[0] - b[0]),
    all = counted(done.map(([t]) => [t, 1])),
    clean = counted(done.map(([t, k]) => [t, fixed.has(k) ? 0 : 1]))
  const out = {
    'active-time': { sum: true, at: hours(every, true), since: seen },
    leverage: { at: ratio(hours(spans.work), hours(spans.session)), since: seen },
    spend: { sum: true, at: counted(spend), since: from(earliest(spend)) },
    'features-landed': { sum: true, at: counted(landed.map((f) => [f.t, 1])), since: landed[0]?.t ?? null },
    'lead-time': {
      at: median(landed.filter((f) => f.p != null && f.p <= f.t).map((f) => [f.t, (f.t - f.p) / 6e4])),
      since: landed.find((f) => f.p != null)?.t ?? null,
    },
    'tasks-done': { sum: true, at: all, since: from(earliest(done)) },
    'first-pass': { at: ratio(clean, all, 100), since: from(earliest(done)) },
  }
  Object.assign(out, more(db, { now, from, earliest, spans, every, seen, landed, spare, tasks, all }))
  // git has all of it
  if (commits) out.commits = { sum: true, at: counted(commits.map((t) => [t, 1])), since: now - 183 * DAY }
  if (lasting === 'reading') out['lasting-code'] = { at: () => null, since: null, reading: true }
  else if (lasting) {
    const n = counted(lasting.map(([t]) => [t, 1]))
    out['lasting-code'] = { at: ratio(counted(lasting), n, 100), n, since: now - 183 * DAY }
  }
  return out
}
/** the rest of them: see the list at the top */
function more(db, { now, from, earliest, spans, every, seen, landed, spare, tasks, all }) {
  const ones = (rows) => counted(rows.map((r) => [r.t, r.n ?? 1])),
    inside = (r) => !spare.has(r.p)
  const started = db.all('select kind k, a t, project_id p from agent where a is not null order by a').filter(inside),
    fleets = db.all('select a t, project_id p from fleet_run order by a').filter(inside)
  const calls = db
    .all('select a, bins from stretch where bins is not null')
    .flatMap((s) => {
      const b = JSON.parse(s.bins),
        out = []
      for (let i = 0; i < b.length; i += 2) out.push({ t: s.a + b[i] * 30000, n: b[i + 1] })
      return out
    })
    .sort((x, y) => x.t - y.t)
  const busy = hours(every, true),
    active = (a, b) => daysOf(a, b).filter(([x, y]) => busy(x, y) > 0).length
  // by project, for where the attention went
  const by = new Map()
  for (const s of db
    .all('select a.project_id p, s.a, s.b from stretch s join agent a on a.id = s.agent_id')
    .filter(inside))
    (by.get(s.p) ?? by.set(s.p, []).get(s.p)).push([s.a, s.b])
  const each = [...by.values()].map((l) => hours(l, true)),
    shares = (a, b) => each.map((h) => h(a, b)).filter((h) => h > 0)
  // what the fleet was paid for, and what it made
  const paid = db.all(
    'select s.step * 600000 t, sum(s.usd) n from spend s join agent a on a.id = s.agent_id where a.fleet = 1 group by 1 order by 1',
  )
  const fleet = new Map(
    db
      .all(
        "select distinct project_id p, feature f, task from agent where role = 'implement' and fleet = 1 and task is not null and feature is not null",
      )
      .map((r) => [`${r.p}|${r.f}|${r.task}`, `${r.p}|${r.f}`]),
  )
  const made = [...tasks]
      .filter(([k]) => fleet.has(k))
      .map(([k, t]) => ({ t, k, f: fleet.get(k) }))
      .sort((x, y) => x.t - y.t),
    held = new Set()
  for (const s of db.all('select project_id p, feature f, at from stop order by at')) {
    const next = made.find((m) => m.f === `${s.p}|${s.f}` && m.t >= s.at)
    if (next) held.add(next.k)
  } // the first task to land after a stop is the one it held up
  const fixes = db
    .all(
      "select project_id p, feature f, parent_id parent, task, b t from agent where role = 'fix' and task is not null and b is not null order by b",
    )
    .filter((r) => inside(r) && tasks.has(`${r.p}|${r.f ?? r.parent}|${r.task}`))
  // when a feature stood still for a person; one left out of the count (ignored) is out of this too
  const still = db.all(
    "select f.id, max(s.at) at from feature f join stop s on s.project_id = f.project_id and s.feature = f.name left join ignored i on i.feature_id = f.id where f.open = 1 and f.status in ('parked', 'failed') group by f.id having i.at is null or i.at < max(s.at)",
  )
  const waits = stretches(db, still),
    answered = waits.filter(([, b]) => b != null).map(([a, b]) => [b, (b - a) / 6e4]),
    stood = hours(waits.map(([a, b]) => [a, b ?? now]))
  const near = forecasts(db),
    landings = counted(landed.map((f) => [f.t, 1])),
    money = ones(paid),
    built = ones(made)
  const out = {
    sessions: { sum: true, at: ones(started.filter((r) => r.k === 'session')), since: seen },
    'agent-runs': { sum: true, at: ones(started.filter((r) => r.k !== 'session')), since: seen },
    'fleet-runs': { sum: true, at: ones(fleets), since: fleets[0]?.t ?? null },
    'tool-calls': { sum: true, at: ones(calls), since: seen },
    'active-days': { at: active, over: 0, since: seen },
    consistency: {
      at: (a, b) => {
        const t = Math.max(a, Math.min(seen ?? a, b - DAY)),
          of = daysOf(midnight(a) ? startOf('day', t + 1) : t, b).length
        return Math.min(1, active(a, b) / of) * 100
      },
      over: 7 * DAY,
      since: seen,
    },
    'peak-agents': { at: most(every), over: 0, since: seen },
    parallelism: { at: ratio(hours(every), busy), over: 0, since: seen },
    'fix-rounds': { at: ratio(ones(fixes), all), since: from(earliest([...tasks].map(([, t]) => [t]))) },
    waiting: { sum: true, at: (a, b) => stood(a, b) * 60, since: earliest(waits) },
    response: { at: median(answered), since: earliest(waits) },
    forecast: { at: ratio(counted(near), counted(near.map(([t]) => [t, 1])), 100), since: near[0]?.[0] ?? null },
    'cost-per-feature': { at: ratio(money, landings), over: 7 * DAY, since: paid[0]?.t ?? null },
    'cost-per-task': { at: ratio(money, built), over: 7 * DAY, since: from(paid[0]?.t ?? null) },
    'tasks-per-hour': { at: ratio(all, busy), since: seen },
    autonomy: { at: ratio(ones(made.filter((m) => !held.has(m.k))), built, 100), since: from(made[0]?.t ?? null) },
    'focus-share': {
      at: (a, b) => {
        const s = shares(a, b)
        return s.length ? (Math.max(...s) / s.reduce((x, y) => x + y, 0)) * 100 : null
      },
      since: seen,
    },
    projects: { at: (a, b) => shares(a, b).length, over: 0, since: seen },
  }
  // from the steps in the transcripts (collect/tally.mjs): the first time, all of them have to be read again for these
  const steps = ['files-changed', 'lines-added', 'test-runs', 'failed-steps', 'switches']
  if (+(db.meta('untallied') ?? 0) > 0)
    return Object.assign(
      out,
      Object.fromEntries(steps.map((id) => [id, { at: () => null, since: null, reading: true }])),
    )
  const tally = db.all(
      'select step * 600000 t, sum(steps) steps, sum(failed) failed, sum(tests) tests, sum(added) added from tally group by 1 order by 1',
    ),
    col = (c) => counted(tally.map((r) => [r.t, r[c]])),
    first = from(tally[0]?.t ?? null)
  const files = db.all(
      "select t.step * 600000 t, a.project_id || '|' || t.file k from touched t join agent a on a.id = t.agent_id order by t.step",
    ),
    at = files.map((f) => f.t),
    upTo = (t) => {
      let lo = 0,
        hi = at.length
      while (lo < hi) {
        const m = (lo + hi) >> 1
        if (at[m] <= t) lo = m + 1
        else hi = m
      }
      return lo
    }
  let was = null
  const moves = db
      .all(
        "select k.at t, a.project_id p from asked k join agent a on a.id = k.agent_id where a.kind = 'session' order by k.at",
      )
      .filter(inside)
      .filter((r) => {
        const moved = was != null && was !== r.p
        was = r.p
        return moved
      }),
    moved = ones(moves)
  return Object.assign(out, {
    'files-changed': {
      sum: true,
      at: (a, b) => new Set(files.slice(upTo(a), upTo(b)).map((f) => f.k)).size,
      since: first,
    },
    'lines-added': { sum: true, at: col('added'), since: first },
    'test-runs': { sum: true, at: col('tests'), since: first },
    'failed-steps': { at: ratio(col('failed'), col('steps'), 100), since: first },
    switches: {
      at: (a, b) =>
        middle(
          daysOf(a, b)
            .filter(([x, y]) => busy(x, y) > 0)
            .map(([x, y]) => moved(x, y)),
        ),
      since: first,
    },
  })
}

/**
 * How near an estimate made when its plan was written came to when each feature merged: [merged, 0…1], the shorter of
 * the two times over the longer. No estimate is kept, so it is made again here from what was known then: the project's
 * features that had landed before this one was picked up — the usual build time a task, and the usual time around the
 * build.
 */
function forecasts(db) {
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
}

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
export function focusOf(db, { now = Date.now(), commits = null } = {}) {
  const who = about(db),
    names = projectNames(db),
    first = +(db.meta('first_read') ?? now) - KEPT,
    day = 6e4
  const spans = PERIODS.map((d) => {
    const b = bucketsOf(d, now),
      a = b.at[0] - 1,
      before = b.before[0] - 1
    return { d, a, before, then: now - (b.at[0] - b.before[0]) - 1 }
  })
  const cuts = spans.flatMap((p) => [
      [p.a, now],
      [p.before, p.then],
    ]),
    oldest = Math.min(...cuts.map((c) => c[0]))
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

  for (const r of db.all(
    'select agent_id id, minute, model, out from tokens where minute >= ? and out > 0',
    Math.floor(oldest / day),
  )) {
    const a = who.get(r.id)
    if (a) events('tokens', r.minute * day, { ...a, model: r.model }, r.out)
  }
  for (const r of db.all(
    "select s.agent_id id, s.step, s.role, s.model, s.usd, a.kind, run.stage from spend s join agent a on a.id = s.agent_id left join run on run.id = a.run_id where a.kind != 'session' and s.step >= ?",
    Math.floor(oldest / 6e5),
  )) {
    const a = who.get(r.id)
    if (a) events('spend', r.step * 6e5, { ...a, work: workOf(r), model: modelOf(r.model) }, r.usd)
  }
  for (const [t, p] of commits ?? []) if (names.has(p)) events('commits', t, { project: names.get(p) }, 1)
  const counts = countsOf(db, { who, names, cuts, now, from: (t) => Math.max(t, first) })
  for (const [key, t, x, n] of counts.events) events(key, t, x, n)
  for (const [key, i, x, n] of counts.whole) add(i, x, key, n)

  // the hours: from one moment something started or stopped to the next, shared among those at work in between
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
  const calls = new Map() // agent → for each period, the time of its calls by what they were
  for (const r of db.all(
    `select agent_id id, band, ${spans.map((_, i) => `sum(case when at > ? then ms else 0 end) p${i}`).join(', ')} from call where at > ? group by 1, 2`,
    ...spans.map((p) => p.a),
    Math.min(...spans.map((p) => p.a)),
  ))
    if (ACT[r.band]) {
      const c =
        calls.get(r.id) ??
        calls
          .set(
            r.id,
            spans.map(() => new Array(ACTS.length).fill(0)),
          )
          .get(r.id)
      spans.forEach((_, i) => {
        c[i][ACT[r.band]] += r[`p${i}`]
      })
    }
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

export function kpisView(db, { now = Date.now(), commits = null, lasting = null } = {}) {
  const buckets = Object.fromEntries(PERIODS.map((d) => [d, bucketsOf(d, now)]))
  return {
    now,
    buckets: Object.fromEntries(PERIODS.map((d) => [d, { by: buckets[d].by, at: buckets[d].at }])),
    kpis: Object.fromEntries(
      Object.entries(kpis(db, now, commits, lasting)).map(([id, k]) => [
        id,
        { since: k.since, ...Object.fromEntries(PERIODS.map((d) => [d, figureOf(k, d, now, buckets[d])])) },
      ]),
    ),
  }
}

const git = (root, ...args) =>
  new Promise((done) =>
    execFile('git', ['-C', root, ...args], { timeout: 8000, maxBuffer: 32e6 }, (e, out) => done(e ? null : out)),
  )
const read = new WeakMap()
/**
 * when each of the person's commits was made, over the last half year, oldest first; null if no project's git could be
 * read
 */
export const commitsOf = async (db, now) => (await commitsBy(db, now))?.map(([t]) => t) ?? null
/** the same, each with the project it is in: [[ms, project id], …] */
export function commitsBy(db, now = Date.now()) {
  if (db.commits) return Promise.resolve(db.commits) // the sample records'
  const had = read.get(db)
  if (had && now - had.at < 6e4) return had.list
  const list = (async () => {
    const roots = db
        .all('select root, project_id p from project_path')
        .filter((r) => !THROWAWAY.test(r.root) && existsSync(r.root)),
      repos = new Map()
    for (const [dir, p] of await Promise.all(
      roots.map(async (r) => [await git(r.root, 'rev-parse', '--path-format=absolute', '--git-common-dir'), r.p]),
    ))
      if (dir && !repos.has(dir.trim())) repos.set(dir.trim(), p)
    const seen = new Map()
    await Promise.all(
      [...repos].map(async ([dir, p]) => {
        const mail = (await git(dir, 'config', 'user.email'))?.trim()
        const log =
          mail &&
          (await git(
            dir,
            'log',
            '--branches',
            '--remotes',
            '--fixed-strings',
            `--author=<${mail}>`,
            `--since=${Math.floor((now - 185 * DAY) / 1000)}`,
            '--format=%at %s',
          ))
        // rebased or picked onto another branch it has the same author time and subject
        for (const l of (log || '').split('\n')) if (l) seen.set(l, [+l.split(' ', 1)[0] * 1000, p])
      }),
    )
    return repos.size ? [...seen.values()].sort((a, b) => a[0] - b[0]) : null
  })()
  read.set(db, { at: now, list })
  return list
}
