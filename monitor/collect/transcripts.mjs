// Reader: every Claude transcript under <config>/projects → the agents that ran and when they worked.
//   · every transcript: its stretches of work and tool calls per half minute (work.mjs) — bytes, never parsed
//   · in detail — each tool call with its kind (activity.mjs) and what the session cost, split by kind of agent
//     (spend.mjs), and what it did step by step (detail.mjs): a fleet worktree's transcripts always; any other when it has changed within the last day (a session
//     going now), or when it is asked for (detailOf: a session somebody opens)
// A session and the agents it sent out are read together, and only when one of their files has changed size or time.
// Nothing here is ever removed because a file is gone: the database is the copy that lasts.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { readWork, projectOf, rootOf, titleOf } from './work.mjs'
import { readTranscript, roleOf } from './activity.mjs'
import { readUsage, split, rates, costAt } from './spend.mjs'
import { projectFor } from './projects.mjs'
import { readDetail, writeSteps } from '../detail.mjs'

export const BANDS = ['read', 'edit', 'shell', 'tests', 'agents', 'think'] // as the database names them, in the order activity.mjs numbers them
const STEP = 600000, RECENT = 86400000
const json = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return undefined } }
const stat = (file) => { try { return statSync(file) } catch { return null } }

/**
 * Read what has changed since last time. since: a transcript untouched since then that the database has never seen is
 * left out (a first read takes the last weeks, not years); a fleet's are always read. Returns { read, roots }.
 */
export function readTranscripts(db, configDir, { since = 0, now = Date.now() } = {}) {
  const root = join(configDir, 'projects'), roots = new Map()
  let read = 0
  if (!existsSync(root)) return { read, roots }
  // steps read by an earlier way of reading them (summaries taken for requests, a pasted one left out, commits by the wrong line): read again when next looked at
  if (db.meta('steps') !== '5') { db.run('update agent set steps = null where steps is not null'); db.meta('steps', 5) }
  // runs read before a running one's cost was estimated: read again, though nothing in them has changed
  if (db.meta('estimates') !== '1') { for (const { id } of db.all("select id from agent where kind = 'run' and parent_id is null and priced = 0")) db.run("delete from source_pos where path like ? escape '\\'", `%/${id.replace(/[\\%_]/g, '\\$&')}.jsonl`); db.meta('estimates', 1) }
  for (const dir of readdirSync(root)) {
    let files
    try { files = readdirSync(join(root, dir)).filter((f) => f.endsWith('.jsonl')) } catch { continue }
    const at = dir.lastIndexOf('-fleet-'), fleet = at >= 0, named = fleet ? dir.slice(at + 7) : null
    for (const file of files) {
      const top = join(root, dir, file), st = stat(top), sub = join(root, dir, file.slice(0, -6), 'subagents')
      if (!st) continue
      let subs = []
      try { subs = readdirSync(sub).filter((f) => f.endsWith('.jsonl')).sort() } catch { /* it sent none out */ }
      const stats = subs.map((f) => stat(join(sub, f))), newest = Math.max(st.mtimeMs, ...stats.map((s) => s?.mtimeMs ?? 0))
      const sig = [st, ...stats].map((s) => (s ? `${s.size}:${Math.round(s.mtimeMs)}` : '-')).join(',')
      const had = db.get('select sig from source_pos where path = ?', top)?.sig
      if (had === sig || (!had && !fleet && newest < since)) continue
      try { db.tx(() => { session(db, { dir, top, sub, subs, fleet, named, roots, now, detail: fleet || newest > now - RECENT }); db.run('insert or replace into source_pos (path, sig) values (?, ?)', top, sig) }); read++ } catch (e) { if (process.env.MONITOR_DEBUG) console.error(top, e) /* unreadable this time: tried again when it changes */ }
    }
  }
  return { read, roots }
}

/**
 * Sessions and agent runs read before titles were kept: each one's title is read from its transcript, a few at a time
 * (most: how many in one go). Returns how many are still to do.
 */
export function readTitles(db, { most = 40, now = Date.now() } = {}) {
  const todo = db.all("select id from agent where kind != 'agent' and fleet = 0 and title is null and b > ? order by b desc", now - 60 * 86400000).filter((a) => !tried.has(a.id))
  for (const { id } of todo.slice(0, most)) {
    tried.add(id)
    const path = db.get("select path from source_pos where path like ? escape '\\'", `%/${id.replace(/[\\%_]/g, '\\$&')}.jsonl`)?.path
    let title = null
    try { if (path) title = titleOf(readFileSync(path)) } catch { /* gone, or too big to hold */ }
    if (title) db.put('agent', { id, title })
  }
  return Math.max(0, todo.length - most)
}
const tried = new Set() // looked at since this process began: one with no title is not read again and again

function one(db, file, { detail }) {
  let buf
  try { buf = readFileSync(file) } catch { return null } // gone, or too big to hold
  const w = readWork(buf)
  if (!w.stretches.length) return null
  let t = null, usage = null, did = null
  if (detail) { const text = buf.toString('utf8'); t = readTranscript(text); usage = readUsage(text); did = readDetail(text) }
  return { w, t, usage, did, a: t?.a ?? Math.min(...w.stretches.map((s) => s.a)), b: t?.b ?? Math.max(...w.stretches.map((s) => s.b)), calls: w.stretches.reduce((n, s) => n + s.n, 0) }
}
function store(db, id, row, r) {
  // what it is about: its own title, else (read in detail) the first thing it was asked
  const title = r.w.title ?? (r.did?.items.find((it) => it.kind === 'ask' && it.text[0] !== '/')?.text.split('\n')[0].slice(0, 120) || null)
  db.put('agent', { id, ...row, a: r.a, b: r.b, calls: r.calls, ...(title ? { title } : null) })
  db.run('delete from stretch where agent_id = ?', id)
  r.w.stretches.forEach((s, i) => db.run('insert into stretch (agent_id, idx, a, b, n, bins) values (?, ?, ?, ?, ?, ?)', id, i, s.a, s.b, s.n, JSON.stringify(s.bins)))
  if (r.t) {
    db.run('delete from call where agent_id = ?', id); db.run('delete from call_minute where agent_id = ?', id)
    for (let i = 0; i < r.t.ev.length; i += 3) db.run('insert into call (agent_id, at, band, ms) values (?, ?, ?, ?)', id, r.t.a + Math.round(r.t.ev[i] * 1000), BANDS[r.t.ev[i + 1]], Math.round(r.t.ev[i + 2] * 1000))
  }
  if (r.did) writeSteps(db, id, r.did) // what it did, step by step (detail.mjs)
}

/**
 * Read one session in detail now — it and the agents it sent out: its tool calls by kind, and what it cost if it says.
 * For a session read before only for its stretches of work. False if its transcript is no longer there.
 */
export function detailOf(db, sid, now = Date.now()) {
  const top = db.get("select path from source_pos where path like ? escape '\\'", `%/${sid.replace(/[\\%_]/g, '\\$&')}.jsonl`)?.path
  if (!top || !existsSync(top)) return false
  const dir = top.slice(0, top.lastIndexOf('/')), name = dir.slice(dir.lastIndexOf('/') + 1), at = name.lastIndexOf('-fleet-'), sub = join(top.slice(0, -6), 'subagents')
  let subs = []
  try { subs = readdirSync(sub).filter((f) => f.endsWith('.jsonl')).sort() } catch { /* it sent none out */ }
  db.tx(() => session(db, { dir: name, top, sub, subs, fleet: at >= 0, named: at >= 0 ? name.slice(at + 7) : null, roots: new Map(), now, detail: true }))
  return true
}

function session(db, { dir, top, sub, subs, fleet, named, roots, now, detail = fleet }) {
  const sid = top.slice(top.lastIndexOf('/') + 1, -6), r = one(db, top, { detail })
  const cwd = r?.w.cwd ?? null, { project, feature } = projectOf(cwd), headless = r?.w.entry === 'sdk-cli' || fleet
  const pid = (c, name) => { const at = rootOf(c); if (at && !roots.has(at)) roots.set(at, name); return projectFor(db, at, name, now) }
  const mine = r ? pid(cwd, project) : null
  if (r) store(db, sid, { project_id: mine, feature, kind: headless ? 'run' : 'session', role: fleet ? 'orchestrator' : null, model: r.t?.model ?? r.w.model, fleet, named, conf: 'recorded' }, r)
  const priced = [{ role: 'orchestrator', rows: r?.usage?.rows ?? [] }]
  for (const f of subs) {
    const s = one(db, join(sub, f), { detail })
    if (!s) continue
    const meta = json(join(sub, f.slice(0, -6) + '.meta.json')), { role, task } = roleOf(meta), c = s.w.cwd ?? cwd, own = projectOf(c)
    const picked = (meta?.pickedEffortModel ?? '').replace('claude-', '') || null
    store(db, `${sid}/${f.slice(0, -6)}`, { project_id: pid(c, own.project), feature: own.feature, parent_id: r ? sid : null, kind: 'agent', role, task, what: (meta?.description ?? '').slice(0, 60) || null, model: picked ?? s.t?.model ?? s.w.model, fleet, named, conf: 'recorded' }, s)
    if (s.usage?.rows.length) priced.push({ role, rows: s.usage.rows })
  }
  // what the session cost, by ten minutes, kind of agent and model: the total is the recorded one, only the split is arithmetic
  if (!detail || !r?.usage?.rows.length) return
  db.run('delete from spend where agent_id = ?', sid)
  // priced: 1, its cost is recorded · 2, a headless run that has not recorded one (it is still going): worked out from its tokens · 0, neither
  const rows = priced.flatMap((p) => p.rows), rate = r.usage.cost || headless ? ratesFor(db, new Set(rows.map((x) => x[1])), now) : {}, cost = r.usage.cost ?? costAt(rows, rate)
  if (!r.usage.cost && !Object.keys(cost).length) { db.put('agent', { id: sid, priced: 0 }); return }
  const cell = new Map()
  for (const [ts, role, model, usd] of split(priced, cost, rate)) { const k = `${Math.floor(ts / STEP)}|${role}|${model.replace('claude-', '')}`; cell.set(k, (cell.get(k) ?? 0) + usd) }
  for (const [k, usd] of cell) { const [step, role, model] = k.split('|'); db.run('insert into spend (agent_id, step, role, model, usd) values (?, ?, ?, ?, ?)', sid, +step, role, model, usd) }
  db.put('agent', { id: sid, priced: r.usage.cost ? 1 : 2 })
}

const known = new WeakMap() // a database → model → { rate, at }: what its tokens come to, looked up once an hour
/** what the tokens of each of these models comes to, from the last few sessions that used it and recorded their cost */
function ratesFor(db, models, now) {
  const had = known.get(db) ?? known.set(db, new Map()).get(db), out = {}
  for (const m of models) {
    let k = had.get(m)
    if (!k?.rate || now - k.at > 3600000) { // none yet: looked for again, for one may have ended since
      const from = []
      for (const { id } of db.all('select a.id from agent a where a.priced = 1 and a.parent_id is null and exists (select 1 from spend s where s.agent_id = a.id and s.model = ?) order by a.b desc limit 6', m.replace('claude-', ''))) {
        const top = db.get("select path from source_pos where path like ? escape '\\'", `%/${id.replace(/[\\%_]/g, '\\$&')}.jsonl`)?.path
        try {
          const t = readUsage(readFileSync(top, 'utf8')), sub = join(top.slice(0, -6), 'subagents')
          if (t.cost) from.push({ cost: t.cost, rows: [t, ...(existsSync(sub) ? readdirSync(sub).filter((f) => f.endsWith('.jsonl')).map((f) => readUsage(readFileSync(join(sub, f), 'utf8'))) : [])].flatMap((x) => x.rows) })
        } catch { /* its transcript is gone */ }
      }
      had.set(m, k = { rate: rates(from)[m] ?? null, at: now })
    }
    if (k.rate) out[m] = k.rate
  }
  return out
}
