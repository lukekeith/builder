// The collector: reads every source and writes what moved. One pass is safe to run again and again — a pass over
// sources that have not changed writes nothing — and a source that is missing changes nothing either.
import { watch as fsWatch, existsSync } from 'node:fs'
import { basename, join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { readTranscripts, readTitles, look } from './agents/transcripts.mjs'
import { trimLive, writeSessions } from './agents/pace.mjs'
import { callsMoved } from './agents/calls.mjs'
import { openSessions } from './agents/sessions.mjs'
import { keep } from './agents/tally.mjs'
import { keepTokens, foldTokens } from './agents/tokens.mjs'
import { readFleet, link } from './fleets/fleet.mjs'
import { fleetRoots } from './fleets/fleets.mjs'
import { problem, solved, only } from './core/problems.mjs'

// tests make fleets there and leave them
const TEMP = [tmpdir(), '/tmp', '/private/tmp', '/private/var/folders', '/var/folders']
export const FIRST_DAYS = 35

/**
 * read everything that has changed. Returns { read (transcripts), fleets (projects with fleet records), changes, ms }.
 */
export function pass(
  db,
  /** @type {any} */ { configDir, now = Date.now(), since = now - FIRST_DAYS * 86400000, temp = TEMP, alive } = {},
) {
  const began = Date.now(),
    from = db.lastSeq(),
    machine = db.machine
  const { read, roots } = readTranscripts(db, configDir, { since, now })
  // every folder a project of this machine is known to be in — not only the ones read just now
  const known = new Set([
    ...roots.keys(),
    ...db
      .all('select root from project_path' + (machine ? ' where machine = ?' : ''), ...(machine ? [machine] : []))
      .map((r) => r.root),
  ])
  const real = [...known].filter((r) => r && !temp.some((t) => r.startsWith(t)) && existsSync(r))
  let fleets = 0
  const kept = fleetRoots(real)
  for (const root of kept) {
    try {
      if (readFleet(db, root, { now, alive })) fleets++
      solved(db, root)
    } catch (e) {
      problem(
        db,
        root,
        {
          kind: 'fleet',
          project: basename(root),
          what: `The fleet records of ${basename(root)} could not be read`,
          why: `${join(root, '.builder', 'fleet')}: ${e.message}`,
        },
        now,
      )
      if (process.env.MONITOR_DEBUG) console.error(root, e)
    }
  }
  unseen(db, kept, { now, temp })
  for (const p of db.all('select distinct project_id id from run')) link(db, p.id, now)
  readTitles(db, { now }) // sessions read before titles were kept, a few each pass
  db.meta('untallied', keep(db)) // and those not read in full yet: Claude Code deletes a transcript after some weeks
  keepTokens(db, { now })
  trimLive(db, now)
  writeSessions(db, openSessions(configDir)) // what the real-time KPIs are made of (agents/pace.mjs)
  if (!(now - db.meta('tidied') < 3600000)) tidy(db, now)
  db.meta('last_pass', now)
  return { read, fleets, changes: db.lastSeq() - from, ms: Date.now() - began }
}

const enc = (path) => path.replace(/[^a-zA-Z0-9]/g, '-'),
  LATELY = 10 * 60000 // enc: a folder as Claude Code names its transcripts' folder
/** a fleet at work — its agents' transcripts are being written — in a project none of whose fleet records were found */
function unseen(db, kept, { now, temp }) {
  const roots = kept.map((r) => enc(r) + '-fleet-'),
    skip = temp.map(enc)
  const busy = db.all(
    'select coalesce(g.parent_id, g.id) sid, p.id, p.name from agent g join project p on p.id = g.project_id where g.fleet = 1 and g.feature is not null and g.b > ? group by 1',
    now - LATELY,
  )
  const still = new Set()
  for (const { sid, id, name } of busy) {
    const path = db.get(
        "select path from source_pos where path like ? escape '\\'",
        `%/${sid.replace(/[\\%_]/g, '\\$&')}.jsonl`,
      )?.path,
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

// the change log is there for a page that was away a while; one away for longer reads everything again
const LOG_DAYS = 2
/**
 * what is only of use for a while is let go of, once an hour: old changes, and the exact time of old tool calls
 * (rollup)
 */
export function tidy(db, now = Date.now()) {
  db.tx(() => {
    // when the monitor began, which the log says no longer (reports/kpis.mjs)
    if (db.meta('first_read') == null) db.meta('first_read', db.get('select min(at) t from change')?.t ?? now)
    // the last one is kept: its number is where the log is at
    db.run('delete from change where at < ? and seq < (select max(seq) from change)', now - LOG_DAYS * 86400000)
    db.meta('tidied', now)
  })
  rollup(db, undefined, now)
  foldTokens(db, now)
}
/** individual tool calls older than `days` become a count per minute; the calls themselves are let go */
export function rollup(db, days = +(db.meta('rollup_days') ?? 90), now = Date.now()) {
  const before = now - days * 86400000
  return db.tx(() => {
    db.run(
      `insert into call_minute (agent_id, minute, band, n, ms) select agent_id, at / 60000, band, count(*), sum(ms) from call where at < ? group by 1, 2, 3
            on conflict (agent_id, minute, band) do update set n = n + excluded.n, ms = ms + excluded.ms`,
      before,
    )
    const gone = db.run('delete from call where at < ?', before).changes
    if (gone) callsMoved(db)
    return gone
  })
}

/**
 * Keep reading: a transcript as it is written to (that one alone, at most twice a second), a pass when a fleet folder
 * changes (at most one a second), and one every `every` ms for what watching misses — progress is in a worktree, and a
 * process that dies writes nothing.
 * Returns stop().
 */
export function watch(db, opts, { every = 15000, onPass = /** @type {(done: any) => void} */ (() => {}) } = {}) {
  let timer = null,
    busy = false,
    again = false
  const run = () => {
    if (busy) {
      again = true
      return
    }
    busy = true
    try {
      onPass(pass(db, { ...opts, now: Date.now() }))
    } catch (e) {
      console.error('monitor: a pass failed —', e.message)
    }
    folders()
    busy = false
    if (again) {
      again = false
      soon()
    }
  }
  const soon = () => {
    timer ??= setTimeout(() => {
      timer = null
      run()
    }, 1000)
  }
  // a transcript that was written to: <project>/<session>.jsonl, or <project>/<session>/subagents/<agent>.jsonl
  const root = join(opts.configDir, 'projects'),
    wrote = new Set()
  let due = null
  const lines = (_, name) => {
    const [dir, file] = String(name ?? '').split(sep)
    if (!file || !/\.jsonl$/.test(name)) return
    wrote.add(join(root, dir, file.replace(/(\.jsonl)?$/, '.jsonl')))
    due ??= setTimeout(() => {
      due = null
      const tops = [...wrote],
        fleets = new Set()
      wrote.clear()
      for (const top of tops) {
        try {
          if (look(db, top) && top.includes('-fleet-'))
            fleets.add(
              db.get('select project_id p from agent where id = ?', top.slice(top.lastIndexOf(sep) + 1, -6))?.p,
            )
        } catch (e) {
          console.error('monitor: a transcript could not be read —', e.message)
        }
      }
      for (const p of fleets) if (p) link(db, p, Date.now())
    }, 500)
  }
  const opened = () => {
    try {
      writeSessions(db, openSessions(opts.configDir))
    } catch {
      /* the next pass */
    }
  }
  const watchers = []
  const on = (dir, recursive, heard = soon) => {
    try {
      const w = fsWatch(dir, { recursive }, heard)
      w.on('error', () => {})
      watchers.push(w)
    } catch {
      /* cannot be watched: the timed pass covers it */
    }
  }
  on(root, true, lines)
  on(join(opts.configDir, 'sessions'), false, opened)
  const heard = new Set()
  function folders() {
    // the fleet folders known by now: a project's first fleet makes one while the monitor runs
    for (const r of db.all('select root from project_path')) {
      const d = join(r.root, '.builder', 'fleet')
      if (!heard.has(d) && existsSync(d)) {
        heard.add(d)
        on(d, false)
      }
    }
  }
  folders()
  const tick = setInterval(run, every)
  // what is left to read in full: a fifth of a second's worth every second, until there is none
  const rest = setInterval(() => {
    try {
      if (db.get('select 1 x from agent where steps is null and lost is null and b is not null limit 1'))
        db.meta('untallied', keep(db, { ms: 200 }))
      if (db.get('select 1 x from agent where counted is null limit 1')) keepTokens(db)
    } catch (e) {
      console.error('monitor: a transcript could not be read —', e.message)
    }
  }, 1000)
  return () => {
    clearInterval(tick)
    clearInterval(rest)
    clearTimeout(timer)
    clearTimeout(due)
    for (const w of watchers) w.close()
  }
}
