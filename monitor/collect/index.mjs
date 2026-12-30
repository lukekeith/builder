// The collector: reads every source and writes what moved. One pass is safe to run again and again — a pass over
// sources that have not changed writes nothing — and a source that is missing changes nothing either.
import { watch as fsWatch, existsSync } from 'node:fs'
import { join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { readTranscripts, readTitles, look } from './transcripts.mjs'
import { trimLive, writeSessions } from '../pace.mjs'
import { openSessions } from '../sessions.mjs'
import { keep } from './tally.mjs'
import { keepTokens, foldTokens } from './tokens.mjs'
import { readFleet, link } from './fleet.mjs'
import { fleetRoots } from './fleets.mjs'

const TEMP = [tmpdir(), '/tmp', '/private/tmp', '/private/var/folders', '/var/folders'] // tests make fleets there and leave them
export const FIRST_DAYS = 35

/** read everything that has changed. Returns { read (transcripts), fleets (projects with fleet records), changes, ms }. */
export function pass(db, { configDir, now = Date.now(), since = now - FIRST_DAYS * 86400000, temp = TEMP, alive } = {}) {
  const began = Date.now(), from = db.lastSeq(), machine = db.machine
  const { read, roots } = readTranscripts(db, configDir, { since, now })
  // every folder a project of this machine is known to be in — not only the ones read just now
  const known = new Set([...roots.keys(), ...db.all('select root from project_path' + (machine ? ' where machine = ?' : ''), ...(machine ? [machine] : [])).map((r) => r.root)])
  const real = [...known].filter((r) => r && !temp.some((t) => r.startsWith(t)) && existsSync(r))
  let fleets = 0
  for (const root of fleetRoots(real)) { try { if (readFleet(db, root, { now, alive })) fleets++ } catch (e) { if (process.env.MONITOR_DEBUG) console.error(root, e) } }
  for (const p of db.all('select distinct project_id id from run')) link(db, p.id, now)
  readTitles(db, { now }) // sessions read before titles were kept, a few each pass
  db.meta('untallied', keep(db)) // and those not read in full yet: Claude Code deletes a transcript after some weeks
  keepTokens(db, { now })
  trimLive(db, now); writeSessions(db, openSessions(configDir)) // what the real-time KPIs are made of (pace.mjs)
  if (!(now - db.meta('tidied') < 3600000)) tidy(db, now)
  db.meta('last_pass', now)
  return { read, fleets, changes: db.lastSeq() - from, ms: Date.now() - began }
}

const LOG_DAYS = 2 // the change log is there for a page that was away a while; one away for longer reads everything again
/** what is only of use for a while is let go of, once an hour: old changes, and the exact time of old tool calls (rollup) */
export function tidy(db, now = Date.now()) {
  db.tx(() => {
    if (db.meta('first_read') == null) db.meta('first_read', db.get('select min(at) t from change')?.t ?? now) // when the monitor began, which the log says no longer (kpis.mjs)
    db.run('delete from change where at < ? and seq < (select max(seq) from change)', now - LOG_DAYS * 86400000) // the last one is kept: its number is where the log is at
    db.meta('tidied', now)
  })
  rollup(db, undefined, now)
  foldTokens(db, now)
}
/** individual tool calls older than `days` become a count per minute; the calls themselves are let go */
export function rollup(db, days = +(db.meta('rollup_days') ?? 90), now = Date.now()) {
  const before = now - days * 86400000
  return db.tx(() => {
    db.run(`insert into call_minute (agent_id, minute, band, n, ms) select agent_id, at / 60000, band, count(*), sum(ms) from call where at < ? group by 1, 2, 3
            on conflict (agent_id, minute, band) do update set n = n + excluded.n, ms = ms + excluded.ms`, before)
    return db.run('delete from call where at < ?', before).changes
  })
}

/**
 * Keep reading: a transcript as it is written to (that one alone, at most twice a second), a pass when a fleet folder
 * changes (at most one a second), and one every `every` ms for what watching misses — progress is in a worktree, and a process that dies writes nothing.
 * Returns stop().
 */
export function watch(db, opts, { every = 15000, onPass = () => {} } = {}) {
  let timer = null, busy = false, again = false
  const run = () => {
    if (busy) { again = true; return }
    busy = true
    try { onPass(pass(db, { ...opts, now: Date.now() })) } catch (e) { console.error('monitor: a pass failed —', e.message) }
    busy = false
    if (again) { again = false; soon() }
  }
  const soon = () => { timer ??= setTimeout(() => { timer = null; run() }, 1000) }
  // a transcript that was written to: <project>/<session>.jsonl, or <project>/<session>/subagents/<agent>.jsonl
  const root = join(opts.configDir, 'projects'), wrote = new Set()
  let due = null
  const lines = (_, name) => {
    const [dir, file] = String(name ?? '').split(sep)
    if (!file || !/\.jsonl$/.test(name)) return
    wrote.add(join(root, dir, file.replace(/(\.jsonl)?$/, '.jsonl')))
    due ??= setTimeout(() => {
      due = null
      const tops = [...wrote], fleets = new Set()
      wrote.clear()
      for (const top of tops) { try { if (look(db, top) && top.includes('-fleet-')) fleets.add(db.get('select project_id p from agent where id = ?', top.slice(top.lastIndexOf(sep) + 1, -6))?.p) } catch (e) { console.error('monitor: a transcript could not be read —', e.message) } }
      for (const p of fleets) if (p) link(db, p, Date.now())
    }, 500)
  }
  const opened = () => { try { writeSessions(db, openSessions(opts.configDir)) } catch { /* the next pass */ } }
  const watchers = []
  const on = (dir, recursive, heard = soon) => { try { const w = fsWatch(dir, { recursive }, heard); w.on('error', () => {}); watchers.push(w) } catch { /* cannot be watched: the timed pass covers it */ } }
  on(root, true, lines); on(join(opts.configDir, 'sessions'), false, opened)
  for (const r of db.all('select root from project_path')) if (existsSync(join(r.root, '.builder', 'fleet'))) on(join(r.root, '.builder', 'fleet'), false)
  const tick = setInterval(run, every)
  // what is left to read in full: a fifth of a second's worth every second, until there is none
  const rest = setInterval(() => { try { if (db.get('select 1 x from agent where steps is null and lost is null and b is not null limit 1')) db.meta('untallied', keep(db, { ms: 200 })); if (db.get('select 1 x from agent where counted is null limit 1')) keepTokens(db) } catch (e) { console.error('monitor: a transcript could not be read —', e.message) } }, 1000)
  return () => { clearInterval(tick); clearInterval(rest); clearTimeout(timer); clearTimeout(due); for (const w of watchers) w.close() }
}
