// The KPIs' figures, from the records (docs/specs/2026-12-29-kpi-panels-design.md). A KPI that is not here has no real
// figure yet: the dashboard shows its sample one, and says so on the tile.
//
//   kpisView(db, { now, commits, lasting })   { now, kpis: { id: { since, 1: figure, 7: …, 30: …, 90: … } } }
//       figure: { days, cur, prev, step, detail, before } — cur: the last `days` × 24 hours; prev: as long before that, or
//       null when the records do not reach back over all of it; detail and before: the line of each, a value a step —
//       what is counted as its pace by the day, a rate or a median over the hours up to that step (WINDOW)
//   commitsOf(db)                    the person's own commits, from git: [ms, …]; read again at most once a minute
//
// What each is, and what it leaves out:
//   active-time      hours in which anything was at work: overlapping work counts once
//   leverage         hours of headless runs and agents, for each hour of the person's own sessions
//   spend            what headless runs recorded as their cost, and one still going an estimate until it does; a session at
//                    the keyboard records none, so it is not in it
//   features-landed  fleet features merged · lead-time: from picked up to merged, the median, in minutes
//   tasks-done       plan tasks built, each counted once, when it was last worked on
//   first-pass       of those, the share no fix was sent out for
//   lasting-code     of the code in the person's own commits, the share still there 14 days later: each commit counts the
//                    same, on the day its 14 were up (lasting.mjs); n: how many commits that is. reading: not known yet
//   commits          the person's (git's user.email) in the projects on record, the same commit on two branches once
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'

const DAY = 864e5, HOUR = 36e5, PERIODS = [1, 7, 30, 90]
export const STEPS = { 1: 24, 7: 12, 30: 4, 90: 2 } // steps to a day, for each period
const WINDOW = { 1: DAY, 7: 2 * DAY, 30: 3 * DAY, 90: 7 * DAY } // a rate at a step is over this long up to it: one step holds too few to be a rate of anything
const KEPT = 30 * DAY // how long Claude Code keeps a transcript: before the monitor's first reading there is no more than this
export const THROWAWAY = /^\/(private\/)?(tmp|var\/folders)\// // copies made for a test or a benchmark

/** events [t, v] in order of time → what they add up to in a stretch (a, b] */
export function counted(events) {
  const ts = events.map((e) => e[0]), sums = [0]
  for (const [, v] of events) sums.push(sums.at(-1) + v)
  const upTo = (t) => { let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] <= t) lo = m + 1; else hi = m } return lo }
  return (a, b) => sums[upTo(b)] - sums[upTo(a)]
}
/** stretches [a, b] → how many hours of them fall in a stretch; once: where they overlap they count once */
export function hours(spans, once = false) {
  let xs = spans.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0])
  if (once) { const out = []; for (const [a, b] of xs) { const l = out.at(-1); if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]) } xs = out }
  // the hours up to a moment, from where each stretch starts and ends: how many are under way, and what had gone by then
  const edges = xs.flatMap(([a, b]) => [[a, 1], [b, -1]]).sort((p, q) => p[0] - q[0]), ts = [], had = [], on = []
  let n = 0, sum = 0, last = 0
  for (const [t, d] of edges) { sum += n * (t - last); n += d; last = t; ts.push(t); had.push(sum); on.push(n) }
  const upTo = (t) => { let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] <= t) lo = m + 1; else hi = m } return lo ? had[lo - 1] + on[lo - 1] * (t - ts[lo - 1]) : 0 }
  return (a, b) => (upTo(b) - upTo(a)) / HOUR
}
const ratio = (num, den, by = 1) => (a, b) => { const d = den(a, b); return d > 0 ? (num(a, b) / d) * by : null }
const median = (samples) => (a, b) => { const s = samples.filter(([t]) => t > a && t <= b).map((x) => x[1]).sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null }

/** a KPI { at(a, b), sum: is it counted?, since } over the last `days` days */
export function figureOf(k, days, now) {
  const step = DAY / STEPS[days], n = days * STEPS[days], start = now - days * DAY
  const line = (end) => {
    const xs = Array.from({ length: n }, (_, i) => { const b = end - (n - 1 - i) * step; return k.sum ? (k.at(b - step, b) / step) * DAY : k.at(b - WINDOW[days], b) })
    const first = xs.find((v) => v != null)
    if (first === undefined) return []
    let had = first // nothing to take a rate of: it stands where it stood
    return xs.map((v) => +(had = v ?? had).toPrecision(6))
  }
  const covered = k.since != null && k.since <= start - days * DAY
  return { days, cur: k.at(start, now), prev: covered ? k.at(start - days * DAY, start) : null, step, detail: line(now), before: covered ? line(start) : [], ...(k.n ? { n: k.n(start, now) } : k.reading ? { reading: true } : null) }
}

function kpis(db, now, commits, lasting) {
  if (db.meta('first_read') == null) db.meta('first_read', db.get('select min(at) t from change')?.t ?? now) // kept: the change log does not go back for ever
  const first = +db.meta('first_read')
  const from = (t) => (t == null ? null : Math.max(t, first - KEPT)) // what comes from transcripts is whole only from here on
  const earliest = (xs) => (xs.length ? xs.reduce((m, x) => Math.min(m, x[0]), Infinity) : null)
  const spans = { session: [], work: [] }
  for (const s of db.all('select a.kind, s.a, s.b from stretch s join agent a on a.id = s.agent_id')) spans[s.kind === 'session' ? 'session' : 'work'].push([s.a, s.b])
  const every = [...spans.session, ...spans.work], seen = from(earliest(every))
  const spend = db.all('select step, sum(usd) usd from spend group by step order by step').map((r) => [r.step * 6e5, r.usd])
  const landed = db.all('select landed_at t, picked_up p from feature where landed_at is not null order by landed_at')
  const spare = new Set(db.all('select project_id p, root from project_path').filter((r) => THROWAWAY.test(r.root)).map((r) => r.p))
  for (const r of db.all('select project_id p, root from project_path')) if (!THROWAWAY.test(r.root)) spare.delete(r.p)
  // a task is its plan's: the same task given to a second agent is still one, and a fix sent out for it means it did not pass at once
  const tasks = new Map(), fixed = new Set(), key = (r) => `${r.p}|${r.f ?? r.parent}|${r.task}`
  for (const r of db.all("select project_id p, feature f, parent_id parent, task, role, b from agent where role in ('implement', 'fix') and task is not null and b is not null")) {
    if (spare.has(r.p)) continue
    if (r.role === 'fix') fixed.add(key(r)); else if (now - r.b > 12e4) tasks.set(key(r), Math.max(tasks.get(key(r)) ?? 0, r.b)) // one just heard from may still be at it
  }
  const done = [...tasks].map(([k, t]) => [t, k]).sort((a, b) => a[0] - b[0]), all = counted(done.map(([t]) => [t, 1])), clean = counted(done.map(([t, k]) => [t, fixed.has(k) ? 0 : 1]))
  const out = {
    'active-time': { sum: true, at: hours(every, true), since: seen },
    leverage: { at: ratio(hours(spans.work), hours(spans.session)), since: seen },
    spend: { sum: true, at: counted(spend), since: from(earliest(spend)) },
    'features-landed': { sum: true, at: counted(landed.map((f) => [f.t, 1])), since: landed[0]?.t ?? null },
    'lead-time': { at: median(landed.filter((f) => f.p != null && f.p <= f.t).map((f) => [f.t, (f.t - f.p) / 6e4])), since: landed.find((f) => f.p != null)?.t ?? null },
    'tasks-done': { sum: true, at: all, since: from(earliest(done)) },
    'first-pass': { at: ratio(clean, all, 100), since: from(earliest(done)) },
  }
  if (commits) out.commits = { sum: true, at: counted(commits.map((t) => [t, 1])), since: now - 2 * PERIODS.at(-1) * DAY } // git has all of it
  if (lasting === 'reading') out['lasting-code'] = { at: () => null, since: null, reading: true }
  else if (lasting) { const n = counted(lasting.map(([t]) => [t, 1])); out['lasting-code'] = { at: ratio(counted(lasting), n, 100), n, since: now - 2 * PERIODS.at(-1) * DAY } }
  return out
}
export function kpisView(db, { now = Date.now(), commits = null, lasting = null } = {}) {
  return { now, kpis: Object.fromEntries(Object.entries(kpis(db, now, commits, lasting)).map(([id, k]) => [id, { since: k.since, ...Object.fromEntries(PERIODS.map((d) => [d, figureOf(k, d, now)])) }])) }
}

const git = (root, ...args) => new Promise((done) => execFile('git', ['-C', root, ...args], { timeout: 8000, maxBuffer: 32e6 }, (e, out) => done(e ? null : out)))
const read = new WeakMap()
/** when each of the person's commits was made, over the last half year, oldest first; null if no project's git could be read */
export function commitsOf(db, now = Date.now()) {
  const had = read.get(db)
  if (had && now - had.at < 6e4) return had.list
  const list = (async () => {
    const roots = db.all('select distinct root from project_path').map((r) => r.root).filter((r) => !THROWAWAY.test(r) && existsSync(r)), repos = new Set()
    for (const dir of await Promise.all(roots.map((r) => git(r, 'rev-parse', '--path-format=absolute', '--git-common-dir')))) if (dir) repos.add(dir.trim())
    const seen = new Map()
    await Promise.all([...repos].map(async (dir) => {
      const mail = (await git(dir, 'config', 'user.email'))?.trim()
      const log = mail && await git(dir, 'log', '--branches', '--remotes', '--fixed-strings', `--author=<${mail}>`, `--since=${Math.floor((now - 185 * DAY) / 1000)}`, '--format=%at %s')
      for (const l of (log || '').split('\n')) if (l) seen.set(l, +l.split(' ', 1)[0] * 1000) // rebased or picked onto another branch it has the same author time and subject
    }))
    return repos.size ? [...seen.values()].sort((a, b) => a - b) : null
  })()
  read.set(db, { at: now, list })
  return list
}
