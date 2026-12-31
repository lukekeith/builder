// What each run came to, for Run density (app/lib/density.js): one figure at a time, by ten minutes, for every agent
// the work feed has (views.mjs workView).
//
//   MEASURES                            the figures there are, by the names of their KPIs
//   measureView(db, id, { days, now })  → { exported, measure, step, reading, runs: { agent id: [ten minutes, how much,
//                                       …] } } — ten minutes: counted from 1970. An agent with none is not in it.
//       reading  its transcripts are still being read for this one for the first time
//
//   tokens         what it wrote (output)
//   spend          dollars. A session records its cost for itself and the agents it sent out, by kind of agent and
//                  model (collect/spend.mjs); each kind's is shared out among its agents by the tokens each
//                  used. One at the keyboard records it only when it ends
//   lines-added · test-runs · failed-steps   from the steps of its transcript (collect/tally.mjs)
//   files-changed  different files. A session is a run for each spell of work: a file counts once in each
import { ROLES } from '../collect/spend.mjs'

export const STEP = 600000
const DAY = 86400000,
  COLS = { 'lines-added': 'added', 'test-runs': 'tests', 'failed-steps': 'failed' }

const tokens = (db, from) =>
  db.all('select agent_id id, minute / 10 step, sum(out) v from tokens where minute >= ? group by 1, 2', from * 10)

const tallied = (col) => (db, from) =>
  db.all(`select agent_id id, step, ${col} v from tally where step >= ? and ${col} > 0`, from)

function files(db, from) {
  const spells = new Map()
  for (const s of db.all(
    "select s.agent_id id, s.idx, s.b from stretch s join agent a on a.id = s.agent_id where a.kind = 'session' and s.b >= ? order by s.a",
    from * STEP,
  )) {
    if (!spells.has(s.id)) spells.set(s.id, [])
    spells.get(s.id).push(s)
  }
  const seen = new Set(),
    out = new Map()
  for (const { id, step, file } of db.all(
    'select agent_id id, step, file from touched where step >= ? order by step',
    from,
  )) {
    const spell = spells.get(id)?.find((s) => s.b >= step * STEP)?.idx ?? '',
      key = `${id}|${spell}|${file}`
    if (seen.has(key)) continue
    seen.add(key)
    const at = `${id}|${step}`
    if (!out.has(at)) out.set(at, { id, step, v: 0 })
    out.get(at).v++
  }
  return [...out.values()]
}

function spend(db, from) {
  const used = new Map() // session, ten minutes, kind of agent and model → [agent, weighted tokens]
  for (const r of db.all(
    `select t.agent_id id, a.role, t.minute / 10 step, replace(t.model, 'claude-', '') model,
        sum(t.input + 5.0 * t.out + 1.25 * t.written + 0.1 * t.read) w
      from tokens t join agent a on a.id = t.agent_id where t.minute >= ? group by 1, 3, 4`,
    from * 10,
  )) {
    const [root, sub] = r.id.split('/'),
      role = !sub ? 'orchestrator' : ROLES.includes(r.role) ? r.role : 'other',
      key = `${root}|${r.step}|${role}|${r.model}`
    if (!used.has(key)) used.set(key, [])
    used.get(key).push([r.id, r.w])
  }
  const out = []
  for (const c of db.all('select agent_id id, step, role, model, usd from spend where step >= ? and usd > 0', from)) {
    const of = used.get(`${c.id}|${c.step}|${c.role}|${c.model.replace('claude-', '')}`) ?? [],
      all = of.reduce((n, [, w]) => n + w, 0)
    for (const [id, w] of of) if (all > 0) out.push({ id, step: c.step, v: (c.usd * w) / all })
  }
  return out
}

const READ = {
  tokens,
  spend,
  'files-changed': files,
  ...Object.fromEntries(Object.entries(COLS).map(([id, col]) => [id, tallied(col)])),
}
export const MEASURES = Object.keys(READ)

export function measureView(db, id, { days = 35, now = Date.now() } = {}) {
  const from = Math.floor((now - days * DAY) / STEP),
    runs = {},
    cells = new Map()
  for (const { id: agent, step, v } of READ[id](db, from)) {
    const key = `${agent}|${step}`
    if (cells.has(key)) runs[agent][cells.get(key)] += v
    else cells.set(key, (runs[agent] ??= []).push(step, v) - 1)
  }
  if (id === 'spend')
    for (const list of Object.values(runs)) for (let i = 1; i < list.length; i += 2) list[i] = +list[i].toFixed(4)
  return {
    exported: new Date(now).toISOString(),
    measure: id,
    step: STEP,
    reading: id !== 'tokens' && id !== 'spend' && +(db.meta('untallied') ?? 0) > 0,
    runs,
  }
}
