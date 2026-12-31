// One store for every view on a page: the clock they all read, and the records they all draw from.
//
// A view on its own keeps its own time, as it always has. Put several in a grid and they have to agree on what
// moment it is — so the grid sets the store's clock, and every view in it reads that clock instead of its own.
// The cells of a grid are separate frames; each of them picks up the grid's store (the one on the page that holds
// them), so there is exactly one clock and one copy of each file however many views are open.
//
//   store.setTime(ms, pace)   start the shared clock at this moment (epoch ms), running at `pace` × the wall clock
//   store.now()               the moment it is on the shared clock, in epoch ms
//   store.seek(ms) · pause() · play() · setPace(n)   what a scrubber does to it (scenes/18-timeline.js)
//   store.live()              the live edge: "now" for the dashboard. It starts where setTime put the clock and moves on
//                             in real time whatever the scrubber does; the clock can sit on it or behind it, never past it
//   store.timelines           every timeline on the page, with the stretch of time each shows (lib/timelines.js). The page that lays
//                             the views out says which there are (setTimelines); each draws itself, and the others' windows, from here
//   store.moveTimeline(id, end) · zoomTimeline(id, { span, end }) · resetTimeline(id)   what is done to one, by itself or on another;
//                             reset: at the length it is set to again, and live
//   store.goLive()            back to now, every timeline's window with it, each zoomed as it was
//   store.pointed             the id of the timeline the pointer is on, or on the window of: it is lit on every one
//   store.viewEnd, viewSpan   the window of the shortest timeline — for a view that marks it on an axis of its own
//   store.look(end)           have that window end here (null: every window back at now): something was picked at another time
//   store.context             what every panel is to show: { scope: 'all' | 'project', project, fleetRun, run, runs } (lib/context.js).
//                             The one thing a view reads; all projects where nothing on the dashboard selects anything
//   store.setFocus(f)         something was picked: a view that `provides` it (lib/scenes.js) says so here, and the context follows
//   store.setProvided(list)   what the dashboard's views can select between them (lib/dashboard.js); null: not a dashboard
//   store.shared              is there a shared clock? (false: each view keeps its own time)
//   store.json(url)           a file's records — fetched once for the whole page; each caller gets its own copy
//
// State is MobX: the clock's settings (anchor, pace, playing) and what has been loaded are observable, so a page
// can react to them — autorun(() => …store.pace…) — with the same MobX the store was made with (store.mobx).
// now() itself is read every frame, not observed: time passing is not a change of state.
import { isView } from './address.js'
import * as mobx from '../vendor/mobx.esm.js'
import { contextOf } from './context.js'
import { placed, carried } from './timelines.js'

class Store {
  anchor = null // the moment (epoch ms) the shared clock was last set to; null while there is no shared clock
  setAt = 0 // the wall-clock moment (epoch ms) it was set
  pace = 1 // how fast it runs: 1 = a second a second
  playing = true
  liveAt = null // the live edge when it was set (epoch ms), and the wall-clock moment that was: see live()
  liveSetAt = 0
  timelines = [] // the timelines on the page: { id, title, home, span, end, zoom } (lib/timelines.js)
  pointed = null // the one the pointer is on
  loose = null // where the window ends on a page with no timeline: what store.look was last told
  focus = { project: null, fleetRun: null, run: null } // run: what was picked in the work list, by kind — { kind: 'fleet', id } or { kind: 'session' | 'run', ids, at } · more: the others picked with it · what was picked last (observed). Not for a view to read: what it means here is the context
  provided = null // what can be picked on this dashboard: ['project', …], [] for nothing; null: this is not a dashboard
  loaded = {} // url → when it was fetched (epoch ms); the records themselves are kept outside MobX, untouched
  mobx = mobx
  #files = new Map()

  constructor() {
    mobx.makeAutoObservable(this, { mobx: false, now: false, live: false, timeline: false, json: false })
  }
  /** what every panel is to show (observed: a view follows it) */
  get context() { return contextOf(this.focus, this.provided && this.provided.length > 0) }
  get shared() { return this.anchor != null }
  /** the moment it is on the shared clock: where it was set, plus the time since, at its pace */
  now() {
    if (this.anchor == null) return Date.now()
    return Math.min(this.live(), this.anchor + (this.playing ? (Date.now() - this.setAt) * this.pace : 0))
  }
  /** the live edge — the latest moment there is; it moves on a second a second, and nothing is shown past it */
  live() { return this.liveAt == null ? Date.now() : this.liveAt + (Date.now() - this.liveSetAt) }
  setTime(ms, pace = this.pace) { this.anchor = this.liveAt = ms; this.setAt = this.liveSetAt = Date.now(); this.pace = pace; this.playing = true }
  /** go to a moment, playing or paused as it was */
  seek(ms) { this.anchor = Math.min(ms, this.live()); this.setAt = Date.now() }
  setPace(pace) { this.anchor = this.now(); this.setAt = Date.now(); this.pace = pace }
  pause() { this.anchor = this.now(); this.playing = false }
  play() { this.setAt = Date.now(); this.playing = true }
  /** look at another project, or another fleet run of it */
  setFocus(f) { this.focus = { ...this.focus, ...('run' in f ? { more: [] } : null), ...f } } // a run picked is the only one, unless more come with it
  setProvided(list) { if (this.provided?.join() !== list?.join()) this.provided = list }
  /** the timelines there are now. One that was there already, set as it was, keeps where it had been moved and zoomed to */
  setTimelines(list) { this.timelines = list.map((t) => { const had = this.timeline(t.id); return had && had.home === t.home ? { ...t, end: had.end, span: t.zoom ? had.span : t.home } : { ...t } }) }
  timeline(id) { return this.timelines.find((t) => t.id === id) ?? null }
  get shortest() { return this.timelines.length ? this.timelines.reduce((a, b) => (b.home < a.home ? b : a)) : null }
  get viewEnd() { return this.shortest ? this.shortest.end : this.loose }
  get viewSpan() { return this.shortest?.span ?? null }
  /** a timeline's window, moved to end here (null: at now); the longer ones come along if it would leave them */
  moveTimeline(id, end) { const t = this.timeline(id); if (t) this.#window(t, t.span, end) }
  zoomTimeline(id, { span, end }) { const t = this.timeline(id); if (t) this.#window(t, span, end) }
  resetTimeline(id) { const t = this.timeline(id); if (t) t.span = t.home; this.goLive() }
  #window(t, span, end) {
    const live = this.live()
    t.span = span; t.end = placed(t, end, live)
    for (const [id, to] of carried(t, this.timelines, live)) this.timeline(id).end = to
  }
  look(end) {
    if (end == null) { for (const t of this.timelines) t.end = null; this.loose = null } else if (this.shortest) this.moveTimeline(this.shortest.id, end); else this.loose = placed({ span: 0 }, end, this.live())
  }
  /** now, running at real time, and every window back at now. How far each is zoomed is left as it is: resetTimeline puts that back too */
  goLive() { this.look(null); this.setPace(1); this.seek(Infinity); this.play() }
  point(id) { if (this.pointed !== id) this.pointed = id }
  /** back to no shared clock: every view on its own time */
  release() { this.anchor = this.liveAt = null; this.look(null) }

  /** a JSON file, fetched once per page however many views ask; null if it is not there. Each caller gets a copy of its own to reshape. */
  async json(url) {
    const key = new URL(url, location.href).pathname
    if (!this.#files.has(key)) this.#files.set(key, fetch(key).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { if (d) mobx.runInAction(() => { this.loaded[key] = Date.now() }); return d }))
    const d = await this.#files.get(key)
    return d && structuredClone(d)
  }
}

/** the page's store: the one of the grid this view sits in, if it sits in one, else its own (as a dashboard's always is) */
export const store = (() => {
  try { if (window.parent !== window && isView() && window.parent.BUILDER_STORE) return window.parent.BUILDER_STORE } catch {} // a frame from elsewhere: no reaching in
  return (window.BUILDER_STORE = new Store())
})()
