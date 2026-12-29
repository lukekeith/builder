// The collector: reads every source and writes what moved. One pass is safe to run again and again — a pass over
// sources that have not changed writes nothing — and a source that is missing changes nothing either.
import { watch as fsWatch, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readTranscripts, readTitles } from './transcripts.mjs'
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
  db.meta('last_pass', now)
  return { read, fleets, changes: db.lastSeq() - from, ms: Date.now() - began }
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
 * Keep reading: a pass when a fleet folder or a transcript folder changes (at most one a second), and one every
 * `every` ms for what watching misses — progress is in a worktree, and a process that dies writes nothing.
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
  const soon = () => { clearTimeout(timer); timer = setTimeout(run, 1000) }
  const watchers = []
  const on = (dir, recursive) => { try { const w = fsWatch(dir, { recursive }, soon); w.on('error', () => {}); watchers.push(w) } catch { /* cannot be watched: the timed pass covers it */ } }
  on(join(opts.configDir, 'projects'), true)
  for (const r of db.all('select root from project_path')) if (existsSync(join(r.root, '.builder', 'fleet'))) on(join(r.root, '.builder', 'fleet'), false)
  const tick = setInterval(run, every)
  return () => { clearInterval(tick); clearTimeout(timer); for (const w of watchers) w.close() }
}
