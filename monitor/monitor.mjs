// The monitor: it reads every source, writes what moved and serves it. One pass is safe to run again and again — a pass
// over sources that have not changed writes nothing — and a source that is missing changes nothing either.
//
//   new Monitor({ path, configDir, port, dev, kept, temp, alive, say, onUp })   opens the database; nothing runs
//     path, configDir: the database and Claude's folder · port, dev: the web server's · kept: the dashboard this
//     machine had, { layout, from } · temp, alive: the fleet records' · say(line): what is printed · onUp(url): it
//     listens
//     start() → over when it listens; it then reads and keeps reading · stop() → ends all of it, and closes the
//     database · pass(now) one reading of every source · url: where it is, once started · store
import { tmpdir } from 'node:os'
import { Store, configDir as defaultConfigDir } from './core/store.mjs'
import { Transcripts } from './agents/transcripts.mjs'
import { OpenSessions } from './agents/sessions.mjs'
import { FleetRecords } from './fleets/records.mjs'
import { ownersOf } from './web/owners.mjs'

// what a started monitor serves with is read in as it starts: one pass alone (cli.mjs scan) has no use for it, and
// reading it in took a sixth of that command's time
const web = () => Promise.all([import('./web/states.mjs'), import('./web/live.mjs'), import('./web/server.mjs')])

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

const OFF_AFTER = 90000,
  OFF_KEPT = 200,
  PASS_EVERY = 15000

export class Monitor {
  #store
  #owners
  #readers
  /** @type {import('./web/live.mjs').SocketHub | null} */
  #hub = null
  /** @type {import('./web/server.mjs').Server | null} */
  #server = null
  #serving
  #kept
  #say
  #onUp
  #starting = null
  #stopping = null
  // the first pass, the timed one, and the one a fleet folder's change sets off
  #first = null
  #every = null
  #soon = null

  constructor({
    path = undefined,
    configDir = defaultConfigDir(),
    port = 4517,
    dev = false,
    kept = null,
    temp = undefined,
    alive = undefined,
    say = console.log,
    onUp = /** @type {(url: string) => any} */ (() => {}),
  } = {}) {
    this.#store = new Store(path)
    this.#owners = ownersOf(this.#store)
    this.#readers = readersOf(this.#owners, { configDir, temp, alive })
    this.#serving = { port, dev }
    this.#kept = kept
    this.#say = say
    this.#onUp = onUp
  }

  get store() {
    return this.#store
  }

  get url() {
    return this.#server?.url ?? ''
  }

  /** read everything that has changed (pass, above) */
  pass(now = Date.now()) {
    return pass(this.#owners, this.#readers, { now })
  }

  start() {
    if (this.#stopping) return Promise.resolve()
    return (this.#starting ??= this.#begin())
  }

  async #begin() {
    const [{ feedsOf }, { SocketHub }, { Server, GRIDS }] = await web()
    if (this.#stopping) return
    const owners = this.#owners,
      { projects, agents, dashboards } = owners,
      { transcripts, sessions } = this.#readers,
      kept = this.#kept
    projects.machine // named before any dashboard is made: ids come in that order
    if (dashboards.ensureFirst({ kept, start: GRIDS[0].layout }))
      this.#say(
        kept ? `the dashboard this machine had (${kept.from}) is now in the database` : 'made the first dashboard',
      )
    const feeds = feedsOf(this.#store, { agents, sessions: () => sessions.now() })
    this.#hub = new SocketHub(this.#store, feeds)
    this.#server = new Server({ ...this.#serving, owners, feeds, hub: this.#hub, transcripts })
    this.#hub.start()
    const listening = await this.#server.start()
    if (this.#stopping || !listening) return
    this.#read() // not waited for: starting is quick
  }

  async #read() {
    await this.#onUp(this.url)
    if (this.#stopping) return
    const db = this.#store,
      first = !db.meta('last_pass'),
      last = +db.meta('last_pass')
    // a stretch it was not running for is written down, so a view can show what it does not know (a reading it never
    // took)
    if (last && Date.now() - last > OFF_AFTER) {
      let off = []
      try {
        off = JSON.parse(db.meta('off') ?? '[]')
      } catch {}
      off.push([last, Date.now()])
      db.meta('off', JSON.stringify(off.slice(-OFF_KEPT)))
    }
    if (first) this.#say('reading every transcript and fleet record for the first time: about a minute…')
    this.#first = setTimeout(() => {
      const r = this.pass()
      if (first || r.changes)
        this.#say(
          `read ${r.read} sessions and ${r.fleets} projects' fleet records: ${r.changes} changes in ${(r.ms / 1000).toFixed(1)} s`,
        )
      this.#watch()
    }, 50)
  }

  /**
   * Keep reading: each reader as its files move (a fleet folder's change makes a pass, at most one a second), and a
   * pass every so often for what watching misses — progress is in a worktree, and a process that dies writes nothing.
   */
  #watch() {
    const { fleets } = this.#owners,
      { transcripts, records, sessions } = this.#readers
    // before the readers start: when both are due, the pass goes first
    this.#every = setInterval(() => this.#again(), PASS_EVERY)
    transcripts.start((id) => fleets.link(id, Date.now()))
    sessions.start()
    records.start(() => {
      this.#soon ??= setTimeout(() => {
        this.#soon = null
        this.#again()
      }, 1000)
    })
  }

  #again() {
    try {
      this.pass()
    } catch (e) {
      console.error('monitor: a pass failed —', e.message)
    }
    this.#readers.records.folders()
  }

  stop() {
    return (this.#stopping ??= this.#end())
  }

  async #end() {
    clearTimeout(this.#first)
    clearInterval(this.#every)
    clearTimeout(this.#soon)
    const { transcripts, records, sessions } = this.#readers
    records.stop()
    sessions.stop()
    transcripts.stop()
    await this.#server?.stop()
    this.#hub?.stop()
    this.#store.close()
  }
}
