// Reader: the fleet records of every project on this machine, looked for and handed to their owner (index.mjs).
//
//   new FleetRecords(owners, { temp, alive })
//     read(now, found) how many projects keep records · start(changed) tells when a fleet folder changes ·
//     folders() watches those met since · stop()
import { watch as fsWatch, existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fleetRoots } from './fleets.mjs'
import { problem, solved } from '../core/problems.mjs'

export class FleetRecords {
  /** the function to call on a change, while started */
  #changed = null
  /** fleet folder → what watches it */
  #watched = new Map()

  /** @param {ReturnType<typeof import('../web/owners.mjs').ownersOf>} owners */
  constructor(owners, { temp = [], alive }) {
    this.owners = owners
    this.temp = temp
    this.alive = alive
  }

  /**
   * found: the project folders just met in transcripts. machine: which folders on record are this machine's, null where
   * that was not yet known — then all of them are looked at
   * @param {Iterable<string>} [found]
   */
  read(now = Date.now(), found = [], machine = this.owners.projects.known) {
    const { store: db, fleets } = this.owners,
      { temp, alive } = this
    // every folder a project of this machine is known to be in — not only the ones read just now
    const known = new Set([
      ...found,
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
    return recorded
  }

  start(changed) {
    if (this.#changed) return
    this.#changed = changed
    this.folders()
  }

  /** the fleet folders known by now: a project's first fleet makes one while the monitor runs */
  folders() {
    if (!this.#changed) return
    for (const r of this.owners.store.all('select root from project_path')) {
      const d = join(r.root, '.builder', 'fleet')
      if (this.#watched.has(d) || !existsSync(d)) continue
      let watcher = null
      try {
        watcher = fsWatch(d, { recursive: false }, this.#changed)
        watcher.on('error', () => {})
      } catch {
        /* cannot be watched: the timed pass covers it */
      }
      this.#watched.set(d, watcher)
    }
  }

  stop() {
    for (const w of this.#watched.values()) w?.close()
    this.#watched.clear()
    this.#changed = null
  }
}
