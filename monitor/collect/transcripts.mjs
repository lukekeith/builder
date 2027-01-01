// Reader: every Claude transcript under <config>/projects → the agents that ran and when they worked.
//   · every transcript: its stretches of work and tool calls per half minute (work.mjs) — bytes, never parsed
//   · in detail — each tool call with its kind (activity.mjs) and what the session cost, split by kind of agent
//     (spend.mjs), and what it did step by step (detail.mjs): a fleet worktree's transcripts always; any other when it
//     has changed within the last day (a session
//     going now), when it is asked for (detailOf: a session somebody opens), or in its turn (tally.mjs keep): all are
//     in the end
// A session and the agents it sent out are read together, and only when one of their files has changed size or time.
// One read in detail is then followed: what it says is kept in memory for as long as it keeps being written to, only
// the lines added since are read, each parsed once, and only the rows they change are written.
// Nothing here is ever removed because a file is gone: the database is the copy that lasts.
import { readFileSync, readdirSync, statSync, existsSync, openSync, readSync, closeSync } from 'node:fs'
import { join, sep } from 'node:path'
import { readWork, workReader, projectOf, rootOf, titleOf } from './work.mjs'
import { callReader, linesOf, roleOf } from './activity.mjs'
import { readUsage, usageReader, split, rates, costAt, priceOf } from './spend.mjs'
import { projectFor } from './projects.mjs'
import { callsMoved } from '../feeds/calls.mjs'
import { problem, solved } from '../feeds/problems.mjs'
import { detailReader, writeSteps } from '../feeds/detail.mjs'
import { paceReader, writeLive } from '../feeds/pace.mjs'
import { writeTally } from './tally.mjs'
import { tokenReader, writeTokens } from './tokens.mjs'

// as the database names them, in the order activity.mjs numbers them
export const BANDS = ['read', 'edit', 'shell', 'tests', 'agents', 'think']
const STEP = 600000,
  RECENT = 86400000
const json = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}
const stat = (file) => {
  try {
    return statSync(file)
  } catch {
    return null
  }
}

/**
 * Read what has changed since last time. since: a transcript untouched since then that the database has never seen is
 * left out (a first read takes the last weeks, not years); a fleet's are always read. Returns { read, roots }.
 */
export function readTranscripts(db, configDir, { since = 0, now = Date.now() } = {}) {
  const root = join(configDir, 'projects'),
    roots = new Map()
  let read = 0
  if (!existsSync(root)) return { read, roots }
  // steps read by an earlier way of reading them (summaries taken for requests, a pasted one left out, commits by the
  // wrong line): read again when next looked at — where there is still a transcript to read: the steps of one that is
  // gone stay as they are
  if (db.meta('steps') !== '5') {
    const tops = new Map(
      db.all('select path from source_pos').map((r) => [r.path.slice(r.path.lastIndexOf(sep) + 1, -6), r.path]),
    )
    for (const { id } of db.all('select id from agent where steps is not null')) {
      const [sid, sub] = id.split('/'),
        top = tops.get(sid)
      if (top && existsSync(sub ? join(top.slice(0, -6), 'subagents', `${sub}.jsonl`) : top))
        db.run('update agent set steps = null where id = ?', id)
    }
    db.meta('steps', 5)
  }
  // runs read before a running one's cost was estimated: read again, though nothing in them has changed
  if (db.meta('estimates') !== '1') {
    for (const { id } of db.all("select id from agent where kind = 'run' and parent_id is null and priced = 0"))
      db.run("delete from source_pos where path like ? escape '\\'", `%/${id.replace(/[\\%_]/g, '\\$&')}.jsonl`)
    db.meta('estimates', 1)
  }
  for (const dir of readdirSync(root)) {
    let files
    try {
      files = readdirSync(join(root, dir)).filter((f) => f.endsWith('.jsonl'))
    } catch {
      continue
    }
    for (const file of files) if (look(db, join(root, dir, file), { since, now, roots })) read++
  }
  for (const [top, x] of followed(db)) if (now - x.at > KEPT) followed(db).delete(top)
  return { read, roots }
}
/** read one session, and the agents it sent out, if any of their files has changed: true if it did */
export function look(db, top, { since = 0, now = Date.now(), roots = new Map() } = {}) {
  const [dir, file] = top.split(sep).slice(-2),
    at = dir.lastIndexOf('-fleet-'),
    fleet = at >= 0,
    named = fleet ? dir.slice(at + 7) : null,
    st = stat(top),
    sub = join(top.slice(0, -6), 'subagents')
  if (!st || !file.endsWith('.jsonl')) return false
  let subs = []
  try {
    subs = readdirSync(sub)
      .filter((f) => f.endsWith('.jsonl'))
      .sort()
  } catch {
    /* it sent none out */
  }
  const stats = subs.map((f) => stat(join(sub, f))),
    newest = Math.max(st.mtimeMs, ...stats.map((s) => s?.mtimeMs ?? 0))
  const sig = [st, ...stats].map((s) => (s ? `${s.size}:${Math.round(s.mtimeMs)}` : '-')).join(',')
  const had = db.get('select sig from source_pos where path = ?', top)?.sig
  if (had === sig || (!had && !fleet && newest < since)) return false
  try {
    db.tx(() => {
      session(db, {
        dir,
        top,
        sub,
        subs,
        fleet,
        named,
        roots,
        now,
        detail: fleet || !!had || newest > now - RECENT,
        live: !THROWAWAY.test(dir),
      })
      db.run('insert or replace into source_pos (path, sig) values (?, ?)', top, sig)
    })
    solved(db, top)
    return true
  } catch (e) {
    followed(db).delete(top)
    problem(db, top, {
      kind: 'transcript',
      project: null,
      what: 'A transcript could not be read',
      why: `${top}: ${e.message}`,
    })
    if (process.env.MONITOR_DEBUG) console.error(top, e)
    return false /* unreadable this time: read from its start when it next changes */
  }
}

const following = new WeakMap(),
  KEPT = 30 * 60000,
  PIECE = 8 << 20,
  THROWAWAY = /^-(private-)?(tmp|var-folders)-/
/**
 * the sessions being followed: the transcript → { at: last read, files: file → how far it was read, and what it said }
 */
const followed = (db) => following.get(db) ?? following.set(db, new Map()).get(db)
/** read what was added to a file since last time: { first, more } — more: there was something */
function follow(files, path) {
  let f = files.get(path)
  const st = statSync(path)
  if (!f || st.size < f.pos || st.ino !== f.ino)
    files.set(
      path,
      (f = {
        ino: st.ino,
        pos: 0,
        part: Buffer.alloc(0),
        work: workReader(),
        call: callReader(),
        usage: usageReader(),
        did: detailReader(),
        pace: paceReader(),
        tokens: tokenReader(),
      }),
    )
  const first = f.pos === 0,
    from = f.pos,
    fd = openSync(path, 'r')
  try {
    for (;;) {
      const buf = Buffer.allocUnsafe(Math.min(PIECE, Math.max(1, st.size - f.pos))),
        n = readSync(fd, buf, 0, buf.length, f.pos)
      if (!n) break
      f.pos += n
      const all = f.part.length ? Buffer.concat([f.part, buf.subarray(0, n)]) : buf.subarray(0, n),
        to = all.lastIndexOf(10)
      f.part = Buffer.from(all.subarray(to + 1)) // the last line may still be being written
      if (to < 0) continue
      const lines = all.subarray(0, to + 1)
      f.work.push(lines)
      for (const o of linesOf(lines.toString('utf8')))
        for (const r of [f.call, f.usage, f.did, f.pace, f.tokens]) r.take(o)
    }
  } finally {
    closeSync(fd)
  }
  return { f, first, more: f.pos > from }
}

/**
 * Sessions and agent runs read before titles were kept: each one's title is read from its transcript, a few at a time
 * (most: how many in one go). Returns how many are still to do.
 */
export function readTitles(db, { most = 40, now = Date.now() } = {}) {
  const todo = db
    .all(
      "select id from agent where kind != 'agent' and fleet = 0 and title is null and b > ? order by b desc",
      now - 60 * 86400000,
    )
    .filter((a) => !tried.has(a.id))
  for (const { id } of todo.slice(0, most)) {
    tried.add(id)
    const path = db.get(
      "select path from source_pos where path like ? escape '\\'",
      `%/${id.replace(/[\\%_]/g, '\\$&')}.jsonl`,
    )?.path
    let title = null
    try {
      if (path) title = titleOf(readFileSync(path))
    } catch {
      /* gone, or too big to hold */
    }
    if (title) db.put('agent', { id, title })
  }
  return Math.max(0, todo.length - most)
}
const tried = new Set() // looked at since this process began: one with no title is not read again and again

function one(file, files) {
  let w,
    x = null
  try {
    if (files) {
      x = follow(files, file)
      w = x.f.work.result()
    } else w = readWork(readFileSync(file))
  } catch {
    return null
  } // gone, or too big to hold
  if (!w.stretches.length) return null
  return {
    w,
    x,
    usage: x?.f.usage.result() ?? null,
    did: x?.f.did.result() ?? null,
    a: x?.f.call.a ?? Math.min(...w.stretches.map((s) => s.a)),
    b: x?.f.call.b ?? Math.max(...w.stretches.map((s) => s.b)),
    calls: w.stretches.reduce((n, s) => n + s.n, 0),
  }
}
function store(db, id, row, r) {
  // what it is about: its own title, else (read in detail) the first thing it was asked
  const title =
    r.w.title ??
    (r.did?.items
      .find((it) => it.kind === 'ask' && it.text[0] !== '/')
      ?.text.split('\n')[0]
      .slice(0, 120) ||
      null)
  db.put('agent', { id, ...row, a: r.a, b: r.b, calls: r.calls, ...(title ? { title } : null) })
  const from = r.x && !r.x.first ? r.x.f.work.fresh() : (r.x?.f.work.fresh(), 0)
  db.run('delete from stretch where agent_id = ? and idx >= ?', id, from)
  r.w.stretches
    .slice(from)
    .forEach((s, i) =>
      db.run(
        'insert into stretch (agent_id, idx, a, b, n, bins) values (?, ?, ?, ?, ?, ?)',
        id,
        from + i,
        s.a,
        s.b,
        s.n,
        JSON.stringify(s.bins),
      ),
    )
  if (!r.x) return // the rest of it is read later (tally.mjs keep)
  const c = r.x.f.call.fresh(),
    at = r.x.f.did.fresh()
  if (r.x.first) {
    db.run('delete from call where agent_id = ?', id)
    db.run('delete from call_minute where agent_id = ?', id)
  } else if (c) db.run('delete from call where agent_id = ? and at >= ?', id, c.from)
  for (const [t, band, ms] of c?.calls ?? [])
    db.run('insert into call (agent_id, at, band, ms) values (?, ?, ?, ?)', id, t, BANDS[band], ms)
  if (r.x.first || c) callsMoved(db, id)
  writeTokens(db, id, r.x.f.tokens, r.x.first)
  if (r.did) {
    writeSteps(db, id, r.did, r.x.first ? 0 : at)
    writeTally(db, id, r.did, r.x.first ? 0 : at)
  } // what it did, step by step (detail.mjs), and what that comes to (tally.mjs)
}

/**
 * Read one session in detail now — it and the agents it sent out: its tool calls by kind, and what it cost if it says.
 * For a session read before only for its stretches of work. False if its transcript is no longer there.
 */
export function detailOf(db, sid, now = Date.now()) {
  const top = db.get(
    "select path from source_pos where path like ? escape '\\'",
    `%/${sid.replace(/[\\%_]/g, '\\$&')}.jsonl`,
  )?.path
  if (!top || !existsSync(top)) return false
  const dir = top.slice(0, top.lastIndexOf('/')),
    name = dir.slice(dir.lastIndexOf('/') + 1),
    at = name.lastIndexOf('-fleet-'),
    sub = join(top.slice(0, -6), 'subagents')
  let subs = []
  try {
    subs = readdirSync(sub)
      .filter((f) => f.endsWith('.jsonl'))
      .sort()
  } catch {
    /* it sent none out */
  }
  db.tx(() =>
    session(db, {
      files: new Map(),
      dir: name,
      top,
      sub,
      subs,
      fleet: at >= 0,
      named: at >= 0 ? name.slice(at + 7) : null,
      roots: new Map(),
      now,
      detail: true,
    }),
  )
  return true
}

function session(db, { files = null, dir, top, sub, subs, fleet, named, roots, now, detail = fleet, live = false }) {
  if (detail && !files) {
    const all = followed(db),
      x = all.get(top) ?? all.set(top, { files: new Map() }).get(top)
    x.at = now
    files = x.files
  }
  const sid = top.slice(top.lastIndexOf(sep) + 1, -6),
    r = one(top, files)
  // the last minutes of each, for the real-time KPIs
  const lately = (id, s) => {
    if (live && s.x?.more) {
      const p = s.x.f.pace,
        rate = ratesFor(db, new Set(p.replies.filter((x) => x.at > now - 6e5).map((x) => x.row[1])), now)
      writeLive(db, id, p, (row) => (rate[row[1]] ? priceOf(row, rate[row[1]]) : 0), now)
    }
  }
  const cwd = r?.w.cwd ?? null,
    { project, feature } = projectOf(cwd),
    headless = r?.w.entry === 'sdk-cli' || fleet
  const pid = (c, name) => {
    const at = rootOf(c)
    if (at && !roots.has(at)) roots.set(at, name)
    return projectFor(db, at, name, now)
  }
  const mine = r ? pid(cwd, project) : null
  if (r && (r.x?.more ?? true))
    store(
      db,
      sid,
      {
        project_id: mine,
        feature,
        kind: headless ? 'run' : 'session',
        role: fleet ? 'orchestrator' : null,
        model: r.x?.f.call.model ?? r.w.model,
        fleet,
        named,
        conf: 'recorded',
      },
      r,
    )
  if (r) lately(sid, r)
  const priced = [{ role: 'orchestrator', rows: r?.usage?.rows ?? [] }]
  for (const f of subs) {
    const s = one(join(sub, f), files)
    if (!s) continue
    if (s.usage?.rows.length)
      priced.push({
        role: (s.x.f.role ??= roleOf(json(join(sub, f.slice(0, -6) + '.meta.json'))).role),
        rows: s.usage.rows,
      })
    if (s.x && !s.x.more) continue // as it was
    const meta = json(join(sub, f.slice(0, -6) + '.meta.json')),
      { role, task } = roleOf(meta),
      c = s.w.cwd ?? cwd,
      own = projectOf(c)
    const picked = (meta?.pickedEffortModel ?? '').replace('claude-', '') || null
    store(
      db,
      `${sid}/${f.slice(0, -6)}`,
      {
        project_id: pid(c, own.project),
        feature: own.feature,
        parent_id: r ? sid : null,
        kind: 'agent',
        role,
        task,
        what: (meta?.description ?? '').slice(0, 60) || null,
        model: picked ?? s.x?.f.call.model ?? s.w.model,
        fleet,
        named,
        conf: 'recorded',
      },
      s,
    )
    lately(`${sid}/${f.slice(0, -6)}`, s)
  }
  // what the session cost, by ten minutes, kind of agent and model: the total is the recorded one, only the split is
  // arithmetic
  if (!detail || !r?.usage?.rows.length) return
  db.run('delete from spend where agent_id = ?', sid)
  // priced: 1, its cost is recorded · 2, a headless run that has not recorded one (it is still going): worked out from
  // its tokens · 0, neither
  const rows = priced.flatMap((p) => p.rows),
    rate = r.usage.cost || headless ? ratesFor(db, new Set(rows.map((x) => x[1])), now) : {},
    cost = r.usage.cost ?? costAt(rows, rate)
  if (!r.usage.cost && !Object.keys(cost).length) {
    db.put('agent', { id: sid, priced: 0 })
    return
  }
  const cell = new Map()
  for (const [ts, role, model, usd] of split(priced, cost, rate)) {
    const k = `${Math.floor(ts / STEP)}|${role}|${model.replace('claude-', '')}`
    cell.set(k, (cell.get(k) ?? 0) + usd)
  }
  for (const [k, usd] of cell) {
    const [step, role, model] = k.split('|')
    db.run('insert into spend (agent_id, step, role, model, usd) values (?, ?, ?, ?, ?)', sid, +step, role, model, usd)
  }
  db.put('agent', { id: sid, priced: r.usage.cost ? 1 : 2 })
  // it may say what a model with no rate yet comes to
  if (r.usage.cost) for (const [m, k] of known.get(db) ?? []) if (!k.rate) known.get(db).delete(m)
}

const known = new WeakMap() // a database → model → { rate, at }: what its tokens come to, looked up once an hour
/** what the tokens of each of these models comes to, from the last few sessions that used it and recorded their cost */
export function ratesFor(db, models, now) {
  const had = known.get(db) ?? known.set(db, new Map()).get(db),
    out = {}
  for (const m of models) {
    let k = had.get(m)
    if (!k || now - k.at > (k.rate ? 3600000 : 60000)) {
      // none yet: looked for again before long, for one may have ended since
      const from = []
      for (const { id } of db.all(
        'select a.id from agent a where a.priced = 1 and a.parent_id is null and exists (select 1 from spend s where s.agent_id = a.id and s.model = ?) order by a.b desc limit 6',
        m.replace('claude-', ''),
      )) {
        const top = db.get(
          "select path from source_pos where path like ? escape '\\'",
          `%/${id.replace(/[\\%_]/g, '\\$&')}.jsonl`,
        )?.path
        try {
          const t = readUsage(readFileSync(top, 'utf8')),
            sub = join(top.slice(0, -6), 'subagents')
          if (t.cost)
            from.push({
              cost: t.cost,
              rows: [
                t,
                ...(existsSync(sub)
                  ? readdirSync(sub)
                      .filter((f) => f.endsWith('.jsonl'))
                      .map((f) => readUsage(readFileSync(join(sub, f), 'utf8')))
                  : []),
              ].flatMap((x) => x.rows),
            })
        } catch {
          /* its transcript is gone */
        }
      }
      had.set(m, (k = { rate: rates(from)[m] ?? null, at: now }))
    }
    if (k.rate) out[m] = k.rate
  }
  return out
}
