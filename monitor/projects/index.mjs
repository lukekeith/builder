// The projects and where they are on this machine: the one that writes them, and remembers which folder is which.
import { basename } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { hostname } from 'node:os'
import { identityOf } from './projects.mjs'

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12)

export class Projects {
  #machine = null
  /** folder, or ?name where there is none → the project's id */
  #roots = new Map()

  /** @param {import('../core/store.mjs').Store} store */
  constructor(store) {
    this.store = store
  }

  /** this machine, as the database knows it: made once and kept, so a copied database can tell where it is */
  get machine() {
    if (this.#machine == null) {
      const key = `machine:${hostname()}`
      this.#machine = this.store.meta(key) ?? this.store.meta(key, randomUUID().slice(0, 8))
    }
    return this.#machine
  }

  /** the same, once it has been asked for here: null until then, and asking this writes nothing */
  get known() {
    return this.#machine
  }

  /** the project a folder belongs to, made if it is new. Asked for often: what a folder was found to be is kept. */
  idOf(root, name = root ? basename(root) : 'unknown', now = Date.now()) {
    const { store } = this,
      machine = this.machine,
      key = root ?? `?${name}`
    if (this.#roots.has(key)) return this.#roots.get(key)
    let id = root
      ? store.get('select project_id id from project_path where machine = ? and root = ?', machine, root)?.id
      : null
    if (!id) {
      const identity = identityOf(root, name)
      id = store.get('select id from project where identity = ?', identity)?.id
      if (!id) {
        id = hash(identity)
        store.put('project', { id, identity, name, first_seen: now, last_seen: now })
      }
      if (root)
        store.run('insert or replace into project_path (machine, root, project_id) values (?, ?, ?)', machine, root, id)
    }
    this.#roots.set(key, id)
    return id
  }

  /** how many of a project's features are in none of its fleet runs, having no times on them */
  untimed(id, n) {
    this.store.put('project', { id, untimed: n })
  }
}
