// Every timeline on a page, with the stretch of time each shows (lib/timelines.js). Whoever lays the views out says
// which
// there are; each draws itself, and the others' windows, from here.
//
//   list · get(id) · set(list) the timelines: { id, title, home, span, end, zoom } · one that was there already, set as
//   it
//                       was, keeps where it had been moved and zoomed to
//   move(id, end) · zoom(id, { span, end }) what is done to one, by itself or on another (end null: at now). The longer
//                       ones come along if it would leave them
//   reset(id) at the length it is set to again, and live · goLive() back to now, every window with
//                       it, each zoomed
//                       as it was: how far is reset()'s to put back
//   pointed · point(id) the one the pointer is on, or on the window of: it is lit on every one
//   viewEnd · viewSpan  the window of the shortest — for a view that marks it on an axis of its own
//   look(end) have that window end here (null: every window back at now): something was picked at
//                       another time
import * as mobx from '../../vendor/mobx.esm.js'
import { carried, placed } from '../../lib/timelines.js'

export class Timelines {
  list = []
  pointed = null
  loose = null // where the window ends on a page with no timeline: what look() was last told
  #clock
  constructor(clock) {
    this.#clock = clock
    mobx.makeAutoObservable(this, { get: false })
  }
  set(list) {
    this.list = list.map((t) => {
      const had = this.get(t.id)
      return had && had.home === t.home ? { ...t, end: had.end, span: t.zoom ? had.span : t.home } : { ...t }
    })
  }
  get(id) {
    return this.list.find((t) => t.id === id) ?? null
  }
  get shortest() {
    return this.list.length ? this.list.reduce((a, b) => (b.home < a.home ? b : a)) : null
  }
  get viewEnd() {
    return this.shortest ? this.shortest.end : this.loose
  }
  get viewSpan() {
    return this.shortest?.span ?? null
  }
  move(id, end) {
    const t = this.get(id)
    if (t) this.#window(t, t.span, end)
  }
  zoom(id, { span, end }) {
    const t = this.get(id)
    if (t) this.#window(t, span, end)
  }
  reset(id) {
    const t = this.get(id)
    if (t) t.span = t.home
    this.goLive()
  }
  #window(t, span, end) {
    const live = this.#clock.live()
    t.span = span
    t.end = placed(t, end, live)
    for (const [id, to] of carried(t, this.list, live)) this.get(id).end = to
  }
  look(end) {
    if (end == null) {
      for (const t of this.list) t.end = null
      this.loose = null
    } else if (this.shortest) this.move(this.shortest.id, end)
    else this.loose = placed({ span: 0 }, end, this.#clock.live())
  }
  goLive() {
    this.look(null)
    this.#clock.goLive()
  }
  point(id) {
    if (this.pointed !== id) this.pointed = id
  }
}
