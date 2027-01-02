// The fleet records and what is kept of them: the one that writes features, their runs and what each run sent out,
// parks and failures, fleet runs, and what a person has left out of the count.
// A landed feature is never removed: on another machine the records are not there, and the database is what is left.
import { readFileSync, statSync } from 'node:fs'
import { join, basename, sep } from 'node:path'
import { dir, progressOf, sizeOf, stages, atWorkSince } from './fleet.mjs'
import { openRun, fleetRuns } from './fleets.mjs'
import { readStops } from '../agents/activity.mjs'
import { problem, only } from '../core/problems.mjs'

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

const enc = (path) => path.replace(/[^a-zA-Z0-9]/g, '-'),
  LATELY = 10 * 60000 // enc: a folder as Claude Code names its transcripts' folder

export class Fleets {
  /**
   * @param {import('../core/store.mjs').Store} store
   * @param {import('../projects/index.mjs').Projects} projects
   * @param {import('../agents/index.mjs').Agents} agents
   */
  constructor(store, projects, agents) {
    this.store = store
    this.projects = projects
    this.agents = agents
  }

  /**
   * one project's fleet records into the database. Returns false if it keeps none; throws, with nothing changed, if
   * they cannot be read.
   */
  read(root, /** @type {any} */ { now = Date.now(), alive } = {}) {
    const { store: db, projects } = this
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
    const pid = projects.idOf(root, basename(root), now)
    let inflight = {}
    try {
      inflight = JSON.parse(flying ?? '{}')?.features ?? {}
    } catch (e) {
      throw new Error(`fleet.json is not whole: ${e.message}`, { cause: e })
    } // the fleet puts it in place in one go, so it is never half written
    const going = Object.values(inflight).some((f) => f?.status && !['done', 'parked', 'failed'].includes(f.status))
    // nothing has changed and nothing is in flight: there is nothing new to read
    if (!going && db.seen(dir(root)) === sig) return true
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
              db.run('delete from progress where feature_id = ?', f.id)
              db.run('delete from dispatch where run_id in (select id from run where feature_id = ?)', f.id)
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
      this.derive(pid, now, atWorkSince(root, inflight))
      db.saw(dir(root), sig)
    })
    return true
  }

  /**
   * a project's fleet runs, worked out from every run of it on record: stretches of them with no gap over twenty
   * minutes. since: when the fleet at work now was launched (atWorkSince)
   */
  derive(pid, now = Date.now(), since = null) {
    const { store: db, projects } = this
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
    projects.untimed(pid, untimed)
  }

  /**
   * Which run each fleet transcript belongs to: the run it overlaps most; a folder named for a feature only ever holds
   * that feature's runs. Worked out, not recorded — and worked out again whenever either side has changed.
   */
  link(pid, now = Date.now()) {
    const { store: db, agents } = this
    const runs = db
      .all('select r.id, r.a, r.b, f.name from run r join feature f on f.id = r.feature_id where r.project_id = ?', pid)
      .map((r) => ({ ...r, b: r.b ?? now }))
    if (!runs.length) return
    db.tx(() => {
      for (const t of db.all(
        'select id, a, b, named from agent where project_id = ? and fleet = 1 and parent_id is null',
        pid,
      )) {
        const over = (x) => Math.min(t.b, x.b) - Math.max(t.a, x.a),
          own = runs.filter((x) => x.name === t.named)
        const hit =
          (own.length ? own : runs).filter((x) => over(x) > 0).sort((p, q) => over(q) - over(p))[0]?.id ?? null
        agents.ranIn(t.id, hit)
      }
    })
  }

  /** leave a wait out of the count until it stops again · or count it again. false where there is no such feature */
  ignore(id, on = true, now = Date.now()) {
    const { store: db } = this
    const f = db.get('select id, project_id, name, open, status from feature where id = ?', id)
    if (!f) return false
    db.tx(() => {
      if (on)
        db.run(
          'insert into ignored (feature_id, at) values (?, ?) on conflict (feature_id) do update set at = excluded.at',
          id,
          now,
        )
      else db.run('delete from ignored where feature_id = ?', id)
      db.log('feature', f, 'put', { id, ignored: on }) // every page that counts waits hears of it
    })
    return true
  }

  /**
   * a fleet at work — its agents' transcripts are being written — in a project none of whose fleet records were found
   */
  missing(kept, { now, temp }) {
    const { store: db } = this
    const roots = kept.map((r) => enc(r) + '-fleet-'),
      skip = temp.map(enc)
    const busy = db.all(
      'select coalesce(g.parent_id, g.id) sid, p.id, p.name from agent g join project p on p.id = g.project_id where g.fleet = 1 and g.feature is not null and g.b > ? group by 1',
      now - LATELY,
    )
    const still = new Set()
    for (const { sid, id, name } of busy) {
      const path = db.pathOf(sid),
        dir = path?.split(sep).at(-2)
      if (!dir || skip.some((t) => dir.startsWith(t)) || roots.some((r) => dir.startsWith(r))) continue
      const root = db
        .all('select root from project_path where project_id = ?', id)
        .map((r) => r.root)
        .find((r) => dir.startsWith(enc(r) + '-fleet-'))
      still.add(`missing:${id}`)
      problem(
        db,
        `missing:${id}`,
        {
          kind: 'missing',
          project: name,
          what: `A fleet is running in ${name}, but its records weren't found`,
          why: root ? `Looked in ${join(root, '.builder', 'fleet')}` : `Its transcripts are in ${dir}`,
        },
        now,
      )
    }
    only(db, 'missing', still)
  }
}
