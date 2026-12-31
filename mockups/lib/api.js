// The monitor's records, for every view on a page — read from the monitor's API (monitor/api.mjs) and kept current
// over its socket (monitor/live.mjs). A view never fetches a file and never polls: it asks here, and is told when
// what it asked for has changed.
//
//   data.work()        all the agent work on this machine, and every fleet run of every project
//   data.fleet()       the fleet sessions → features → runs             ┐ of what the page is looking at: the project this
//   data.activity()    their agents' tool calls, and parks and failures  │ panel is pinned to, else the dashboard's context —
//   data.spend()       what each kind of their agents cost              ┘ one project, or all of them (lib/context.js)
//                      The panel's title bar says whose they are, unless they are besides the point: data.fleet({ besides: true })
//   data.fleet({ one: true })   the same for a view that can only draw one project's: of all of them, the one with a fleet running, or that ran last
//   data.projects()    every project
//   records.json(path) any other record of the API, kept the same way (one run's detail, one session's work)
//   records.watch(topic, path, fn)   a figure or a list the monitor keeps up to date and sends as it changes (monitor/states.mjs):
//                      fn(state) now and each time it moves, until the off() it returns is called · off.first: once there is one
//   data.on('work' | 'project', fn)    fn() when those records have changed (at most every few seconds)
//
// Each caller gets a copy of its own to reshape. On a grid the cells are separate frames; they share the records and
// the one socket of the page that holds them (as they share its clock, lib/store.js). A view that follows the
// dashboard's context is loaded again when that moves to another project.
import { store } from './store.js'
import { ALL } from './context.js'
import { loading } from './loading.js'

const EVERY = { work: 5000, project: 2000 } // how often a listener is told, at most: a fleet at work changes all the time

class Records {
  #asked = new Map() // path → when fresh() last asked for it
  #kept = new Map() // path → the JSON, being fetched or fetched
  #subs = new Map() // topic → Set of listeners
  #due = new Map() // topic → the timer that will tell its listeners
  #told = new Map() // topic → when its listeners were last told
  #states = new Map() // topic → { path, value, fns, first }
  #ws = null; #seq = null; #tries = 0; #poll = 0; #wait = 0
  base = new URLSearchParams(location.search).has('sample') ? '/sample' : '' // ?sample: the catalog's made-up records (monitor/sample.mjs) in place of this machine's
  state = 'idle' // idle · live (the socket is open) · polling (no socket: the change log is asked for instead)

  /** what a path of the API returns; one request however many views ask, until what it shows has changed */
  async json(path) {
    if (!this.#kept.has(path)) this.#kept.set(path, fetch(this.base + path, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { if (!d) this.#kept.delete(path); return d }))
    const d = await this.#kept.get(path)
    return d && structuredClone(d)
  }
  /** the same, for what no change of the records tells of: asked for again once it is a second old */
  fresh(path) {
    if (!(Date.now() - (this.#asked.get(path) ?? 0) < 1000)) { this.#asked.set(path, Date.now()); this.#kept.delete(path) }
    return this.json(path)
  }
  /** this page has just changed what a path shows: the next to ask gets it anew */
  stale(path) { this.#asked.delete(path); this.#kept.delete(path) }
  /** hear a topic ('work', 'project:<id>', 'dashboard:<id>'); returns the way to stop hearing it */
  on(topic, fn) {
    if (this.base) return () => {} // sample records do not change: nothing to hear
    const set = this.#subs.get(topic) ?? this.#subs.set(topic, new Set()).get(topic), fresh = !set.size
    set.add(fn)
    if (fresh) this.#say({ sub: [topic], ...(this.#seq == null ? null : { since: this.#seq }) })
    this.#open()
    return () => { set.delete(fn); if (!set.size) { this.#subs.delete(topic); this.#say({ unsub: [topic] }) } }
  }
  watch(topic, path, fn) {
    let s = this.#states.get(topic)
    if (!s) {
      let there
      this.#states.set(topic, s = { path, value: null, fns: new Set(), first: new Promise((done) => { there = done }), there: () => there() })
      if (this.base) { // sample records: no socket tells of them, so what is happening now is asked for again and again
        this.#ask(topic)
        if (topic.endsWith(':now') || topic.endsWith(':agents')) s.timer = setInterval(() => this.#ask(topic), topic.endsWith(':now') ? 2000 : 5000)
      } else {
        this.#say({ sub: [topic] })
        this.#open()
        setTimeout(() => { if (s.value == null) this.#ask(topic) }, this.state === 'polling' ? 0 : 1500) // no socket yet: asked for once meanwhile
      }
    }
    s.fns.add(fn)
    if (s.value != null) fn(s.value)
    return Object.assign(() => { if (s.fns.delete(fn) && !s.fns.size && this.#states.get(topic) === s) { this.#states.delete(topic); clearInterval(s.timer); if (!this.base) this.#say({ unsub: [topic] }) } }, { first: s.first })
  }
  async #ask(topic) {
    const s = this.#states.get(topic)
    try { const r = await fetch(this.base + s.path, { cache: 'no-store' }); if (r.ok) this.#put(topic, await r.json()) } catch { /* no monitor to ask */ }
    s.there() // nothing to be had: whoever waits goes on without
  }
  #put(topic, state, part) {
    const s = this.#states.get(topic)
    if (!s) return
    if (part && s.value == null) return // only some of it, and the rest never came: the whole is on its way
    s.value = part ? { ...state, [part]: { ...s.value[part], ...state[part] } } : state
    s.there()
    for (const fn of [...s.fns]) { try { fn(s.value) } catch { /* a view that has gone */ } }
  }
  #say(msg) { if (this.#ws?.readyState === 1) this.#ws.send(JSON.stringify(msg)) }
  #open() {
    if (this.#ws || this.#poll) return
    let ws
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`) } catch { return this.#fallback() }
    this.#ws = ws
    ws.onopen = () => { this.#tries = 0; this.state = 'live'; if (this.#subs.size) this.#say({ sub: [...this.#subs.keys()], ...(this.#seq == null ? null : { since: this.#seq }) }); if (this.#states.size) this.#say({ sub: [...this.#states.keys()] }) }
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data) } catch { return } this.#heard(m) }
    ws.onclose = () => {
      this.#ws = null; this.state = 'idle'
      if (!this.#subs.size && !this.#states.size) return
      if (++this.#tries >= 3 && this.#seq == null) return this.#fallback() // it has never opened: this server has no socket
      clearTimeout(this.#wait); this.#wait = setTimeout(() => this.#open(), Math.min(10000, 500 * 2 ** this.#tries))
    }
    ws.onerror = () => {}
  }
  /** no socket to be had: the change log is asked for every five seconds instead */
  #fallback() {
    this.state = 'polling'
    this.#poll = setInterval(async () => {
      try {
        const r = await fetch(`/api/changes?since=${this.#seq ?? 0}`, { cache: 'no-store' }); if (!r.ok) return
        const { seq, changes, reset } = await r.json(), first = this.#seq == null
        this.#seq = seq
        if (reset && !first) this.#heard({ reset: true, seq })
        else if (!first) for (const c of changes) this.#heard(c)
        for (const t of this.#states.keys()) this.#ask(t)
      } catch { /* next time */ }
    }, 5000)
  }
  #heard(m) {
    if (m.state !== undefined) return this.#put(m.topic, m.state, m.part)
    if (m.hello) { if (this.#seq == null) this.#seq = m.seq; return }
    if (m.reset) { this.#seq = m.seq; this.#kept.clear(); for (const t of this.#subs.keys()) this.#tell(t, null); return } // too far behind: everything is read again
    if (m.seq == null) return
    this.#seq = Math.max(this.#seq ?? 0, m.seq)
    if (m.topic.startsWith('project:')) { const id = m.topic.slice(8); for (const k of [...this.#kept.keys()]) if (k.startsWith('/api/view/work') || k.startsWith('/api/view/detail') || k.startsWith('/api/view/session') || k.startsWith('/api/view/selection') || k === '/api/projects' || k.includes(`project=${id}`) || k.includes(`project=${ALL}`) || k.endsWith('project=')) this.#kept.delete(k) }
    this.#tell(m.topic, m)
    if (m.topic.startsWith('project:')) this.#tell('work', m)
  }
  /** tell a topic's listeners, soon and not too often; a dashboard's are told at once, change by change */
  #tell(topic, m) {
    const set = this.#subs.get(topic)
    if (!set?.size) return
    if (topic.startsWith('dashboard:')) { for (const fn of [...set]) { try { fn(m) } catch { /* a view that has gone */ } } return }
    if (this.#due.has(topic)) return
    const every = EVERY[topic === 'work' ? 'work' : 'project'], wait = Math.max(300, every - (Date.now() - (this.#told.get(topic) ?? 0)))
    this.#due.set(topic, setTimeout(() => { this.#due.delete(topic); this.#told.set(topic, Date.now()); for (const fn of [...(this.#subs.get(topic) ?? [])]) { try { fn() } catch { /* a view that has gone */ } } }, wait))
  }
}

/** the page's records: those of the grid this view sits in, if it sits in one, else its own */
export const records = (() => {
  try { if (window.parent !== window && window.parent.BUILDER_RECORDS) return window.parent.BUILDER_RECORDS } catch {} // a frame from elsewhere: no reaching in
  return (window.BUILDER_RECORDS = new Records())
})()

/**
 * The records as one panel sees them: of what the page is looking at, its own copies, and nothing heard once it has gone.
 * panel: { pin, session, loading, bar.scope, restart, cleanup, react, still }
 */
export function dataFor(panel, { from = records, session = store, pin = null } = {}) {
  const project = () => pin ?? session.context?.project ?? '', { still } = panel
  let following = false
  /** a view that draws one project is drawn anew when the dashboard's context moves to another */
  const follow = () => {
    if (following || pin || !session.shared) return
    following = true
    panel.react(() => session.context?.project, () => { panel.loading.start(); panel.restart('another project') }) // other data
  }
  const tell = (name) => panel.bar.scope(name) // the panel's title bar says whose records its view shows
  const scoped = (kind) => ({ one = false, besides = false } = {}) => {
    follow()
    const p = project(), d = still(from.json(`/api/view/${kind}?project=${encodeURIComponent(one && p === ALL ? '' : p)}`))
    if (!besides) d.then((x) => tell(x?.project ?? ''))
    return d
  }
  tell('')
  return {
    work: () => still(from.json('/api/view/work')),
    fleet: scoped('fleet'), activity: scoped('activity'), spend: scoped('spend'),
    /** only what is picked (context.runs), in the shapes of fleet() and activity(): { fleet, activity } — null when none of it is on record */
    async selection(runs) {
      const d = await still(from.json(`/api/view/selection?${runs.map((r) => `of=${r.kind === 'fleet' ? `fleet:${encodeURIComponent(r.id)}` : `agents:${r.ids.map(encodeURIComponent).join(',')}`}`).join('&')}`))
      if (d) tell(d.fleet.project)
      return d
    },
    pinned: pin != null, // held to a project: what is picked elsewhere is not for it
    project,
    sample: !!from.base, // made-up records
    projects: () => still(from.json('/api/projects')),
    sessions: () => still(from.fresh('/api/sessions')), // the Claude sessions open now, and which are at work
    json: (path) => still(from.json(path)),
    fresh: (path) => still(from.fresh(path)),
    stale: (path) => from.stale(path),
    /** fn() when the records have changed: 'work' (any project's) or 'project' (the one this view is looking at) */
    on: (what, fn) => panel.cleanup(from.on(what === 'project' && project() && project() !== ALL ? `project:${project()}` : what === 'project' ? 'work' : what, fn)),
    /** a figure or a list the monitor keeps up to date: fn(state) now and each time it moves; .first: once there is one */
    watch(topic, path, fn) { const off = from.watch(topic, path, fn); return Object.assign(panel.cleanup(off), { first: still(off.first) }) },
  }
}

const PIN = (() => { try { return window.frameElement?.pin ?? null } catch { return null } })() // the project this panel is pinned to, if it is (lib/gridview.js)
/** the project this view is looking at, ALL for every one; '' when nothing says, and the server then gives the one whose fleet is running, or ran last */
export const project = () => PIN ?? store.context?.project ?? ''
let following = false
/** a view that draws one project is loaded again when the dashboard's context moves to another */
function follow() {
  if (following || PIN || !store.shared) return
  following = true
  const off = store.mobx.reaction(() => store.context?.project, () => { loading.start(); location.reload() }) // another project's records: other data
  addEventListener('pagehide', off)
}
const scoped = (kind) => ({ one = false, besides = false } = {}) => {
  follow()
  const p = project(), d = records.json(`/api/view/${kind}?project=${encodeURIComponent(one && p === ALL ? '' : p)}`)
  if (!besides) d.then((x) => tell(x?.project ?? ''))
  return d
}
/** the panel's title bar says whose records its view shows */
const tell = (name) => { try { window.frameElement?.titlebar?.scope(name) } catch { /* no bar over it */ } }
tell('')
export const data = {
  work: () => records.json('/api/view/work'),
  fleet: scoped('fleet'), activity: scoped('activity'), spend: scoped('spend'),
  /** only what is picked (store.context.runs), in the shapes of fleet() and activity(): { fleet, activity } — null when none of it is on record */
  async selection(runs) {
    const d = await records.json(`/api/view/selection?${runs.map((r) => `of=${r.kind === 'fleet' ? `fleet:${encodeURIComponent(r.id)}` : `agents:${r.ids.map(encodeURIComponent).join(',')}`}`).join('&')}`)
    if (d) tell(d.fleet.project)
    return d
  },
  pinned: PIN != null, // held to a project: what is picked elsewhere is not for it
  projects: () => records.json('/api/projects'),
  sessions: () => records.fresh('/api/sessions'), // the Claude sessions open now, and which are at work
  /** fn() when the records have changed: 'work' (any project's) or 'project' (the one this view is looking at) */
  on(what, fn) {
    const topic = what === 'project' && project() && project() !== ALL ? `project:${project()}` : what === 'project' ? 'work' : what
    const off = records.on(topic, fn)
    addEventListener('pagehide', off) // a frame that is loaded again leaves nothing listening behind it
    return off
  },
}
