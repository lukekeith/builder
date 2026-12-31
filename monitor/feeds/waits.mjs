// What is waiting on a person: every feature in flight that has stopped (parked or failed), why, and what can be done
// about it — the choices are the fleet's own (scripts/fleet-core.mjs stopChoices), so the dashboard never offers a way
// out that builder does not have.
//
//   waitsView(db)               { now, open: [wait], ignored: [wait], past: [[from, to]] }   past: when anything waited
//   ignore(db, id, on)          leave a wait out of the count until it stops again · or count it again
//   commandOf(db, id, n, says)  what choice n of a wait runs: { root, line }
//   openTerminal({ root, line })  runs it where it can be seen and answered: a terminal window, in the project
//
// A page names a wait and the number of a choice, never a command: the command is worked out here, from the records.
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFile, execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { configDir } from '../store.mjs'
import { registryOf } from '../collect/fleet.mjs'
import { stopChoices, parkParts } from '../../scripts/fleet-core.mjs'

const STOPPED = "('parked', 'failed')"
const read = (f) => {
  try {
    return readFileSync(f, 'utf8')
  } catch {
    return null
  }
}

/** the parts of a park record a person needs: what is stuck, and the step it recommends */
export function recordOf(text) {
  const part = (name) =>
    new RegExp(`^## ${name}\\s*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm')
      .exec(String(text ?? '').replace(/\r\n?/g, '\n'))?.[1]
      .trim() || null
  return { stuck: part('What is stuck'), step: part('Recommended next step') }
}

/**
 * the project's checkout that holds its fleet, and the fleet's own row for a feature: what a wait is read from, where
 * there is one
 */
function rowOf(db, f) {
  for (const { root } of db.all('select root from project_path where project_id = ?', f.project_id)) {
    let row
    try {
      row = JSON.parse(readFileSync(join(root, '.builder', 'fleet', 'fleet.json'), 'utf8')).features?.[f.name]
    } catch {
      continue
    }
    if (row) return { root, row }
  }
  return null
}
function parkRecord(root, row, name, folder) {
  const branch = /^[\w][\w./-]*$/.test(row.branch ?? '') ? row.branch : null
  const near =
    (row.worktree && read(join(row.worktree, folder, 'PARKED.md'))) ??
    read(join(root, '.builder', 'fleet', 'parked', name, 'PARKED.md'))
  if (near != null || !branch) return near
  try {
    return execFileSync('git', ['-C', root, 'show', `${branch}:${folder}/PARKED.md`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 4000,
    })
  } catch {
    return null
  }
}

function waitOf(db, f) {
  const stop = db.get(
      'select * from stop where project_id = ? and feature = ? order by at desc limit 1',
      f.project_id,
      f.name,
    ),
    found = rowOf(db, f)
  const said = found?.row.reason ? parkParts(found.row.reason) : null,
    why = said?.why || stop?.why || null,
    next = said?.next ?? stop?.next ?? null
  const base = found && found.row.worktree && existsSync(found.row.worktree) ? found.row.worktree : found?.root,
    at = base ? registryOf(base, f.name) : null
  const folder = at == null ? f.name : join(at, f.name),
    rec = found ? recordOf(parkRecord(found.root, found.row, f.name, folder)) : { stuck: null, step: null }
  // a step to do by hand comes with the retry that follows it, which is there on its own too: once is enough — the step
  // itself is said beside it, and a button cannot do it
  const choices = stopChoices({
    feature: f.name,
    status: f.status,
    reason: `${why ?? ''}${next ? ` — next: ${next}` : ''}`,
    folder,
  }).filter((c, i, all) => c.command && all.findLastIndex((x) => x.command === c.command) === i)
  return {
    id: f.id,
    project: f.project,
    feature: f.name,
    status: f.status,
    at: stop?.at ?? f.picked_up ?? null,
    why,
    next,
    ...rec,
    root: found?.root ?? null,
    choices,
  }
}
const waiting = (db) =>
  db
    .all(
      `select f.*, p.name project from feature f join project p on p.id = f.project_id where f.open = 1 and f.status in ${STOPPED}`,
    )
    .map((f) => waitOf(db, f))

/**
 * every stretch a feature stood still in: from its stop to the run that took it up again, or its landing. One nothing
 * is known to have followed is left out, unless it is waiting now.
 */
export function stretches(db, open) {
  const out = [],
    runs = new Map(),
    key = (p, n) => `${p}/${n}`
  const note = (p, n, t) => {
    if (t != null) {
      const k = key(p, n)
      ;(runs.get(k) ?? runs.set(k, []).get(k)).push(t)
    }
  }
  for (const r of db.all('select f.project_id p, f.name n, r.a from run r join feature f on f.id = r.feature_id'))
    note(r.p, r.n, r.a)
  for (const f of db.all('select project_id p, name n, landed_at from feature where landed_at is not null'))
    note(f.p, f.n, f.landed_at)
  const stops = new Map()
  for (const s of db.all('select project_id p, feature n, at from stop order by at')) {
    note(s.p, s.n, s.at)
    const k = key(s.p, s.n)
    ;(stops.get(k) ?? stops.set(k, []).get(k)).push(s.at)
  }
  for (const [k, ats] of stops) {
    const then = runs.get(k).sort((a, b) => a - b)
    for (const at of ats) {
      const to = then.find((t) => t > at)
      if (to != null) out.push([at, to])
    }
  }
  for (const w of open) if (w.at != null) out.push([w.at, null])
  return out.sort((a, b) => a[0] - b[0])
}

export function waitsView(db, now = Date.now()) {
  const said = new Map(db.all('select * from ignored').map((r) => [r.feature_id, r.at])),
    all = waiting(db).sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
  const off = (w) => said.has(w.id) && said.get(w.id) >= (w.at ?? 0),
    open = all.filter((w) => !off(w))
  const shown = ({ root, choices, ...w }) => ({
    ...w,
    here: root != null,
    choices: choices.map((c) => ({ label: c.label, command: c.command, asks: c.command.includes('<message>') })),
  })
  return { now, open: open.map(shown), ignored: all.filter(off).map(shown), past: stretches(db, open) }
}

export function ignore(db, id, on = true, now = Date.now()) {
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

const quoted = (s) => `'${String(s).replaceAll("'", `'\\''`)}'`
/** where the builder this machine runs is installed; this checkout, when none is */
function installed() {
  try {
    const all = JSON.parse(readFileSync(join(configDir(), 'plugins', 'installed_plugins.json'), 'utf8')).plugins ?? {}
    const at = Object.entries(all).find(([k]) => k.startsWith('builder@'))?.[1]?.[0]?.installPath
    if (at && existsSync(join(at, 'scripts', 'fleet.mjs'))) return at
  } catch {
    /* no plugins here */
  }
  return join(import.meta.dirname, '../..')
}
/** → { root, line }, or { why } when it cannot be run from here */
export function commandOf(db, id, n, message = null, { builder = installed() } = {}) {
  const w = waiting(db).find((x) => x.id === id),
    c = w?.choices[n]
  if (!w) return { why: 'it is not waiting any more' }
  if (!c) return { why: 'no such choice' }
  if (!w.root) return { why: 'its project is not on this machine' }
  if (c.command.startsWith('/builder:')) return { root: w.root, line: `claude ${quoted(c.command)}` }
  if (!c.command.startsWith('node <builder>/scripts/fleet.mjs ')) return { why: 'this step is one to do by hand' }
  if (c.command.includes('<message>') && !String(message ?? '').trim()) return { why: 'a commit message is needed' }
  return {
    root: w.root,
    line: c.command
      .replace('<builder>/scripts/fleet.mjs', () => quoted(join(builder, 'scripts', 'fleet.mjs')))
      .replace('"<message>"', () => quoted(String(message).trim())),
  }
}

/** a terminal window in the project, running the line (macOS: a .command file opens in the terminal the person uses) */
export function openTerminal({ root, line }) {
  if (process.platform !== 'darwin')
    return Promise.reject(new Error('opening a terminal works on macOS only — copy the command'))
  const file = join(mkdtempSync(join(tmpdir(), 'builder-wait-')), 'builder.command')
  writeFileSync(
    file,
    `#!/bin/zsh -l\nrm -f -- "$0"\ncd ${quoted(root)} || exit 1\necho ${quoted(`builder › ${line}`)}\n${line}\n`,
    { mode: 0o700 },
  )
  return new Promise((/** @type {(v?: any) => void} */ done, fail) =>
    execFile('open', [file], (e) => (e ? fail(e) : done())),
  )
}

/** did a page of this monitor send this, and not another site through the browser? */
export function ownPage(req) {
  const host = req.headers.host ?? '',
    local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  return (
    local && req.headers.origin === `http://${host}` && /^application\/json\b/.test(req.headers['content-type'] ?? '')
  )
}
