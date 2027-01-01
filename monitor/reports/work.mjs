// What is on record, asked for as it is kept: projects, fleet runs, the agents that worked. The shapes the views draw
// from are made in the files beside this one.
const parse = (t, d = null) => {
  if (t == null) return d
  try {
    return JSON.parse(t)
  } catch {
    return d
  }
}
const none = (project) => ({ project: project?.name ?? null, id: project?.id ?? null })
export const THROWAWAY = /^\/(private\/)?(tmp|var\/folders)\// // copies made for a test or a benchmark
/**
 * every project together (?project=*): what a dashboard looks at when nothing on it selects one (app/lib/context.js)
 */
export const ALL = Object.freeze({ id: '*', name: 'all projects' })
/**
 * the project meant by an id or a name; with neither, the one whose fleet is running, else the one whose fleet ran last
 */
export function projectOf(db, key) {
  if (key)
    return (
      db.get('select * from project where id = ?', key) ??
      db.get('select * from project where name = ? order by first_seen limit 1', key) ??
      null
    )
  return (
    db.get(
      'select p.* from fleet_run r join project p on p.id = r.project_id order by r.open desc, coalesce(r.b, r.a) desc limit 1',
    ) ?? null
  )
}
export function projects(db, machine = null) {
  return db
    .all(
      `select p.id, p.name, p.identity, p.untimed,
    (select count(*) from fleet_run r where r.project_id = p.id) fleet_runs, (select max(open) from fleet_run r where r.project_id = p.id) running,
    (select count(*) from feature f where f.project_id = p.id) features, (select coalesce(sum(calls), 0) from agent a where a.project_id = p.id) calls,
    (select max(b) from agent a where a.project_id = p.id) last_work from project p order by calls desc`,
    )
    .map((p) => ({
      ...p,
      running: !!p.running,
      here: db
        .all(
          'select root from project_path where project_id = ?' + (machine ? ' and machine = ?' : ''),
          p.id,
          ...(machine ? [machine] : []),
        )
        .map((r) => r.root),
    }))
}
/** the projects themselves, without the copies made for a test or a benchmark */
export function projectIds(db) {
  const real = new Set(db.all('select id from project').map((p) => p.id)),
    roots = new Map()
  for (const r of db.all('select project_id p, root from project_path'))
    (roots.get(r.p) ?? roots.set(r.p, []).get(r.p)).push(r.root)
  for (const [p, l] of roots) if (l.every((r) => THROWAWAY.test(r))) real.delete(p)
  return [...real]
}
/** how long each stage usually takes in a project, from the features that landed before a moment: medians, in ms */
export function estimates(db, project, before = Date.now()) {
  if (!project) return null
  const med = (a) => {
    const s = a.filter((x) => x > 0).sort((p, q) => p - q)
    return s.length ? s[Math.floor(s.length / 2)] : null
  }
  const rows = db.all(
    `select r.feature_id, r.stage, sum(r.b - r.a) ms from run r join feature f on f.id = r.feature_id where r.project_id = ? and f.open = 0 and f.landed_at < ? and r.b is not null group by 1, 2`,
    project.id,
    before,
  )
  const by = {}
  for (const r of rows) (by[r.stage] ??= []).push(r.ms)
  return {
    ...none(project),
    before,
    features: new Set(rows.map((r) => r.feature_id)).size,
    stages: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, med(v)])),
  }
}
/** agents working in each bin of a stretch of time, by project and kind of work */
export function activity(db, { from, to, bin = 3600000, project = null }) {
  const rows = db.all(
    `select a.project_id, a.kind, s.a, s.b from stretch s join agent a on a.id = s.agent_id where s.b >= ? and s.a <= ?` +
      (project ? ' and a.project_id = ?' : ''),
    from,
    to,
    ...(project ? [project] : []),
  )
  const cell = new Map()
  for (const r of rows)
    for (let k = Math.floor(Math.max(r.a, from) / bin); k <= Math.floor(Math.min(r.b, to) / bin); k++) {
      const key = `${k}|${r.project_id}|${r.kind}`
      cell.set(key, (cell.get(key) ?? 0) + 1)
    }
  return {
    from,
    to,
    bin,
    cells: [...cell]
      .map(([k, n]) => {
        const [b, p, kind] = k.split('|')
        return { at: +b * bin, project: p, kind, n }
      })
      .sort((x, y) => x.at - y.at),
  }
}
/** one fleet run, with everything in it: features, their runs and dispatches, parks, progress readings */
export function fleetRun(db, id, now = Date.now()) {
  const run = db.get('select * from fleet_run where id = ?', id)
  if (!run) return null
  const b = run.b ?? now,
    names = parse(run.feats, [])
  const features = db
    .all('select * from feature where project_id = ?', run.project_id)
    .filter((f) => names.includes(f.name))
    .map((f) => ({
      ...f,
      size: parse(f.size),
      walk: parse(f.walk, []),
      extra: parse(f.extra, {}),
      runs: db
        .all(
          'select * from run where feature_id = ? and a <= ? and coalesce(b, ?) >= ? order by a',
          f.id,
          b,
          now,
          run.a,
        )
        .map((r) => ({
          ...r,
          tokens: parse(r.tokens),
          dispatches: db.all(
            'select idx, kind, task, ms, model, description, tool_uses, test_runs from dispatch where run_id = ? order by idx',
            r.id,
          ),
        })),
      progress: db.all(
        'select at, pct, label from progress where feature_id = ? and at between ? and ? order by at',
        f.id,
        run.a,
        b,
      ),
    }))
    .filter((f) => f.runs.length)
  return {
    ...run,
    b,
    open: !!run.open,
    feats: names,
    features,
    stops: db.all(
      'select feature, at, status, why, next from stop where project_id = ? and at between ? and ? order by at',
      run.project_id,
      run.a,
      b,
    ),
  }
}
export function fleetRunAgents(db, id, now = Date.now()) {
  const run = fleetRun(db, id, now)
  if (!run) return null
  const ids = run.features.flatMap((f) => f.runs.map((r) => r.id))
  return ids
    .flatMap((rid) => db.all('select * from agent where run_id = ? order by a', rid))
    .map((a) => ({
      ...a,
      calls_at: db.all('select at, band, ms from call where agent_id = ? order by at', a.id),
      minutes: db.all('select minute, band, n, ms from call_minute where agent_id = ? order by minute', a.id),
    }))
}
/** every fleet run, of one project or of all */
export const fleetRuns = (db, project = null) =>
  db
    .all(
      'select * from fleet_run' + (project ? ' where project_id = ?' : '') + ' order by a',
      ...(project ? [project] : []),
    )
    .map(plainRun)
const plainRun = (f) => ({ ...f, feats: JSON.parse(f.feats ?? '[]'), open: !!f.open })
/** the fleet run going now (the newest, if several): { id, project_id, a }, or null */
export const running = (db) =>
  db.get('select id, project_id, a from fleet_run where open = 1 order by a desc limit 1') ?? null
/** the fleet runs, and the sessions and agents, at work in a stretch of time */
export function workIn(db, { from, to, project = null, kind = null }) {
  const where = (t) => `${t}.a <= ? and coalesce(${t}.b, ?) >= ?` + (project ? ` and ${t}.project_id = ?` : ''),
    args = [to, Date.now(), from, ...(project ? [project] : [])]
  return {
    from,
    to,
    fleet_runs: db.all(`select * from fleet_run r where ${where('r')} order by a`, ...args).map(plainRun),
    agents: db.all(
      `select * from agent a where ${where('a')}` + (kind ? ' and a.kind = ?' : '') + ' order by a limit 5000',
      ...args,
      ...(kind ? [kind] : []),
    ),
  }
}
