// The dashboards a page has: each is read once and stays, with all that was done to it, so going from one to another
// asks the monitor for nothing. One that is changed elsewhere is read again behind the one on show.
//
//   const boards = new Boards(dashboards, feeds, { by, list, held, again, gone })
//     by, list, held   as for a Dashboard (dashboard.js); held(id): the changes to it not saved yet, or null
//     again()   the one on show is to be drawn anew: it was changed elsewhere · gone()   it was deleted elsewhere
//   boards.now               the one on show (observed). One not here yet: { id, title, all, coming: true }, for its
//   tab
//   boards.show(id)          that one is on show now, here yet or not
//   boards.get(id)           a Dashboard, or null where it is not here
//   boards.load(id)          → { board, status }: the board once it is here; null where the monitor has none to give
//   boards.warm(ids)         those not here yet are read, so they are when they are asked for
//   boards.keep(saved)       one just read or made · boards.forget(id)   it is read again when it is asked for
//   boards.leave()           the page is going: what none of them has written yet is sent on the way out
import * as mobx from '../../vendor/mobx.esm.js'
import { Dashboard } from './dashboard.js'

const AGAIN = 5000 // ms: the monitor did not answer, and is asked again

export class Boards {
  now = null
  #store
  #feeds
  #o
  #here = new Map() // id → its Dashboard
  #hear = new Map() // id → the way to stop hearing of it
  #asked = new Map() // id → the asking that is under way
  #owed = new Set() // changed elsewhere while it was on show: read again once it is not
  #due = new Map() // id → the timer that will read it again
  constructor(dashboards, feeds, { soon = 1000, ...o }) {
    this.#store = dashboards
    this.#feeds = feeds
    this.#o = { soon, ...o }
    mobx.makeObservable(this, { now: mobx.observable.ref, show: mobx.action })
  }
  get(id) {
    return this.#here.get(id) ?? null
  }
  keep(saved) {
    const { id } = saved,
      { by, held } = this.#o
    const board = new Dashboard(this.#store, {
      by,
      id,
      saved,
      list: this.#list,
      held: held?.(id) ?? null,
      again: () => (this.now === board ? this.#o.again() : this.#here.get(id) === board && this.#renew(id)),
    })
    this.#here.set(id, board)
    this.#listen(id)
    return board
  }
  get #list() {
    return this.now?.all ?? this.#o.list
  }
  show(id) {
    const was = this.now,
      list = this.#list,
      board = this.get(id)
    board?.put(list)
    this.now = board ?? {
      id,
      title: list.find((x) => x.id === id)?.title ?? '',
      all: list,
      others: list,
      draft: false,
      coming: true,
      refresh: async () => {},
    }
    if (was && was.id !== id && this.#owed.delete(was.id)) this.#renew(was.id)
  }
  async load(id) {
    const board = this.get(id)
    if (board) return { board, status: 200 }
    if (!this.#asked.has(id)) {
      this.#listen(id) // from before it is read: nothing that changes meanwhile is missed
      this.#asked.set(
        id,
        this.#store.get(id).then((r) => {
          this.#asked.delete(id)
          const here = this.get(id) ?? (r.ok && r.body ? this.keep(r.body) : null)
          if (!here) this.#unlisten(id)
          return { board: here, status: r.status }
        }),
      )
    }
    return this.#asked.get(id)
  }
  async warm(ids) {
    await Promise.all(ids.map((id) => this.load(id)))
  }
  forget(id) {
    clearTimeout(this.#due.get(id))
    this.#due.delete(id)
    this.#owed.delete(id)
    this.#here.delete(id)
    this.#unlisten(id)
  }
  leave() {
    for (const board of this.#here.values()) board.leave()
  }

  #listen(id) {
    if (!this.#hear.has(id))
      this.#hear.set(
        id,
        this.#feeds.on(`dashboard:${id}`, (m) => this.#heard(id, m)),
      )
  }
  #unlisten(id) {
    this.#hear.get(id)?.()
    this.#hear.delete(id)
  }
  /** a change to one; null: too many were missed to say which */
  #heard(id, m) {
    if (m?.data?.by === this.#o.by) return
    if (this.now?.id === id && !this.now.coming) {
      this.#owed.add(id)
      if (m && this.now.take(m) === 'gone') this.#o.gone()
    } else if (m?.entity === 'dashboard' && m.op === 'del') this.forget(id)
    else if (this.get(id)) this.#renew(id)
    else if (this.#asked.has(id)) this.#asked.get(id).then(() => this.get(id) && this.#renew(id))
  }
  /** read again, in a while: changes come one after another */
  #renew(id, wait = this.#o.soon) {
    clearTimeout(this.#due.get(id))
    this.#due.set(
      id,
      setTimeout(async () => {
        this.#due.delete(id)
        const was = this.get(id)
        await was.written()
        const r = await this.#store.get(id)
        if (this.get(id) !== was || this.#due.has(id)) return
        if (r.status === 404) return this.now === was ? this.#o.gone() : this.forget(id)
        if (!r.ok || !r.body) return this.#renew(id, AGAIN)
        // opened meanwhile: it stays as it is unless it shows something else
        if (this.now === was) return was.like(r.body) ? undefined : this.#o.again()
        this.keep(r.body)
      }, wait),
    )
  }
}
