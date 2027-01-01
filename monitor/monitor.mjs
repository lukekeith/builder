// The collector: reads every source and writes what moved. One pass is safe to run again and again — a pass over
// sources that have not changed writes nothing — and a source that is missing changes nothing either.
import { watch as fsWatch, existsSync } from 'node:fs'
import { basename, join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { readTranscripts, readTitles, look, keep } from './agents/transcripts.mjs'
import { openSessions } from './agents/sessions.mjs'
import { keepTokens } from './agents/tokens.mjs'
import { fleetRoots } from './fleets/fleets.mjs'
import { problem, solved } from './core/problems.mjs'

// tests make fleets there and leave them
const TEMP = [tmpdir(), '/tmp', '/private/tmp', '/private/var/folders', '/var/folders']
export const FIRST_DAYS = 35

/**
 * read everything that has changed. Returns { read (transcripts), fleets (projects with fleet records), changes, ms }.
 */
export function pass(
  owners,
  /** @type {any} */ { configDir, now = Date.now(), since = now - FIRST_DAYS * 86400000, temp = TEMP, alive } = {},
) {
  const { store: db, projects, agents, fleets } = owners,
    began = Date.now(),
    from = db.lastSeq(),
    machine = projects.known // asked before the transcripts are read: they are what first asks for it
  const { read, roots } = readTranscripts(agents, configDir, { since, now })
  // every folder a project of this machine is known to be in — not only the ones read just now
  const known = new Set([
    ...roots.keys(),
    ...db
      .all('select root from project_path' + (machine ? ' where machine = ?' : ''), ...(machine ? [machine] : []))
      .map((r) => r.root),
  ])
  const real = [...known].filter((r) => r && !temp.some((t) => r.startsWith(t)) && existsSync(r))
  let recorded = 0
  const kept = fleetRoots(real)
  for (const root of kept) {
    try {
      if (fleets.read(root, { now, alive })) recorded++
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
  fleets.missing(kept, { now, temp })
  for (const p of db.all('select distinct project_id id from run')) fleets.link(p.id, now)
  readTitles(agents, { now }) // sessions read before titles were kept, a few each pass
  db.meta('untallied', keep(agents)) // and those not read in full yet: Claude Code deletes a transcript after some weeks
  keepTokens(agents, { now })
  agents.trimLive(now)
  agents.open(openSessions(configDir)) // what the real-time KPIs are made of (agents/pace.mjs)
  if (!(now - db.meta('tidied') < 3600000)) tidy(owners, now)
  db.meta('last_pass', now)
  return { read, fleets: recorded, changes: db.lastSeq() - from, ms: Date.now() - began }
}

// the change log is there for a page that was away a while; one away for longer reads everything again
const LOG_DAYS = 2
/**
 * what is only of use for a while is let go of, once an hour: old changes, and the exact time of old tool calls
 * (the owner's rollup)
 */
export function tidy({ store: db, agents }, now = Date.now()) {
  db.tx(() => {
    // when the monitor began, which the log says no longer (reports/kpis/rows.mjs beganAt)
    if (db.meta('first_read') == null) db.meta('first_read', db.get('select min(at) t from change')?.t ?? now)
    db.trimLog(now - LOG_DAYS * 86400000)
    db.meta('tidied', now)
  })
  agents.rollup(undefined, now)
  agents.fold(now)
}

/**
 * Keep reading: a transcript as it is written to (that one alone, at most twice a second), a pass when a fleet folder
 * changes (at most one a second), and one every `every` ms for what watching misses — progress is in a worktree, and a
 * process that dies writes nothing.
 * Returns stop().
 */
export function watch(owners, opts, { every = 15000, onPass = /** @type {(done: any) => void} */ (() => {}) } = {}) {
  const { store: db, agents, fleets } = owners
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
      onPass(pass(owners, { ...opts, now: Date.now() }))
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
        grown = new Set()
      wrote.clear()
      for (const top of tops) {
        try {
          if (look(agents, top) && top.includes('-fleet-'))
            grown.add(db.get('select project_id p from agent where id = ?', top.slice(top.lastIndexOf(sep) + 1, -6))?.p)
        } catch (e) {
          console.error('monitor: a transcript could not be read —', e.message)
        }
      }
      for (const p of grown) if (p) fleets.link(p, Date.now())
    }, 500)
  }
  const opened = () => {
    try {
      agents.open(openSessions(opts.configDir))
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
        db.meta('untallied', keep(agents, { ms: 200 }))
      if (db.get('select 1 x from agent where counted is null limit 1')) keepTokens(agents)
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
