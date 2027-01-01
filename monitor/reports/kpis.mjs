// The KPIs' figures, from the records (docs/specs/2026-12-29-kpi-panels-design.md). Those of this minute are
// agents/pace.mjs's.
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
//                    (agents/tally.mjs). reading: they are still being counted for the first time
//   fix-rounds       fixes sent out for a task, for each task built · tasks-per-hour: tasks built, for each active hour
//   waiting minutes features stood stopped (parked or failed), one waiting now up to now; ignored ones left out
//   response         how long each stop had waited when the feature was taken up again: the median, in minutes
//   forecast         how near an estimate made when its plan was written came to a feature's merge (forecasts, below)
//   cost-per-feature · cost-per-task   what the fleet cost, for each feature it landed and each task it built
//   autonomy         of the tasks the fleet built, the share with no stop for a person on the way to them
//   focus-share · projects   active time by project: the share of the one with the most, and how many had any
//   switches times what a person asked for was in another project than what they asked for before it: the median day
//
//   focusOf(db, { agents, commits }) where the time, spend and commits went, by project and feature, for the Focus view
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { bucketsOf, startOf } from '../../app/lib/buckets.js'
import { ACTS } from '../../app/lib/work.js'
import { about, projectNames } from './tokens.mjs'
import { atWork, pour } from './shares.mjs'
import { THROWAWAY } from './work.mjs'
import { counted, daysOf, figureOf, hours, median, middle, midnight, most, ratio } from './kpis/math.mjs'
import { beganAt, rowsOf, taskKey } from './kpis/rows.mjs'
import { DAY, HOUR, PERIODS as LENGTHS } from '../../app/schema/units.js'

const PERIODS = LENGTHS.map(([days]) => days)
// how long Claude Code keeps a transcript: before the monitor's first reading there is no more than this
const KEPT = 30 * DAY

function kpis(db, now, commits, lasting) {
  const rows = rowsOf(db, { now, commits, lasting }),
    first = beganAt(db, now)
  // what comes from transcripts is whole only from here on
  const from = (t) => (t == null ? null : Math.max(t, first - KEPT))
  const earliest = (xs) => (xs.length ? xs.reduce((m, x) => Math.min(m, x[0]), Infinity) : null)
  const spans = { session: [], work: [] },
    by = new Map() // project → its stretches
  for (const s of rows('stretches')) {
    const span = [s.a, s.b]
    spans[s.kind === 'session' ? 'session' : 'work'].push(span)
    ;(by.get(s.p) ?? by.set(s.p, []).get(s.p)).push(span)
  }
  const every = [...spans.session, ...spans.work],
    seen = from(earliest(every)),
    busy = hours(every, true)
  const spend = rows('spend'),
    landed = rows('landed'),
    fixed = new Set(rows('fixes').map(taskKey))
  const done = [...rows('tasks')].map(([k, d]) => [d.at, k]).sort((a, b) => a[0] - b[0]),
    all = counted(done.map(([t]) => [t, 1])),
    clean = counted(done.map(([t, k]) => [t, fixed.has(k) ? 0 : 1]))
  const out = {
    'active-time': { sum: true, at: busy, since: seen },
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
  Object.assign(out, more(db, { rows, now, from, earliest, every, by, busy, seen, all }))
  // git has all of it
  const mine = rows('commits'),
    kept = rows('lasting')
  if (mine) out.commits = { sum: true, at: counted(mine.map((t) => [t, 1])), since: now - 183 * DAY }
  if (kept === 'reading') out['lasting-code'] = { at: () => null, since: null, reading: true }
  else if (kept) {
    const n = counted(kept.map(([t]) => [t, 1]))
    out['lasting-code'] = { at: ratio(counted(kept), n, 100), n, since: now - 183 * DAY }
  }
  return out
}
/** the rest of them: see the list at the top */
function more(db, { rows, now, from, earliest, every, by, busy, seen, all }) {
  const ones = (list) => counted(list.map((r) => [r.t, r.n ?? 1]))
  const spare = rows('spare'),
    tasks = rows('tasks'),
    landed = rows('landed'),
    started = rows('started'),
    fleets = rows('fleetRuns'),
    calls = rows('calls')
  const active = (a, b) => daysOf(a, b).filter(([x, y]) => busy(x, y) > 0).length
  // by project, for where the attention went
  const each = [...by].filter(([p]) => !spare.has(p)).map(([, l]) => hours(l, true)),
    shares = (a, b) => each.map((h) => h(a, b)).filter((h) => h > 0)
  const paid = rows('paid'),
    made = rows('made'),
    fixes = rows('fixes'),
    waits = rows('waits'),
    answered = waits.filter(([, b]) => b != null).map(([a, b]) => [b, (b - a) / 6e4]),
    stood = hours(waits.map(([a, b]) => [a, b ?? now])),
    near = rows('forecasts'),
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
    'fix-rounds': { at: ratio(ones(fixes), all), since: from(earliest([...tasks.values()].map((d) => [d.at]))) },
    waiting: { sum: true, at: (a, b) => stood(a, b) * 60, since: earliest(waits) },
    response: { at: median(answered), since: earliest(waits) },
    forecast: { at: ratio(counted(near), counted(near.map(([t]) => [t, 1])), 100), since: near[0]?.[0] ?? null },
    'cost-per-feature': { at: ratio(money, landings), over: 7 * DAY, since: paid[0]?.t ?? null },
    'cost-per-task': { at: ratio(money, built), over: 7 * DAY, since: from(paid[0]?.t ?? null) },
    'tasks-per-hour': { at: ratio(all, busy), since: seen },
    autonomy: { at: ratio(ones(made.filter((m) => !m.held)), built, 100), since: from(made[0]?.t ?? null) },
    'focus-share': {
      at: (a, b) => {
        const s = shares(a, b)
        return s.length ? (Math.max(...s) / s.reduce((x, y) => x + y, 0)) * 100 : null
      },
      since: seen,
    },
    projects: { at: (a, b) => shares(a, b).length, over: 0, since: seen },
  }
  // from the steps in the transcripts (agents/tally.mjs): the first time, all of them have to be read again for these
  const steps = ['files-changed', 'lines-added', 'test-runs', 'failed-steps', 'switches']
  if (+(db.meta('untallied') ?? 0) > 0)
    return Object.assign(
      out,
      Object.fromEntries(steps.map((id) => [id, { at: () => null, since: null, reading: true }])),
    )
  const tally = rows('tally'),
    col = (c) => counted(tally.map((r) => [r.t, r[c]])),
    first = from(tally[0]?.t ?? null)
  const files = rows('files'),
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
  const moved = ones(rows('switches'))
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
