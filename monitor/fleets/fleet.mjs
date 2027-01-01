// Reader: a project's fleet records → its features, their runs and what each run sent out, parks and failures, and
// how far along the fleet says each in-flight feature is.
//   <project>/.builder/fleet/archive.jsonl   one row per landed feature
//   <project>/.builder/fleet/fleet.json      the features in flight, and the run going now
//   <project>/.builder/fleet/fleet.out       when and why a feature parked or failed
// A landed feature is never removed: on another machine these files are not there, and the database is what is left.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, basename } from 'node:path'
import { openRun, fleetRuns } from './fleets.mjs'
import { readStops } from '../agents/activity.mjs'
import { projectFor } from '../projects/projects.mjs'
import { rowProgress, fleetAlive } from '../../scripts/fleet-core.mjs'
import { planSize } from '../../scripts/profile.mjs'

const dir = (root) => join(root, '.builder', 'fleet')
const text = (file) => {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return null
  }
}
/**
 * a record of the fleet's: null if there is none — but one that is there and cannot be read is an error, not nothing
 */
const record = (file) => {
  try {
    return readFileSync(file, 'utf8')
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null
    throw e
  }
}
const ms = (t) => {
  const n = Date.parse(t)
  return Number.isFinite(n) ? n : null
}

// The folder the project keeps its specs in is found by looking: <base>/…/<feature>/MANIFEST.md, a few folders deep.
export function registryOf(base, feature, depth = 3, rel = '') {
  if (existsSync(join(base, rel, feature, 'MANIFEST.md'))) return rel
  if (!depth) return null
  let names = []
  try {
    names = readdirSync(join(base, rel), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^(node_modules|\.git|dist|build|\.builder)$/.test(d.name))
      .map((d) => d.name)
  } catch {}
  for (const n of names) {
    const got = registryOf(base, feature, depth - 1, join(rel, n))
    if (got != null) return got
  }
  return null
}
/**
 * How big an in-flight feature's plan is. The fleet writes it down only as it starts a run, so a feature that is
 * planned and waiting its turn to build has none on record yet: its plan is read where it lies, in its worktree.
 */
export function sizeOf(project, feature, f) {
  const said = f.facts?.size ?? null
  try {
    const base = f.worktree && existsSync(f.worktree) ? f.worktree : project,
      registry = registryOf(base, feature)
    if (registry == null) return said
    const plan = readFileSync(join(base, registry, feature, 'PLAN.md'), 'utf8'),
      size = said ?? planSize(plan),
      groups = phasesOf(plan)
    return size.tasks > 0 ? (groups.length ? { ...size, groups } : size) : null
  } catch {
    return said
  } // no plan to read
}
/**
 * a plan's phases, from its Phases table: [{ n, app, from, to, goal }] — which tasks each takes in, and what it is for
 */
export function phasesOf(plan) {
  const at = String(plan ?? '').search(/^## Phases\s*$/m)
  if (at < 0) return []
  const out = []
  for (const line of String(plan).slice(at).split('\n').slice(1)) {
    if (/^## /.test(line)) break
    const c = line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((x) => x.trim()),
      m = /^(\d+)\s*(?:[–—-]\s*(\d+))?$/.exec(c[2] ?? '')
    if (!/^\d+$/.test(c[0] ?? '') || !m) continue
    out.push({
      n: +c[0],
      app: c[1] || null,
      from: +m[1],
      to: +(m[2] ?? m[1]),
      goal: (c[3] ?? '').replace(/`/g, '') || null,
    })
  }
  return out
}
/**
 * how far along the fleet itself says an in-flight feature is, read as the fleet reads it; what it last wrote down if
 * that cannot be read
 */
export function progressOf(project, feature, f) {
  const last =
    typeof f.lastProgress?.pct === 'number' ? { pct: f.lastProgress.pct, label: f.lastProgress.label ?? null } : null
  try {
    const base = f.worktree && existsSync(f.worktree) ? f.worktree : project,
      registry = registryOf(base, feature)
    if (registry == null) return last
    const p = rowProgress(project, registry, feature, { ...f })
    return typeof p?.pct === 'number' ? { pct: p.pct, label: p.label ?? null } : last
  } catch {
    return last
  }
}

/**
 * what each run was for is not recorded: it follows from what the run sent out and where it sits (as lib/forecast.js
 * draws it)
 */
export function stages(runs, said = null) {
  const impl = (r) => r.disp.some((d) => d.kind === 'implement'),
    first = runs.findIndex(impl),
    lastWalk = runs.findLastIndex((r) => r.lane === 'walk')
  return runs.map((r, i) =>
    r.open && said
      ? said
      : r.lane === 'walk'
        ? 'walk'
        : impl(r)
          ? 'build'
          : r.disp.some((d) => d.kind === 'audit')
            ? 'audit'
            : first < 0 || i < first
              ? 'plan'
              : i === runs.length - 1 && lastWalk >= 0
                ? 'ship'
                : 'fixes',
  )
}

// nothing more happens to it until somebody, or another feature, moves it
const RESTING = new Set(['done', 'parked', 'failed', 'held', 'unrequested'])
/**
 * When the fleet that is at work now was launched (ms), or null when none is. Between two runs — a queue, a merge, an
 * environment being brought up — no run is going and yet the fleet is: it holds a lock from its launch to its end.
 */
export function atWorkSince(root, inflight) {
  if (!Object.values(inflight).some((f) => f?.status && !RESTING.has(f.status)) || !fleetAlive(root)) return null
  try {
    return statSync(join(dir(root), 'lock')).mtimeMs
  } catch {
    return null /* it ended just now */
  }
}

/**
 * one project's fleet records into the database. Returns false if it keeps none; throws, with nothing changed, if they
 * cannot be read.
 */
export function readFleet(db, root, /** @type {any} */ { now = Date.now(), alive } = {}) {
  const archive = record(join(dir(root), 'archive.jsonl')),
    flying = record(join(dir(root), 'fleet.json')),
    out = join(dir(root), 'fleet.out')
  if (archive == null && flying == null) return false
  const sig = [join(dir(root), 'archive.jsonl'), join(dir(root), 'fleet.json'), out]
    .map((f) => {
      try {
        const s = statSync(f)
        return `${s.size}:${Math.round(s.mtimeMs)}`
      } catch {
        return '-'
      }
    })
    .join(',')
  const pid = projectFor(db, root, basename(root), now)
  let inflight = {}
  try {
    inflight = JSON.parse(flying ?? '{}')?.features ?? {}
  } catch (e) {
    throw new Error(`fleet.json is not whole: ${e.message}`, { cause: e })
  } // the fleet puts it in place in one go, so it is never half written
  const going = Object.values(inflight).some((f) => f?.status && !['done', 'parked', 'failed'].includes(f.status))
  // nothing has changed and nothing is in flight: there is nothing new to read
  if (!going && db.get('select sig from source_pos where path = ?', dir(root))?.sig === sig) return true
  db.tx(() => {
    const landed = (archive ?? '')
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l)
        } catch {
          return null
        }
      })
      .filter((r) => r?.feature)
    const ids = new Set()
    const idFor = (name, tail) => {
      let id = `${pid}/${name}`
      if (ids.has(id)) id += `@${tail}`
      ids.add(id)
      return id
    }
    const write = (id, r, open) => {
      const runs = (r.timing ?? [])
        .filter((x) => x.start && (x.end || x.open) && ms(x.start) != null)
        .map((x) => ({
          n: x.n ?? null,
          lane: x.lane === 'walk' ? 'walk' : 'build',
          a: ms(x.start),
          b: x.open ? null : ms(x.end),
          open: !!x.open,
          turns: x.turns ?? null,
          cost_usd: x.tokens?.costUsd ?? 0,
          tokens: x.tokens
            ? {
                in: x.tokens.input ?? x.tokens.in ?? null,
                out: x.tokens.output ?? x.tokens.out ?? null,
                cache: x.tokens.cacheRead ?? x.tokens.cache ?? null,
              }
            : null,
          disp: (x.meter?.dispatches ?? []).map((d) => ({
            kind: d.kind ?? null,
            task: d.task == null ? null : String(d.task),
            ms: d.ms ?? 0,
            model: (d.model ?? '').replace('claude-', ''),
            description: d.description ?? '',
            tool_uses: d.toolUses ?? 0,
            test_runs: d.testRuns ?? 0,
          })),
        }))
        .filter((x) => x.open || x.b >= x.a)
        .sort((p, q) => p.a - q.a)
      const said = /^(audit|plan|build|walk)\b/.exec(r.progress?.label ?? '')?.[1] ?? null,
        st = stages(runs, said)
      db.put('feature', {
        id,
        project_id: pid,
        name: r.feature,
        open,
        status: open ? (r.status ?? null) : 'landed',
        picked_up: runs[0]?.a ?? null,
        landed_at: open ? null : ms(r.landedAt),
        size: r.size ?? null,
        cost_usd: r.costUsd ?? runs.reduce((n, x) => n + x.cost_usd, 0),
        fix_rounds: r.quality?.fixRounds ?? 0,
        parks: r.parks ?? 0,
        walk: (r.walk?.rounds ?? []).map((w) => w.verdict),
        extra: { tests: r.tests ?? null, verify: r.verify ?? null, stages: r.stages ?? null },
        pct: open ? (r.progress?.pct ?? null) : null,
        label: open ? (r.progress?.label ?? null) : null,
      })
      const keep = new Set()
      runs.forEach((x, i) => {
        const rid = `${id}#${x.lane}#${x.n ?? i + 1}`,
          { disp, ...row } = x
        keep.add(rid)
        const wrote = db.put('run', { id: rid, feature_id: id, project_id: pid, ...row, stage: st[i] })
        if (wrote || db.get('select count(*) n from dispatch where run_id = ?', rid).n !== disp.length) {
          db.run('delete from dispatch where run_id = ?', rid)
          disp.forEach((d, idx) =>
            db.run(
              'insert into dispatch (run_id, idx, kind, task, ms, model, description, tool_uses, test_runs) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
              rid,
              idx,
              d.kind,
              d.task,
              d.ms,
              d.model,
              d.description,
              d.tool_uses,
              d.test_runs,
            ),
          )
        }
      })
      // a run that was going and is on record no more: it ended without being written down
      for (const x of db.all('select id from run where feature_id = ? and open = 1', id))
        if (!keep.has(x.id)) {
          db.run('delete from dispatch where run_id = ?', x.id)
          db.del('run', { id: x.id, project_id: pid })
        }
      if (open && typeof r.progress?.pct === 'number') {
        const last = db.get('select pct, label from progress where feature_id = ? order by at desc limit 1', id)
        if (!last || last.pct !== r.progress.pct || (last.label ?? null) !== (r.progress.label ?? null)) {
          db.run(
            'insert or replace into progress (feature_id, at, pct, label) values (?, ?, ?, ?)',
            id,
            now,
            r.progress.pct,
            r.progress.label ?? null,
          )
          db.log('feature', { id, project_id: pid }, 'put', {
            id,
            pct: r.progress.pct,
            label: r.progress.label ?? null,
            at: now,
          })
        }
      }
    }
    for (const r of landed) write(idFor(r.feature, ms(r.landedAt) ?? 'x'), r, false)
    const open = new Set()
    for (const [feature, f] of Object.entries(inflight)) {
      if (!f) continue
      const run = openRun(f, now, alive),
        id = idFor(feature, 'open')
      open.add(id)
      write(
        id,
        {
          feature,
          status: f.status ?? null,
          progress: progressOf(root, feature, f),
          timing: run ? [...(f.timing ?? []), run] : f.timing,
          size: sizeOf(root, feature, f),
        },
        true,
      )
    }
    // a feature that was in flight and no longer is: it landed (and is on record above under its own row), or was
    // dropped
    if (flying != null)
      for (const f of db.all('select id, name from feature where project_id = ? and open = 1', pid))
        if (!open.has(f.id)) {
          if (f.id.endsWith('@open')) {
            for (const t of ['progress', 'run'])
              db.run(
                `delete from ${t === 'run' ? 'dispatch where run_id in (select id from run where feature_id = ?)' : 'progress where feature_id = ?'}`,
                f.id,
              )
            db.run('delete from run where feature_id = ?', f.id)
            db.del('feature', { id: f.id, project_id: pid })
          } else if (!ids.has(f.id)) db.put('feature', { id: f.id, open: false, status: 'dropped' })
        }
    for (const s of readStops(text(out) ?? ''))
      db.put('stop', {
        id: `${pid}/${s.feature}/${s.at}/${s.status}`,
        project_id: pid,
        feature: s.feature,
        at: s.at,
        status: s.status,
        why: s.why,
        next: s.next,
      })
    derive(db, pid, now, atWorkSince(root, inflight))
    db.run('insert or replace into source_pos (path, sig) values (?, ?)', dir(root), sig)
  })
  return true
}

/**
 * a project's fleet runs, worked out from every run of it on record: stretches of them with no gap over twenty minutes.
 * since: when the fleet at work now was launched (atWorkSince)
 */
export function derive(db, pid, now = Date.now(), since = null) {
  const feats = db.all('select id, name from feature where project_id = ?', pid),
    by = new Map(feats.map((f) => [f.id, { feature: f.name, timing: [] }]))
  for (const r of db.all('select feature_id, a, b, open from run where project_id = ?', pid))
    by.get(r.feature_id)?.timing.push({
      start: new Date(r.a).toISOString(),
      end: new Date(r.b ?? now).toISOString(),
      open: !!r.open,
    })
  const { runs, untimed } = fleetRuns([...by.values()]),
    keep = new Set(),
    last = runs.at(-1)
  // between two runs of the fleet at work now; one that ended before it was launched is another's
  if (since != null && last?.b >= since) last.open = true
  for (const r of runs) {
    const id = `${pid}@${r.a}`
    keep.add(id)
    db.put('fleet_run', {
      id,
      project_id: pid,
      a: r.a,
      b: r.open ? null : r.b,
      open: !!r.open,
      feats: r.feats,
      conf: 'inferred',
    })
  }
  for (const r of db.all('select id from fleet_run where project_id = ?', pid))
    if (!keep.has(r.id)) db.del('fleet_run', { id: r.id, project_id: pid })
  db.put('project', { id: pid, untimed })
}

/**
 * Which run each fleet transcript belongs to: the run it overlaps most; a folder named for a feature only ever holds
 * that feature's runs. Worked out, not recorded — and worked out again whenever either side has changed.
 */
export function link(db, pid, now = Date.now()) {
  const runs = db
    .all('select r.id, r.a, r.b, f.name from run r join feature f on f.id = r.feature_id where r.project_id = ?', pid)
    .map((r) => ({ ...r, b: r.b ?? now }))
  if (!runs.length) return
  db.tx(() => {
    for (const t of db.all(
      'select id, a, b, named, run_id from agent where project_id = ? and fleet = 1 and parent_id is null',
      pid,
    )) {
      const over = (x) => Math.min(t.b, x.b) - Math.max(t.a, x.a),
        own = runs.filter((x) => x.name === t.named)
      const hit = (own.length ? own : runs).filter((x) => over(x) > 0).sort((p, q) => over(q) - over(p))[0]?.id ?? null
      // the agents it sent out go with it — those it has sent since the last look too
      db.run('update agent set run_id = ? where parent_id = ? and run_id is not ?', hit, t.id, hit)
      if (hit === t.run_id) continue
      db.put('agent', { id: t.id, run_id: hit, conf: 'inferred' })
    }
  })
}
