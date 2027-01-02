// Tokens written, for the token monitor (app/views/tokens/draw.js), and the agents at work now, for the treemap.
// Output tokens, as the Tokens a second KPI counts them (agents/pace.mjs): a reply counts when it is finished.
//
//   about(db)               agent id → { project, feature, work, model, name } — what it is counted under
//   tokensView(db, now)     { now, since, todo, periods: { hour, 1, 7, 30, 90 }, tens, hours }
//       periods   { by, at: [start, …], rows: { project: [{ name, v: [per bar] }], work, model } }, the largest first
//       tens the last 24 hours by ten minutes: { at: the first, v } · hours: 91 days by the hour: { at: [day, …], v:
//       [[24], …] }
//       since     the first there is on record · todo: transcripts not read for their tokens yet
//   tokensNow(db, now) { now, step, end, landed, rows: as above, a value every `step` ms, runs } — tokens a second
//   over the minute before
//       runs      [{ project, work, model, v }] the same by all three at once; work: as a run as a whole (runKind)
//   agentsNow(db, now) { now, agents: [{ id, name, project, feature, work, run, model, a, out }] } — out: in the last
//   ten minutes · run: as in runs
import { bucketsOf, startOf } from '../../app/lib/buckets.js'
import { runKind, workOf } from '../../app/lib/work.js'
import { modelOf } from '../agents/tokens.mjs'
import { STEP, POINTS, aliveOf } from '../agents/pace.mjs'
import { THROWAWAY } from './work.mjs'
import { HOUR, MINUTE, PERIODS } from '../../app/schema/units.js'

const DAYS = PERIODS.map(([days]) => days),
  TEN = 10 * MINUTE
export const DIMS = ['project', 'work', 'model']

/** the projects that are not copies made for a test: id → name */
export const projectNames = (db) =>
  new Map(
    db
      .all(
        'select p.id, p.name, group_concat(r.root, char(10)) roots from project p left join project_path r on r.project_id = p.id group by p.id',
      )
      .filter((p) => !p.roots || p.roots.split('\n').some((r) => !THROWAWAY.test(r)))
      .map((p) => [p.id, p.name]),
  )
export function about(db) {
  const names = projectNames(db),
    out = new Map()
  for (const a of db.all(
    'select a.id, a.project_id pid, a.kind, a.role, a.feature, a.model, a.what, a.title, r.stage from agent a left join run r on r.id = a.run_id',
  ))
    if (names.has(a.pid))
      out.set(a.id, {
        pid: a.pid,
        project: names.get(a.pid),
        feature: a.feature,
        work: workOf(a),
        run: runKind(a),
        stage: a.stage,
        model: a.model ? modelOf(a.model) : null,
        name: a.what ?? a.title,
      })
  return out
}

/** rows of values, one for each name a dimension has: add(info, i, v), then the largest first */
export function sums(n) {
  const all = Object.fromEntries(DIMS.map((d) => [d, new Map()]))
  return {
    add(who, i, v) {
      for (const d of DIMS) {
        const k = who[d] ?? 'not recorded',
          m = all[d]
        ;(m.get(k) ?? m.set(k, new Array(n).fill(0)).get(k))[i] += v
      }
    },
    rows: (round = (x) => x) =>
      Object.fromEntries(
        DIMS.map((d) => [
          d,
          [...all[d]]
            .map(([name, v]) => ({ name, v: v.map(round), sum: v.reduce((a, b) => a + b, 0) }))
            .sort((a, b) => b.sum - a.sum)
            .map(({ name, v }) => ({ name, v })),
        ]),
      ),
  }
}
/** which of the buckets that begin at these moments one falls in; -1 before the first */
export const place = (at, t) => {
  let lo = 0,
    hi = at.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (at[m] <= t) lo = m + 1
    else hi = m
  }
  return lo - 1
}

export function tokensView(db, now = Date.now()) {
  const who = about(db),
    minute = Math.floor(now / MINUTE) * MINUTE,
    hour = startOf('hour', now),
    days = 91
  const at = {
    hour: { by: 'minute', at: Array.from({ length: 60 }, (_, i) => minute - (59 - i) * MINUTE) },
    ...Object.fromEntries(
      DAYS.map((d) => {
        const b = bucketsOf(d, now)
        return [d, { by: b.by, at: b.at }]
      }),
    ),
  }
  const periods = Object.entries(at).map(([id, p]) => ({ id, ...p, sum: sums(p.at.length) }))
  const tens = { at: hour - 23 * HOUR, v: new Array(144).fill(0) },
    dayAt = Array.from({ length: days }, (_, i) => startOf('day', now, i - days + 1)),
    hours = dayAt.map(() => new Array(24).fill(0))
  const from = Math.min(dayAt[0], ...periods.map((p) => p.at[0]))
  for (const r of db.all(
    'select agent_id id, minute, model, out from tokens where minute >= ? and out > 0',
    Math.floor(from / MINUTE),
  )) {
    const a = who.get(r.id),
      t = r.minute * MINUTE
    if (!a || t > now) continue
    const it = { project: a.project, work: a.work, model: r.model }
    for (const p of periods) if (t >= p.at[0]) p.sum.add(it, place(p.at, t), r.out)
    const ten = Math.floor((t - tens.at) / TEN)
    if (ten >= 0 && ten < 144) tens.v[ten] += r.out
    const d = place(dayAt, t)
    if (d >= 0) hours[d][new Date(t).getHours()] += r.out
  }
  const since = db.get('select min(minute) m from tokens')?.m
  return {
    now,
    since: since == null ? null : since * MINUTE,
    todo: db.get('select count(*) n from agent where counted is null').n,
    periods: Object.fromEntries(periods.map((p) => [p.id, { by: p.by, at: p.at, rows: p.sum.rows() }])),
    tens,
    hours: { at: dayAt, v: hours },
  }
}

const NONE = { project: 'not recorded', work: 'other', run: 'other', model: null }
export function tokensNow(db, now = Date.now()) {
  const end = Math.floor(now / STEP) * STEP,
    first = end - (POINTS - 1) * STEP,
    who = about(db),
    s = sums(POINTS),
    runs = new Map()
  let landed = 0
  // a session taken up again starts with a copy of what it was: a reply is counted once
  for (const r of db.all('select min(agent_id) id, max(at) at, max(out) out from live_reply group by live_reply.id')) {
    if (!r.out || r.at > now) continue
    if (r.at > end - 5 * MINUTE && r.at <= end) landed += r.out
    const it = who.get(r.id) ?? NONE,
      key = JSON.stringify([it.project, it.run, it.model]),
      one = runs.get(key) ?? { project: it.project, work: it.run, model: it.model, v: new Array(POINTS).fill(0) }
    runs.set(key, one)
    for (let i = Math.max(0, Math.ceil((r.at - first) / STEP)); i < POINTS && first + i * STEP - r.at < MINUTE; i++) {
      s.add(it, i, r.out / 60)
      one.v[i] += r.out / 60
    }
  }
  const tenth = (v) => Math.round(v * 10) / 10
  return {
    now,
    step: STEP,
    end,
    landed,
    rows: s.rows(tenth),
    runs: [...runs.values()].map((r) => ({ ...r, v: r.v.map(tenth) })),
  }
}

export function agentsNow(db, now = Date.now()) {
  const who = about(db),
    alive = aliveOf(db, now),
    out = new Map(
      db
        .all('select agent_id id, sum(out) n from live_reply where at > ? and at <= ? group by 1', now - TEN, now)
        .map((r) => [r.id, r.n]),
    )
  const at = new Map() // the agent → when what it is at began: a turn that is not over
  for (const t of db.all('select agent_id id, a, b from live_turn where a <= ? and (b is null or b > ?)', now, now))
    if (t.b != null || alive(t.id)) at.set(t.id, Math.max(at.get(t.id) ?? 0, t.a))
  return {
    now,
    agents: [...at]
      .filter(([id]) => who.has(id))
      .map(([id, a]) => {
        const { name, project, feature, work, run, model } = who.get(id)
        return {
          id,
          name: name ?? (id.includes('/') ? 'an agent' : 'a session'),
          project,
          feature,
          work,
          run,
          model,
          a,
          out: out.get(id) ?? 0,
        }
      })
      .sort((x, y) => x.a - y.a),
  }
}
