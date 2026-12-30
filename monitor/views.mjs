// What the views read, built from the tables: the same shapes the export scripts used to write to files, so a view
// reads the database without being rewritten — now for any project, not the one that happened to be exported.
//   workView      every project: stretches of work with their tool calls per half minute, and every fleet run
//                 (the three below: of one project, or of every project together — ALL)
//   fleetView     its fleet sessions → features → runs → what each run sent out
//   activityView  each fleet agent's tool calls, by session; and its parks and failures
//   selectionView the same two for what is picked in the work list alone: some fleet runs, sessions and agent runs, as one
//   spendView     what each kind of agent cost, by ten minutes and by run
import { THROWAWAY } from './kpis.mjs'

const ROLES = ['orchestrator', 'audit', 'implement', 'review', 'fix', 'walk', 'other']
const BANDS = ['read', 'edit', 'shell', 'tests', 'agents', 'think'], SHOWN = ['read', 'edit', 'shell', 'tests', 'dispatch', 'think'] // 'agents' is 'dispatch' to the views
const GAP = 20 * 60000
const parse = (t, d = null) => { if (t == null) return d; try { return JSON.parse(t) } catch { return d } }

const marks = (xs) => xs.map(() => '?').join()
/** every project together (?project=*): what a dashboard looks at when nothing on it selects one (mockups/lib/context.js) */
export const ALL = Object.freeze({ id: '*', name: 'all projects' })
const idsOf = (db, project) => (project.id === ALL.id ? realProjects(db) : [project.id])
/** the project meant by an id or a name; with neither, the one whose fleet is running, else the one whose fleet ran last */
export function projectOf(db, key) {
  if (key) return db.get('select * from project where id = ?', key) ?? db.get('select * from project where name = ? order by first_seen limit 1', key) ?? null
  return db.get('select p.* from fleet_run r join project p on p.id = r.project_id order by r.open desc, coalesce(r.b, r.a) desc limit 1') ?? null
}
export function projects(db) {
  return db.all(`select p.id, p.name, p.identity, p.untimed,
    (select count(*) from fleet_run r where r.project_id = p.id) fleet_runs, (select max(open) from fleet_run r where r.project_id = p.id) running,
    (select count(*) from feature f where f.project_id = p.id) features, (select coalesce(sum(calls), 0) from agent a where a.project_id = p.id) calls,
    (select max(b) from agent a where a.project_id = p.id) last_work from project p order by calls desc`)
    .map((p) => ({ ...p, running: !!p.running, here: db.all('select root from project_path where project_id = ?' + (db.machine ? ' and machine = ?' : ''), p.id, ...(db.machine ? [db.machine] : [])).map((r) => r.root) }))
}

export function workView(db, { days = 35, now = Date.now() } = {}) {
  const since = now - days * 86400000, names = [], ids = [], at = new Map()
  const p = (id, name) => { let i = at.get(id); if (i == null) { i = names.indexOf(name); if (i < 0) { i = names.push(name) - 1; ids.push(id) } at.set(id, i) } return i }
  const name = new Map(db.all('select id, name from project').map((r) => [r.id, r.name]))
  const units = db.all(`select s.a, s.b, s.n, s.bins, a.id, a.project_id, a.kind, a.role, a.what, a.feature, a.model, a.title from stretch s join agent a on a.id = s.agent_id where s.b >= ? order by s.a`, since)
    .map((u) => ({ id: u.id, p: p(u.project_id, name.get(u.project_id)), k: u.kind, role: u.kind === 'agent' ? u.role : null, what: u.what, feature: u.feature, title: u.kind === 'agent' ? null : u.title, model: u.model, a: u.a, b: u.b, n: u.n, bins: parse(u.bins, []) }))
  const going = new Set(db.all('select distinct project_id id from run where open = 1').map((r) => r.id)) // between: the fleet is at work, and no run of it is going just now
  const fleets = db.all('select id, project_id, a, b, open, feats from fleet_run order by a').map((r) => ({ p: p(r.project_id, name.get(r.project_id)), id: r.id, a: r.a, b: r.b ?? now, feats: parse(r.feats, []), ...(r.open ? { open: true, ...(going.has(r.project_id) ? null : { between: true }) } : null) }))
  return { exported: new Date(now).toISOString(), days, bin: 30000, projects: names, ids, units, fleets, untimed: db.get('select coalesce(sum(untimed), 0) n from project').n }
}

/**
 * One session, or one agent run (the headless runs that built a feature, end to end): what it did over time.
 * ids: the agents it is — a session's own id, or each headless run's. Minutes count from the first one's start (a).
 *   parts   each of them: when it began and ended, and its stretches of work [{ a, b, n }] (minutes; n tool calls)
 *   agents  those it sent out: { role, task, what, model, a, b (minutes), calls }
 *   bands   tool calls per minute by kind of work: { read: [minute, calls, …], … } — `own` its own, `sent` its agents'
 *   spend   [minute, dollars, …] in ten-minute steps, its agents' included
 */
export function sessionView(db, ids, now = Date.now()) {
  const own = ids.map((id) => db.get('select * from agent where id = ?', id)).filter((a) => a?.a != null).sort((x, y) => x.a - y.a)
  if (!own.length) return null
  const A = own[0].a, min = (ms) => +((ms - A) / 60000).toFixed(3), marks = (l) => l.map(() => '?').join(', '), mine = own.map((a) => a.id)
  const project = db.get('select id, name from project where id = ?', own[0].project_id)
  const parts = own.map((a) => ({ id: a.id, kind: a.kind, feature: a.feature, model: a.model, a: min(a.a), b: min(a.b ?? a.a), calls: a.calls,
    stretches: db.all('select a, b, n from stretch where agent_id = ? order by idx', a.id).map((s) => ({ a: min(s.a), b: min(s.b), n: s.n })) }))
  const sent = db.all(`select id, role, task, what, model, a, b, calls from agent where parent_id in (${marks(mine)}) and a is not null order by a`, ...mine)
  const count = (who) => {
    const out = {}
    if (!who.length) return out
    const rows = db.all(`select m, band, sum(n) n from (select (at - ${A}) / 60000 m, band, 1 n from call where agent_id in (${marks(who)})
      union all select minute - ${Math.floor(A / 60000)} m, band, n from call_minute where agent_id in (${marks(who)})) group by 1, 2 order by 1`, ...who, ...who)
    for (const r of rows) (out[r.band] ??= []).push(r.m, r.n)
    return out
  }
  // what it was asked, and each thing it did, with when it began and ended: from its steps — or, where only its tool calls
  // are on record (its transcript was gone before its steps were read), from those, which have a kind and no words
  const asks = [], did = [], line = (t) => { t = (t ?? '').split('\n').find((l) => l.trim())?.trim() ?? ''; return t.length > 160 ? t.slice(0, 159) + '…' : t }
  for (const a of own) {
    const steps = db.all('select at, ms, kind, text, data from step where agent_id = ? order by idx', a.id), calls = db.all(`select at, max(ms, 0) ms, band from call where agent_id = ? ${steps.length ? "and band = 'think'" : ''} order by at`, a.id)
    let ask = null, end = 0, since = { files: new Set(), added: 0, removed: 0 }
    const over = (to) => { if (ask) ask.b = min(Math.min(Math.max(end, ask.at), to)); ask = null } // a request was being worked on until the last thing done before the next one
    const all = [...steps, ...calls.map((c) => ({ at: c.at, ms: c.ms, kind: c.band === 'agents' ? 'agent' : c.band }))].sort((x, y) => x.at - y.at)
    for (const s of all) {
      if (s.kind === 'ask') { over(s.at); ask = { at: s.at, a: min(s.at), b: 0, text: line(s.text) }; end = s.at; asks.push(ask); continue }
      end = Math.max(end, s.at + s.ms)
      if (s.kind === 'say') continue
      const d = parse(s.data, {}), n = d.files?.length ?? 0
      const edits = d.failed || s.kind === 'read' ? [] : d.file ? [d] : (d.files ?? []).filter((f) => f?.file)
      for (const e of edits) { since.files.add(e.file); since.added += e.added ?? 0; since.removed += e.removed ?? 0 }
      const names = (l) => l.slice(0, 12).map((f) => f.slice(f.lastIndexOf('/') + 1)), it = [min(s.at), min(s.at + s.ms), s.kind, line(s.text ?? d.file ?? (n ? d.files[0] + (n > 1 ? ` and ${n - 1} more` : '') : '')), d.failed ? 'failed' : d.running ? 'running' : '']
      if (s.kind === 'commit' && !d.failed) { it.push(names([...since.files]), [since.files.size, since.added, since.removed]); since = { files: new Set(), added: 0, removed: 0 } } // what it changed since the commit before: about what is in this one
      else if (edits.length) it.push(names(edits.map((e) => e.file))) // the files it changed, by name
      did.push(it)
    }
    over(Infinity)
  }
  did.sort((x, y) => x[0] - y[0])
  const all = [...mine, ...sent.map((s) => s.id)]
  const spend = db.all(`select step, sum(usd) usd from spend where agent_id in (${marks(all)}) group by 1 order by 1`, ...all).flatMap((r) => [min(r.step * 600000), +r.usd.toFixed(4)])
  const b = Math.max(...own.map((a) => a.b ?? a.a), ...sent.map((s) => s.b ?? s.a))
  return { exported: new Date(now).toISOString(), project: project?.name ?? '', projectId: project?.id ?? null, kind: own[0].kind, feature: own[0].feature ?? null, title: own[0].title ?? null, named: own[0].named ?? null, model: own.at(-1).model ?? null, a: A, b,
    parts, agents: sent.map((s) => ({ role: s.role, task: s.task, what: s.what, model: s.model, a: min(s.a), b: min(s.b ?? s.a), calls: s.calls })), bands: { own: count(mine), sent: count(sent.map((s) => s.id)) }, asks: asks.map(({ a, b, text }) => ({ a, b, text })), did, spend }
}

/** the projects themselves, without the copies made for a test or a benchmark */
function realProjects(db) {
  const real = new Set(db.all('select id from project').map((p) => p.id)), roots = new Map()
  for (const r of db.all('select project_id p, root from project_path')) (roots.get(r.p) ?? roots.set(r.p, []).get(r.p)).push(r.root)
  for (const [p, l] of roots) if (l.every((r) => THROWAWAY.test(r))) real.delete(p)
  return [...real]
}
/** feature id → its name, with its project's after it where two projects have one of the same name */
function namesOf(db, ids) {
  const all = db.all(`select f.id, f.name, p.name project from feature f join project p on p.id = f.project_id where f.project_id in (${marks(ids)})`, ...ids), times = new Map()
  for (const f of all) times.set(f.name, (times.get(f.name) ?? 0) + 1)
  return new Map(all.map((f) => [f.id, times.get(f.name) > 1 ? `${f.name} · ${f.project}` : f.name]))
}
/** the features of some projects with their runs, grouped into sessions: stretches where the fleet always had something in flight */
function sessionsOf(db, ids, now) {
  const within = (col) => `${col} in (${marks(ids)})`, named = namesOf(db, ids)
  const disp = new Map()
  for (const d of db.all(`select d.* from dispatch d join run r on r.id = d.run_id where ${within('r.project_id')} order by d.run_id, d.idx`, ...ids)) (disp.get(d.run_id) ?? disp.set(d.run_id, []).get(d.run_id)).push({ k: d.kind, t: /^\d+$/.test(d.task ?? '') ? +d.task : d.task, // a task the fleet numbered is a number again
     ms: d.ms ?? 0, m: d.model ?? '', d: d.description ?? '', u: d.tool_uses ?? 0, x: d.test_runs ?? 0 })
  // A run still going has no dispatches on record yet — the fleet writes them when the run ends — but the agents it
  // has sent out so far are in its transcript: those stand in, each with the moment it really started (at).
  const KIND = { implement: 'implement', fix: 'fix', review: 'task-review', audit: 'audit', walk: 'walk', other: 'other' }
  for (const a of db.all(`select a.run_id, a.role, a.task, a.what, a.model, a.a, a.b, a.calls from agent a where ${within('a.project_id')} and a.fleet = 1 and a.kind = 'agent' and a.run_id is not null and a.a is not null order by a.a`, ...ids)) {
    if (disp.has(a.run_id) && !disp.get(a.run_id).live) continue
    const t = /^T?(\d+)$/.exec(a.task ?? '')?.[1], list = disp.get(a.run_id) ?? disp.set(a.run_id, Object.assign([], { live: true })).get(a.run_id)
    list.push({ k: KIND[a.role] ?? 'other', t: t ? +t : a.task, ms: Math.max(0, (a.b ?? a.a) - a.a), m: a.model ?? '', d: a.what ?? '', u: a.calls ?? 0, x: 0, at: a.a })
  }
  const runs = new Map()
  for (const r of db.all(`select * from run where ${within('project_id')} order by a`, ...ids)) (runs.get(r.feature_id) ?? runs.set(r.feature_id, []).get(r.feature_id)).push({ ...(r.open ? { open: true } : null), id: r.id, n: r.n, lane: r.lane, stage: r.stage, a: r.a, b: r.b ?? now, turns: r.turns, cost: r.cost_usd ?? 0, disp: disp.get(r.id) ?? [] })
  const read = new Map()
  for (const g of db.all(`select g.feature_id, g.at, g.pct from progress g join feature f on f.id = g.feature_id where ${within('f.project_id')} and f.open = 1 order by g.at`, ...ids)) (read.get(g.feature_id) ?? read.set(g.feature_id, []).get(g.feature_id)).push([g.at, g.pct])
  const all = db.all(`select * from feature where ${within('project_id')}`, ...ids)
  const feats = all.map((f) => {
    const mine = runs.get(f.id), extra = parse(f.extra, {})
    if (!mine?.length) return null
    return {
      ...(f.open ? { open: true, status: f.status, progress: f.pct == null ? null : { pct: f.pct, label: f.label }, readings: read.get(f.id) ?? [] } : null), // not merged: b is where its last run ended
      id: f.id, name: named.get(f.id), project: f.project_id, a: mine[0].a, b: Math.max(f.open ? 0 : f.landed_at ?? 0, ...mine.map((x) => x.b)), runs: mine, size: parse(f.size), cost: f.cost_usd ?? 0,
      fix: f.fix_rounds ?? 0, parks: f.parks ?? 0, tests: extra.tests ?? null, verify: extra.verify ?? null, walk: parse(f.walk, []), stages: extra.stages ?? null,
    }
  }).filter(Boolean).sort((x, y) => x.a - y.a)
  const sessions = []
  for (const f of feats) { const s = sessions.at(-1); if (s && f.a <= s.b + GAP) { s.b = Math.max(s.b, f.b); s.features.push(f) } else sessions.push({ a: f.a, b: f.b, features: [f] }) }
  for (const s of sessions) if (s.features.some((f) => f.runs.some((r) => r.open))) s.open = true // the fleet is running now
  return { sessions, skipped: all.length - feats.length }
}
const none = (project) => ({ project: project?.name ?? null, id: project?.id ?? null })

export function fleetView(db, project, now = Date.now()) {
  if (!project) return null
  const { sessions, skipped } = sessionsOf(db, idsOf(db, project), now)
  if (!sessions.length) return { ...none(project), exported: new Date(now).toISOString(), skipped, default: 0, sessions: [] }
  const pick = [...sessions].reverse().find((s) => s.features.length >= 3 && s.b - s.a >= 8 * 3600000) ?? sessions.at(-1)
  const root = db.get('select root from project_path where project_id = ?' + (db.machine ? ' and machine = ?' : ''), project.id, ...(db.machine ? [db.machine] : []))?.root ?? null
  // the stretches the monitor was not running: what happened in them was caught up from the sources, but nothing was watched
  return { ...none(project), root, exported: new Date(now).toISOString(), skipped, default: sessions.indexOf(pick), sessions, off: parse(db.meta('off'), []) }
}

export function activityView(db, project, now = Date.now()) {
  if (!project) return null
  const ids = idsOf(db, project), within = (col) => `${col} in (${marks(ids)})`, named = namesOf(db, ids), { sessions } = sessionsOf(db, ids, now), at = new Map(), out = {}
  sessions.forEach((s, si) => s.features.forEach((f) => f.runs.forEach((r) => at.set(r.id, { si, f, r }))))
  const ev = new Map(), start = new Map(), push = (id, t, band, ms) => { let l = ev.get(id); if (!l) ev.set(id, (l = [])); l.push(Math.round((t - start.get(id)) / 100) / 10, BANDS.indexOf(band), Math.round(ms / 100) / 10) }
  const agents = db.all(`select id, parent_id, run_id, role, task, what, model, a, b from agent where ${within('project_id')} and fleet = 1 and run_id is not null order by a`, ...ids)
  for (const a of agents) start.set(a.id, a.a)
  // calls old enough to have been rolled up are drawn as one a minute of each kind, as long as they ran in all
  for (const c of db.all(`select m.agent_id, m.minute, m.band, m.ms from call_minute m join agent a on a.id = m.agent_id where ${within('a.project_id')} and a.fleet = 1 and a.run_id is not null order by m.agent_id, m.minute`, ...ids)) push(c.agent_id, c.minute * 60000, c.band, c.ms)
  for (const c of db.all(`select c.agent_id, c.at, c.band, c.ms from call c join agent a on a.id = c.agent_id where ${within('a.project_id')} and a.fleet = 1 and a.run_id is not null order by c.agent_id, c.at`, ...ids)) push(c.agent_id, c.at, c.band, c.ms)
  for (const a of agents) {
    const hit = at.get(a.run_id)
    if (!hit) continue
    const top = (a.parent_id ?? a.id).slice(0, 8), base = { feature: hit.f.name, lane: hit.r.lane, model: a.model, a: a.a, b: a.b, ev: ev.get(a.id) ?? [] }
    ;(out[hit.si] ??= []).push(a.parent_id ? { id: a.id.slice(a.id.lastIndexOf('/') + 1).replace(/^agent-/, ''), parent: top, role: a.role, what: a.task ? `${a.role} · ${a.task}` : a.what ?? a.role, ...base } : { id: top, parent: null, role: 'orchestrator', what: `${hit.r.lane} run #${hit.r.n}`, ...base })
  }
  const stops = db.all(`select f.id fid, s.feature, s.at, s.status, s.why, s.next from stop s left join feature f on f.project_id = s.project_id and f.name = s.feature where ${within('s.project_id')} order by s.at`, ...ids).map(({ fid, ...s }) => ({ ...s, feature: named.get(fid) ?? s.feature }))
  return { ...none(project), exported: new Date(now).toISOString(), bands: SHOWN, sessions: out, stops }
}

/**
 * What is picked, whatever it is, in the shapes of fleetView and activityView: one stretch of work holding only that.
 * picks: [{ kind: 'fleet', id } | { kind: 'agents', ids }] — a fleet run gives its features, with the runs and agents
 * that were part of it; a session or an agent run is one row of its own (alone: true — nothing is planned or merged in
 * it), with the agents it sent out. null when none of them is on record.
 */
export function selectionView(db, picks, now = Date.now()) {
  const feats = new Map(), agents = new Map(), stops = [], projects = new Map(), read = new Map(), names = new Map()
  const of = (pid) => { if (!read.has(pid)) { const p = db.get('select id, name from project where id = ?', pid); projects.set(pid, p?.name ?? ''); read.set(pid, { sessions: sessionsOf(db, [pid], now).sessions, act: activityView(db, p, now) }) } return read.get(pid) }
  const nameFor = (key, name, project) => { const n = names.has(name) && names.get(name) !== key ? `${name} · ${project}` : name, own = names.has(n) && names.get(n) !== key ? `${n} (${names.size + 1})` : n; names.set(own, key); return own } // a row is known by its name
  for (const p of picks) {
    if (p.kind === 'fleet') {
      const run = db.get('select * from fleet_run where id = ?', p.id)
      if (!run) continue
      const { sessions, act } = of(run.project_id), end = run.b ?? now, inIt = (a, b) => a <= end && b >= run.a, wanted = new Set(parse(run.feats, []))
      for (const f of sessions.flatMap((s) => s.features)) {
        const runs = f.runs.filter((r) => inIt(r.a, r.b)), had = feats.get(f.id)
        if (!wanted.has(f.name) || !runs.length) continue
        const all = had ? [...had.runs, ...runs.filter((r) => !had.runs.some((x) => x.id === r.id))].sort((x, y) => x.a - y.a) : runs, name = had?.name ?? nameFor(f.id, f.name, projects.get(run.project_id))
        feats.set(f.id, { ...f, name, runs: all, a: all[0].a, open: run.open ? f.open : had?.open, b: run.open && f.open ? f.b : Math.max(...all.map((r) => r.b), f.open ? 0 : Math.min(f.b, end)) })
        for (const a of Object.values(act.sessions).flat()) if (a.feature === f.name && inIt(a.a, a.b)) agents.set(`${a.parent}/${a.id}`, { ...a, feature: name })
        stops.push(...act.stops.filter((s) => s.feature === f.name && s.at >= run.a && s.at <= end + 900000).map((s) => ({ ...s, feature: name })))
      }
      continue
    }
    const own = p.ids.map((id) => db.get('select a.*, p.name project from agent a join project p on p.id = a.project_id where a.id = ?', id)).filter((a) => a?.a != null).sort((x, y) => x.a - y.a)
    if (!own.length) continue
    projects.set(own[0].project_id, own[0].project)
    const sent = db.all(`select * from agent where parent_id in (${marks(own)}) and a is not null order by a`, ...own.map((a) => a.id)), all = [...own, ...sent], last = Math.max(...all.map((a) => a.b ?? a.a)), open = now - last < 5 * 60000 // as the work list has it
    const title = (own.at(-1).title ?? own.at(-1).named ?? own.at(-1).feature ?? (own[0].kind === 'run' ? 'Agent run' : 'Session')).split('\n')[0].slice(0, 70), key = own[0].id, name = nameFor(key, title, own[0].project)
    feats.set(key, { alone: true, ...(open ? { open: true } : null), id: key, name, project: own[0].project_id, a: own[0].a, b: last, size: null, cost: 0, fix: 0, parks: 0, runs: own.map((a, i) => ({ id: a.id, n: i + 1, a: a.a, b: a.b ?? a.a, ...(open && i === own.length - 1 ? { open: true } : null), disp: [] })) })
    const ev = new Map(all.map((a) => [a.id, []])), start = new Map(all.map((a) => [a.id, a.a])), put = (c, t) => ev.get(c.agent_id).push(Math.round((t - start.get(c.agent_id)) / 100) / 10, BANDS.indexOf(c.band), Math.round(c.ms / 100) / 10)
    for (let i = 0; i < all.length; i += 500) {
      const ids = all.slice(i, i + 500).map((a) => a.id)
      for (const c of db.all(`select agent_id, minute, band, ms from call_minute where agent_id in (${marks(ids)}) order by agent_id, minute`, ...ids)) put(c, c.minute * 60000)
      for (const c of db.all(`select agent_id, at, band, ms from call where agent_id in (${marks(ids)}) order by agent_id, at`, ...ids)) put(c, c.at)
    }
    for (const a of all) agents.set(a.id, { id: a.id, parent: a.parent_id, role: a.parent_id ? a.role : 'orchestrator', what: a.parent_id ? (a.task ? `${a.role} · ${a.task}` : a.what ?? a.role ?? 'agent') : a.kind === 'run' ? 'agent run' : 'session', feature: name, lane: 'build', model: a.model, a: a.a, b: a.b ?? a.a, ev: ev.get(a.id) })
  }
  if (!feats.size) return null
  const features = [...feats.values()].sort((x, y) => x.a - y.a), exported = new Date(now).toISOString(), head = { project: [...projects.values()].join(', '), id: projects.size === 1 ? [...projects.keys()][0] : null, exported }
  const open = features.some((f) => f.runs.some((r) => r.open))
  return { fleet: { ...head, default: 0, sessions: [{ a: features[0].a, b: Math.max(...features.map((f) => f.b)), features, ...(open ? { open } : null) }] }, activity: { ...head, bands: SHOWN, sessions: { 0: [...agents.values()].sort((x, y) => x.a - y.a) }, stops } }
}

/**
 * What each kind of agent cost. cells: everything, of which guess is what is not recorded yet — a session writes down
 * its cost when it ends, so one still going is worked out from its tokens (collect/spend.mjs) until it does.
 * One project: its fleet's sessions. Every project: all there is a cost for, a headless run that is no fleet's under 'other'.
 */
export function spendView(db, project, now = Date.now()) {
  if (!project) return null
  const ids = idsOf(db, project), top = `a.project_id in (${marks(ids)}) and a.parent_id is null` + (project.id === ALL.id ? " and a.kind != 'session'" : ' and a.fleet = 1'), own = `${top} and a.priced > 0`, round = (n) => Math.round(n * 1e4) / 1e4
  const rows = db.all(`select s.step, case when a.fleet = 0 and s.role = 'orchestrator' then 'other' else s.role end role, s.model, sum(s.usd) usd, sum(case when a.priced = 2 then s.usd else 0 end) guess from spend s join agent a on a.id = s.agent_id where ${own} group by 1, 2, 3`, ...ids)
  const models = [...new Set(rows.map((r) => r.model))], flat = (rs, v) => rs.map((r) => [r.step, ROLES.indexOf(r.role), models.indexOf(r.model), round(v(r))]).sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]).flat()
  const named = namesOf(db, ids), runs = db.all(`select r.feature_id fid, r.lane, r.n, s.role, sum(s.usd) usd from spend s join agent a on a.id = s.agent_id join run r on r.id = a.run_id where ${own} group by 1, 2, 3, 4`, ...ids).flatMap((r) => [named.get(r.fid), r.lane, r.n, ROLES.indexOf(r.role), round(r.usd)])
  const agents = Object.fromEntries(ROLES.map((r) => [r, 0]))
  for (const r of db.all(`select coalesce(k.role, 'orchestrator') role, count(*) n from agent a left join agent k on k.parent_id = a.id where ${own} group by 1`, ...ids)) if (r.role !== 'orchestrator') agents[r.role] = r.n
  const n = db.get(`select coalesce(sum(a.priced > 0), 0) priced, coalesce(sum(a.priced = 2), 0) guessed, coalesce(sum(a.priced = 0), 0) unpriced, coalesce(sum(a.priced > 0 and a.fleet = 0), 0) others from agent a where ${top}`, ...ids)
  agents.orchestrator = n.priced - n.others; agents.other += n.others
  return { ...none(project), exported: new Date(now).toISOString(), roles: ROLES, models, agents, sessions: n.priced, guessed: n.guessed, unpriced: n.unpriced, step: 600000, cells: flat(rows, (r) => r.usd), guess: flat(rows.filter((r) => r.guess > 0), (r) => r.guess), runs }
}

/** how long each stage usually takes in a project, from the features that landed before a moment: medians, in ms */
export function estimates(db, project, before = Date.now()) {
  if (!project) return null
  const med = (a) => { const s = a.filter((x) => x > 0).sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : null }
  const rows = db.all(`select r.feature_id, r.stage, sum(r.b - r.a) ms from run r join feature f on f.id = r.feature_id where r.project_id = ? and f.open = 0 and f.landed_at < ? and r.b is not null group by 1, 2`, project.id, before)
  const by = {}
  for (const r of rows) (by[r.stage] ??= []).push(r.ms)
  return { ...none(project), before, features: new Set(rows.map((r) => r.feature_id)).size, stages: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, med(v)])) }
}
/** agents working in each bin of a stretch of time, by project and kind of work */
export function activity(db, { from, to, bin = 3600000, project = null }) {
  const rows = db.all(`select a.project_id, a.kind, s.a, s.b from stretch s join agent a on a.id = s.agent_id where s.b >= ? and s.a <= ?` + (project ? ' and a.project_id = ?' : ''), from, to, ...(project ? [project] : []))
  const cell = new Map()
  for (const r of rows) for (let k = Math.floor(Math.max(r.a, from) / bin); k <= Math.floor(Math.min(r.b, to) / bin); k++) { const key = `${k}|${r.project_id}|${r.kind}`; cell.set(key, (cell.get(key) ?? 0) + 1) }
  return { from, to, bin, cells: [...cell].map(([k, n]) => { const [b, p, kind] = k.split('|'); return { at: +b * bin, project: p, kind, n } }).sort((x, y) => x.at - y.at) }
}
/** one fleet run, with everything in it: features, their runs and dispatches, parks, progress readings */
export function fleetRun(db, id, now = Date.now()) {
  const run = db.get('select * from fleet_run where id = ?', id)
  if (!run) return null
  const b = run.b ?? now, names = parse(run.feats, [])
  const features = db.all('select * from feature where project_id = ?', run.project_id).filter((f) => names.includes(f.name)).map((f) => ({
    ...f, size: parse(f.size), walk: parse(f.walk, []), extra: parse(f.extra, {}),
    runs: db.all('select * from run where feature_id = ? and a <= ? and coalesce(b, ?) >= ? order by a', f.id, b, now, run.a).map((r) => ({ ...r, tokens: parse(r.tokens), dispatches: db.all('select idx, kind, task, ms, model, description, tool_uses, test_runs from dispatch where run_id = ? order by idx', r.id) })),
    progress: db.all('select at, pct, label from progress where feature_id = ? and at between ? and ? order by at', f.id, run.a, b),
  })).filter((f) => f.runs.length)
  return { ...run, b, open: !!run.open, feats: names, features, stops: db.all('select feature, at, status, why, next from stop where project_id = ? and at between ? and ? order by at', run.project_id, run.a, b) }
}
export function fleetRunAgents(db, id, now = Date.now()) {
  const run = fleetRun(db, id, now)
  if (!run) return null
  const ids = run.features.flatMap((f) => f.runs.map((r) => r.id))
  return ids.flatMap((rid) => db.all('select * from agent where run_id = ? order by a', rid)).map((a) => ({ ...a, calls_at: db.all('select at, band, ms from call where agent_id = ? order by at', a.id), minutes: db.all('select minute, band, n, ms from call_minute where agent_id = ? order by minute', a.id) }))
}
