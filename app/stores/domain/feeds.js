// The monitor's records: each asked for once for the whole page and read again when it is told they have changed.
//
//   open(feed, params, { while }) one of the feeds below → { value, loading, error,
//                                   first, load(), look(), dispose() }
//                        value: this one's own copy, observed · first: settles once there is something, or nothing to
//                        be had
//                        while: a function: is it wanted now? Asked at look(); until it is, the monitor is not followed
//   json(path) any record by its path · fresh(path): the same, no more than a second old ·
//                        stale(path): it has changed
//   read(feed, params)   what one of them holds now, this one's own copy, or null
//   follow(feed, fn) one the monitor sends as it changes: fn(state) now and each time → its off(),
//                        with first: once there is one
//   standIn(feed, make, every)   of a sample's: make() is what that feed says from now on, asked again every so many
//                        ms, in place of the records; null: the records again
//   on(topic, fn) fn() when a topic ('work', 'project:<id>') has changed, at most every few
//                        seconds; 'dashboard:<id>': fn(change), at once
//   watch(topic, path, fn) what the monitor sends as it changes: fn(state) now and each time ·
//                            first, on what it returns: once there is one
//
// What was had stays when nobody follows it any more: who asks next has that at once, and then what it is by now.
// The answers are the same objects for everyone inside this folder; a copy goes out.
import { ALL } from '../../lib/context.js'
import { Resource } from './resource.js'
import { Server } from './server.js'

// how often a listener is told, at most: a fleet at work changes all the time
const EVERY = { work: 5000, project: 2000 }
const OLD = 5000 // ms: what nobody on the page is told changes of is kept no longer than this
const query = (o) => {
  const q = Object.entries(o)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')
  return q ? `?${q}` : ''
}
const known = (feed) => {
  if (!FEED[feed]) throw new Error(`no feed called ${feed}`)
  return FEED[feed]
}
const by =
  (path, ...keys) =>
  (params) =>
    path + query(Object.fromEntries(keys.map((k) => [k, params[k]])))

/** every feed: path, for its params · on: what it hears of · sent: the topic it comes over, whole */
export const FEED = {
  work: { path: () => '/api/view/work', on: () => 'work' },
  fleet: {
    path: ({ project = '' }) => `/api/view/fleet?project=${encodeURIComponent(project)}`,
    on: ({ project }) => (project && project !== ALL ? `project:${project}` : 'work'),
  },
  activity: {
    path: ({ project = '' }) => `/api/view/activity?project=${encodeURIComponent(project)}`,
    on: ({ project }) => (project && project !== ALL ? `project:${project}` : 'work'),
  },
  spend: {
    path: ({ project = '' }) => `/api/view/spend?project=${encodeURIComponent(project)}`,
    on: ({ project }) => (project && project !== ALL ? `project:${project}` : 'work'),
  },
  measure: { path: by('/api/view/measure', 'of'), on: () => 'work' },
  days: { path: by('/api/view/days', 'of', 'days', 'only'), on: () => 'work' },
  session: { path: by('/api/view/session', 'ids', 'at'), on: () => 'work' },
  detail: { path: by('/api/view/detail', 'ids', 'fleet', 'feature', 'brief'), on: () => 'work' },
  projects: { path: () => '/api/projects', on: () => 'work' },
  sessions: { path: () => '/api/sessions', sent: 'sessions:now' },
  kpis: { path: () => '/api/kpis', sent: 'kpis' },
  pace: { path: () => '/api/kpis/now', sent: 'kpis:now' },
  focus: { path: () => '/api/kpis/focus', sent: 'kpis:focus' },
  hours: { path: () => '/api/kpis/hours', sent: 'kpis:hours' },
  agents: { path: () => '/api/kpis/agents', sent: 'kpis:agents' },
  tokens: { path: () => '/api/tokens', sent: 'tokens' },
  tokensNow: { path: () => '/api/tokens/now', sent: 'tokens:now' },
  tests: { path: () => '/api/tests', sent: 'tests:now' },
  waits: { path: () => '/api/waits', sent: 'waits' },
  problems: { path: () => '/api/problems', sent: 'problems' },
}

/** a feed as one asker has it */
class Opened {
  #res
  #of = null
  #copy = null
  #off = null
  #hear
  #wanted
  #gone = false
  #there
  constructor(res, hear, wanted) {
    this.#res = res
    this.#hear = hear
    this.#wanted = wanted
    this.first = new Promise((yes) => {
      this.#there = yes
    })
    this.look()
  }
  get value() {
    const v = this.#res.value
    if (v !== this.#of) {
      this.#of = v
      this.#copy = v == null ? null : structuredClone(v)
    }
    return this.#copy
  }
  get loading() {
    return this.#res.loading
  }
  get error() {
    return this.#res.error
  }
  load() {
    return this.#res.load()
  }
  look() {
    const on = !this.#gone && (!this.#wanted || !!this.#wanted())
    if (on && !this.#off) {
      this.#off = this.#hear(this.#res)
      if (this.#res.value != null) this.#there() // as it was last: what it is by now is on its way
      Promise.resolve(this.#off.first).then(this.#there)
    } else if (!on && this.#off) {
      this.#off()
      this.#off = null
    }
  }
  dispose() {
    this.#gone = true
    this.look()
    this.#there()
  }
}

export class Feeds {
  #kept = new Map() // path → Resource
  #read = new Map() // path → when what nobody follows was last read from the monitor
  #asked = new Map() // path → when fresh() last asked for it
  #last = new Map() // topic → what it was when it was last followed
  #sent = new Map() // topic → { path, res, fns, first, there, timer }
  #subs = new Map() // topic → Set of listeners
  #due = new Map() // topic → the timer that will tell its listeners
  #told = new Map() // topic → when its listeners were last told
  #made = new Map() // topic → { make, timer }: what stands in for the sample's

  constructor({ sample = false, socket = '' } = {}) {
    this.server = new Server({
      base: sample ? '/sample' : '',
      socket,
      heard: {
        state: (topic, value, part) => this.#put(topic, value, part),
        change: (m) => this.#changed(m),
        reset: () => {
          for (const r of this.#kept.values()) r.stale()
          for (const t of this.#subs.keys()) this.#tell(t, null)
        },
        asked: () => {
          for (const t of this.#sent.keys()) this.#ask(t)
        },
      },
    })
    this.sample = sample
  }
  open(feed, params = {}, { while: wanted = null } = {}) {
    const f = known(feed),
      path = f.path(params)
    if (f.sent) return new Opened(this.#sentBy(f.sent, path), () => this.watch(f.sent, path, () => {}), wanted)
    return new Opened(
      this.#at(path),
      (res) => {
        const off = this.on(f.on(params), () => res.load())
        return Object.assign(() => off(), { first: res.load() })
      },
      wanted,
    )
  }

  read(feed, params = {}) {
    return this.json(known(feed).path(params))
  }
  follow(feed, fn) {
    const f = known(feed)
    return this.watch(f.sent, f.path({}), fn)
  }

  standIn(feed, make, every = 1000) {
    const topic = known(feed).sent
    if (!this.sample || !topic) return
    clearInterval(this.#made.get(topic)?.timer)
    if (!make && !this.#made.delete(topic)) return
    const ask = () => {
      if (this.#sent.get(topic)?.on) this.#ask(topic)
    }
    if (make) this.#made.set(topic, { make, timer: setInterval(ask, every) })
    ask()
  }

  #at(path) {
    if (!this.#kept.has(path)) this.#kept.set(path, new Resource(() => this.server.get(path)))
    return this.#kept.get(path)
  }
  async json(path) {
    const at = this.#at(path),
      age = Date.now() - (this.#read.get(path) ?? 0)
    if (!this.sample && age > OLD && !this.#followed(path)) {
      at.stale()
      this.#read.set(path, Date.now())
    }
    const d = await at.load()
    return d && structuredClone(d)
  }
  /** would this page be told if it changed? */
  #followed(path) {
    for (const [t] of this.#subs)
      if (t === 'work' || (t.startsWith('project:') && path.includes(t.slice(8)))) return true
    return false
  }
  fresh(path) {
    if (!(Date.now() - (this.#asked.get(path) ?? 0) < 1000)) {
      this.#asked.set(path, Date.now())
      this.#at(path).stale()
    }
    return this.json(path)
  }
  stale(path) {
    this.#asked.delete(path)
    this.#kept.get(path)?.stale()
  }

  on(topic, fn) {
    if (this.sample) return () => {} // sample records do not change: nothing to hear
    const set = this.#subs.get(topic) ?? this.#subs.set(topic, new Set()).get(topic)
    set.add(fn)
    this.server.hear(topic, true)
    return () => {
      set.delete(fn)
      if (!set.size && this.#subs.get(topic) === set) {
        this.#subs.delete(topic)
        this.server.unhear(topic)
      }
    }
  }
  #sentBy(topic, path) {
    if (!this.#sent.has(topic)) {
      let there
      const first = new Promise((yes) => {
        there = yes
      })
      this.#sent.set(topic, {
        path,
        res: new Resource(() => this.server.get(path)),
        fns: new Set(),
        first,
        there,
        timer: 0,
        on: false,
        came: false, // has it been heard of since it is followed?
      })
      const was = this.#last.get(topic)
      if (was != null) {
        this.#sent.get(topic).res.put(was)
        there()
      }
    }
    return this.#sent.get(topic).res
  }
  watch(topic, path, fn) {
    this.#sentBy(topic, path)
    const s = this.#sent.get(topic)
    if (!s.on) {
      s.on = true
      if (this.sample) {
        // no socket tells of them, so what is happening now is asked for again and again
        this.#ask(topic)
        const every = topic.endsWith(':now') ? 2000 : topic.endsWith(':agents') ? 5000 : 0
        if (every) s.timer = setInterval(() => this.#ask(topic), every)
      } else {
        this.server.hear(topic)
        setTimeout(
          () => {
            if (!s.came && this.#sent.get(topic) === s) this.#ask(topic)
          },
          this.server.state === 'polling' ? 0 : 1500,
        ) // no socket yet: asked for once meanwhile
      }
    }
    s.fns.add(fn)
    if (s.res.value != null) fn(s.res.value)
    return Object.assign(
      () => {
        if (!s.fns.delete(fn) || s.fns.size || this.#sent.get(topic) !== s) return
        this.#sent.delete(topic)
        if (!this.sample) this.#last.set(topic, s.res.value)
        clearInterval(s.timer)
        this.server.unhear(topic) // followed again, the monitor says what it is then
      },
      { first: s.first },
    )
  }
  async #ask(topic) {
    const s = this.#sent.get(topic),
      made = this.#made.get(topic),
      got = made ? made.make() : await this.server.get(s.path)
    if (this.#made.get(topic) !== made) return // asked before something took its place
    if (got) this.#put(topic, got)
    s.there() // nothing to be had: whoever waits goes on without
  }
  #put(topic, value, part) {
    const s = this.#sent.get(topic)
    if (!s?.res.put(value, part)) return
    s.came = true
    s.there()
    for (const fn of [...s.fns]) {
      try {
        fn(s.res.value)
      } catch {
        /* a view that has gone */
      }
    }
  }
  #changed(m) {
    if (m.topic.startsWith('project:')) {
      const id = m.topic.slice(8),
        of = (k) =>
          /^\/api\/view\/(work|measure|detail|session|selection)/.test(k) ||
          k === '/api/projects' ||
          k.includes(`project=${id}`) ||
          k.includes(`project=${ALL}`) ||
          k.endsWith('project=')
      for (const [k, r] of this.#kept) if (of(k)) r.stale()
    }
    this.#tell(m.topic, m)
    if (m.topic.startsWith('project:')) this.#tell('work', m)
  }
  /** tell a topic's listeners, soon and not too often; a dashboard's are told at once, change by change */
  #tell(topic, m) {
    const set = this.#subs.get(topic),
      say = (...a) => {
        for (const fn of [...(this.#subs.get(topic) ?? [])]) {
          try {
            fn(...a)
          } catch {
            /* a view that has gone */
          }
        }
      }
    if (!set?.size) return
    if (topic.startsWith('dashboard:')) return say(m)
    if (this.#due.has(topic)) return
    const wait = Math.max(
      300,
      EVERY[topic === 'work' ? 'work' : 'project'] - (Date.now() - (this.#told.get(topic) ?? 0)),
    )
    this.#due.set(
      topic,
      setTimeout(() => {
        this.#due.delete(topic)
        this.#told.set(topic, Date.now())
        say()
      }, wait),
    )
  }
}
