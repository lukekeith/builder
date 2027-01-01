// The collector: reads every source and writes what moved. One pass is safe to run again and again — a pass over
// sources that have not changed writes nothing — and a source that is missing changes nothing either.
import { tmpdir } from 'node:os'
import { Transcripts } from './agents/transcripts.mjs'
import { OpenSessions } from './agents/sessions.mjs'
import { FleetRecords } from './fleets/records.mjs'

// tests make fleets there and leave them
const TEMP = [tmpdir(), '/tmp', '/private/tmp', '/private/var/folders', '/var/folders']
export const FIRST_DAYS = 35

/**
 * the three that read, each made with the owner it writes through
 * @param {ReturnType<typeof import('./web/owners.mjs').ownersOf>} owners
 */
export const readersOf = (owners, /** @type {any} */ { configDir, temp = TEMP, alive, isAlive } = {}) => ({
  transcripts: new Transcripts(owners, { configDir }),
  records: new FleetRecords(owners, { temp, alive }),
  sessions: new OpenSessions(owners, { configDir, isAlive }),
})

/**
 * read everything that has changed. Returns { read (transcripts), fleets (projects with fleet records), changes, ms }.
 * @param {ReturnType<typeof import('./web/owners.mjs').ownersOf>} owners
 * @param {ReturnType<typeof readersOf>} readers
 */
export function pass(
  owners,
  { transcripts, records, sessions },
  /** @type {any} */ { now = Date.now(), since = now - FIRST_DAYS * 86400000 } = {},
) {
  const { store: db, projects, agents, fleets } = owners,
    began = Date.now(),
    from = db.lastSeq(),
    machine = projects.known // asked before the transcripts are read: they are what first asks for it
  const { read, roots } = transcripts.read(now, since)
  const recorded = records.read(now, roots.keys(), machine)
  for (const p of db.all('select distinct project_id id from run')) fleets.link(p.id, now)
  transcripts.rest(now)
  agents.trimLive(now)
  sessions.read() // what the real-time KPIs are made of (agents/pace.mjs)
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
 * Keep reading: each reader as its files move (a fleet folder's change makes a pass, at most one a second), and a pass
 * every `every` ms for what watching misses — progress is in a worktree, and a process that dies writes nothing.
 * Returns stop().
 * @param {ReturnType<typeof import('./web/owners.mjs').ownersOf>} owners
 * @param {ReturnType<typeof readersOf>} readers
 */
export function watch(owners, readers, { every = 15000, onPass = /** @type {(done: any) => void} */ (() => {}) } = {}) {
  const { fleets } = owners,
    { transcripts, records, sessions } = readers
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
      onPass(pass(owners, readers, { now: Date.now() }))
    } catch (e) {
      console.error('monitor: a pass failed —', e.message)
    }
    records.folders()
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
  const tick = setInterval(run, every) // before the readers start: when both are due, the pass goes first
  transcripts.start((id) => fleets.link(id, Date.now()))
  sessions.start()
  records.start(soon)
  return () => {
    clearInterval(tick)
    clearTimeout(timer)
    transcripts.stop()
    sessions.stop()
    records.stop()
  }
}
