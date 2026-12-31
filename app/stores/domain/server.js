// The monitor, as a page asks it: its API over HTTP, and its socket, which says what has changed. Nothing else on a
// page speaks to it — the rest of this folder asks here, and everything else asks them.
//
//   get(path)                  what a path of the records returns, or null
//   read(path)                 the same, and how it went: { ok, status, body, error }
//   send(method, path, body)   something done to what is kept: { ok, status, body } (status 0: it did not answer)
//   leave(path, body)          the same, from a page on its way out: no answer
//   hear(topic, all)           be told of a topic; all: with what was missed while there was no socket · unhear(topic)
//   state idle · live (the socket is open) · polling (no socket: the change log is asked for instead)
//
// heard: who is told — { state(topic, value, part), change(m), reset(), asked() } — asked: the change log was, in place
// of the socket. base: '/sample' for the made-up records, of which no socket tells.
import * as mobx from '../../vendor/mobx.esm.js'

/** @returns {RequestInit} */
const wrote = (method, body) => ({
  method,
  cache: 'no-store',
  headers: { 'content-type': 'application/json' },
  body: body ? JSON.stringify(body) : undefined,
})

export class Server {
  state = 'idle'
  #topics = new Map() // topic → is what was missed wanted too
  #ws = null
  #seq = null
  #tries = 0
  #poll = 0
  #wait = 0
  #socket
  #heard

  constructor({ base = '', socket = '', heard = {} } = {}) {
    this.base = base
    this.#socket = socket
    this.#heard = heard
    mobx.makeObservable(this, { state: mobx.observable })
  }
  #is(state) {
    mobx.runInAction(() => {
      this.state = state
    })
  }

  async read(path) {
    try {
      const r = await fetch(this.base + path, { cache: 'no-store' })
      return r.ok
        ? { ok: true, status: r.status, body: await r.json() }
        : { ok: false, status: r.status, body: null, error: `the monitor answered ${r.status}` }
    } catch (e) {
      return { ok: false, status: 0, body: null, error: e.message }
    }
  }
  async get(path) {
    return (await this.read(path)).body
  }
  async send(method, path, body) {
    try {
      const r = await fetch(path, wrote(method, body))
      return { ok: r.ok, status: r.status, body: await r.json().catch(() => null) }
    } catch {
      return { ok: false, status: 0, body: null }
    }
  }
  leave(path, body) {
    navigator.sendBeacon?.(path, new Blob([JSON.stringify(body)], { type: 'application/json' }))
  }

  hear(topic, all = false) {
    if (this.base || this.#topics.has(topic)) return
    this.#topics.set(topic, all)
    this.#say({ sub: [topic], ...this.#since(all) })
    this.#open()
  }
  unhear(topic) {
    if (this.#topics.delete(topic)) this.#say({ unsub: [topic] })
  }
  /** the page has gone */
  stop() {
    this.#topics.clear()
    clearTimeout(this.#wait)
    clearInterval(this.#poll)
    this.#poll = 0
    if (this.#ws) {
      this.#ws.onclose = null
      this.#ws.close?.()
      this.#ws = null
    }
  }

  #since(all) {
    return all && this.#seq != null ? { since: this.#seq } : null
  }
  #say(msg) {
    if (this.#ws?.readyState === 1) this.#ws.send(JSON.stringify(msg))
  }
  #open() {
    if (this.#ws || this.#poll) return
    let ws
    try {
      ws = new WebSocket(this.#socket)
    } catch {
      return this.#fallback()
    }
    this.#ws = ws
    ws.onopen = () => {
      this.#tries = 0
      this.#is('live')
      for (const all of [true, false]) {
        const sub = [...this.#topics].filter(([, a]) => a === all).map(([t]) => t)
        if (sub.length) this.#say({ sub, ...this.#since(all) })
      }
    }
    ws.onmessage = (e) => {
      let m
      try {
        m = JSON.parse(e.data)
      } catch {
        return
      }
      this.#take(m)
    }
    ws.onclose = () => {
      this.#ws = null
      this.#is('idle')
      if (!this.#topics.size) return
      // it has never opened: this server has no socket
      if (++this.#tries >= 3 && this.#seq == null) return this.#fallback()
      clearTimeout(this.#wait)
      this.#wait = setTimeout(() => this.#open(), Math.min(10000, 500 * 2 ** this.#tries))
    }
    ws.onerror = () => {}
  }
  /** no socket to be had: the change log is asked for every five seconds instead */
  #fallback() {
    this.#is('polling')
    this.#poll = setInterval(async () => {
      const r = await this.send('GET', `/api/changes?since=${this.#seq ?? 0}`)
      if (!r.ok || !r.body) return // next time
      const { seq, changes, reset } = r.body,
        first = this.#seq == null
      this.#seq = seq
      if (reset && !first) this.#take({ reset: true, seq })
      else if (!first) for (const c of changes) this.#take(c)
      this.#heard.asked?.()
    }, 5000)
  }
  #take(m) {
    if (m.state !== undefined) return this.#heard.state?.(m.topic, m.state, m.part)
    if (m.hello) {
      if (this.#seq == null) this.#seq = m.seq
      return
    }
    if (m.reset) {
      this.#seq = m.seq
      return this.#heard.reset?.()
    } // too far behind: everything is read again
    if (m.seq == null) return
    this.#seq = Math.max(this.#seq ?? 0, m.seq)
    this.#heard.change?.(m)
  }
}
