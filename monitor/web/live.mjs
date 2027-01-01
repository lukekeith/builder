// Real time: a WebSocket (RFC 6455) on the monitor's own HTTP server — text frames, ping and pong, close; no
// extensions and no library. A page opens one connection for a whole dashboard and says what it wants to hear:
//   page → server   { sub: [topic…], since: <seq> }   hear these; and first, what changed after that number
//                   { unsub: [topic…] }
//   server → page   { hello: true, seq }               on connecting: the number the change log is at
//                   { seq, at, topic, entity, id, op, data }   one change
//                   { reset: true, seq }               too far behind to catch up change by change: read it all again
//                   { topic, state, part? } what a state is now (states.mjs): on subscribing, and when it moves;
//                                                      part: only the entries of it that did
// Topics: 'work' (every project), 'project:<id>', 'dashboard:<id>', and the states: 'kpis', 'kpis:now', 'kpis:focus',
// 'kpis:hours', 'kpis:agents', 'tokens', 'tokens:now', 'tests:now', 'sessions:now', 'waits', 'problems'.
//
//   new SocketHub(store, feeds, { limit, pingEvery, settle, minute })   feeds: topic → Feed (states.mjs)
//     start()  hears the store and sets its timers        stop()  ends them, and closes each socket with 1001
//     moved(topic)  sends that state if it is not what was sent last        upgrade(req, socket) · conns
import { createHash } from 'node:crypto'
import { wants } from '../core/store.mjs'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11',
  MAX = 1 << 20

/** one frame, as a server sends it: not masked */
export function frame(payload, op = 1) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload),
    n = data.length
  const head =
    n < 126
      ? Buffer.from([0x80 | op, n])
      : n < 65536
        ? Buffer.from([0x80 | op, 126, n >> 8, n & 255])
        : (() => {
            const h = Buffer.alloc(10)
            h[0] = 0x80 | op
            h[1] = 127
            h.writeBigUInt64BE(BigInt(n), 2)
            return h
          })()
  return Buffer.concat([head, data])
}
export const accept = (key) =>
  createHash('sha1')
    .update(key + GUID)
    .digest('base64')

export class SocketHub {
  #store
  #feeds
  #limit
  #pingEvery
  #settle
  #minute
  #sent = new Map() // topic → { all: the last as text, parts: entry → text }
  #timers = null // the clocks, the minute and the ping, while it is started
  #due = null // the sending that a change has set off
  #again = new Set() // the looks at what is still being read
  #told = 0
  #run = 0 // which start this is: what was begun before a stop sends nothing
  #stopped = false
  conns = new Set()

  constructor(store, feeds, { limit = 5000, pingEvery = 30000, settle = 5000, minute = 60000 } = {}) {
    this.#store = store
    this.#feeds = feeds
    this.#limit = limit
    this.#pingEvery = pingEvery
    this.#settle = settle
    this.#minute = minute
  }

  start() {
    if (this.#timers) return
    this.#stopped = false
    this.#store.listeners.add(this.#heard)
    const slow = Object.keys(this.#feeds).filter((t) => !this.#feeds[t].clock)
    this.#timers = [
      ...Object.keys(this.#feeds)
        .filter((t) => this.#feeds[t].clock)
        .map((t) => setInterval(() => this.moved(t), this.#feeds[t].clock)),
      setInterval(() => {
        for (const t of slow) this.moved(t)
      }, this.#minute),
      setInterval(() => this.#beat(), this.#pingEvery),
    ]
    for (const t of this.#timers) t.unref?.()
  }

  stop() {
    this.#stopped = true
    this.#run++
    for (const t of this.#timers ?? []) clearInterval(t)
    this.#timers = null
    clearTimeout(this.#due)
    this.#due = null
    this.#told = 0
    for (const t of this.#again) clearTimeout(t)
    this.#again.clear()
    this.#store.listeners.delete(this.#heard)
    for (const c of [...this.conns]) c.end(1001)
    this.conns.clear()
    this.#sent.clear()
  }

  #heard = (changes) => {
    for (const c of this.conns) for (const x of changes) if (wants(c.topics, x.topic)) c.send(x)
    this.#soon()
  }

  #hearing(t) {
    return [...this.conns].filter((c) => c.topics.includes(t))
  }

  // The states: each is worked out only while somebody hears it, and sent only when it is not what was sent last.
  async moved(t) {
    if (this.#stopped) return
    if (!this.#hearing(t).length) {
      this.#sent.delete(t)
      return
    }
    const run = this.#run,
      bare = (o) => JSON.stringify({ ...o, now: 0, end: 0 })
    let state
    try {
      state = await this.#feeds[t].make()
    } catch (e) {
      if (run === this.#run) console.error(`monitor: ${t} could not be worked out —`, e.message)
      return
    }
    if (run !== this.#run) return
    const key = this.#feeds[t].parts,
      was = this.#sent.get(t),
      now = key ? null : bare(state)
    if (key) {
      const rest = bare({ ...state, [key]: 0 }),
        parts = new Map(Object.entries(state[key]).map(([k, v]) => [k, JSON.stringify(v)])),
        diff = Object.fromEntries(Object.entries(state[key]).filter(([k]) => was?.parts.get(k) !== parts.get(k)))
      this.#sent.set(t, { parts, rest })
      if (Object.keys(diff).length || rest !== was?.rest)
        for (const c of this.#hearing(t)) c.send({ topic: t, state: { ...state, [key]: diff }, part: key })
      // still being worked out: nothing in the records says when it is done
      if (Object.values(state[key]).some((k) => k[1]?.reading)) this.#lookAgain(t)
    } else if (was?.all !== now) {
      this.#sent.set(t, { all: now })
      for (const c of this.#hearing(t)) c.send({ topic: t, state })
    }
  }

  #lookAgain(t) {
    const timer = setTimeout(() => {
      this.#again.delete(timer)
      this.moved(t)
    }, 3000)
    timer.unref?.()
    this.#again.add(timer)
  }

  /** the states that move with the records, once they have settled */
  #soon() {
    this.#due ??= setTimeout(
      () => {
        this.#due = null
        this.#told = Date.now()
        for (const t of Object.keys(this.#feeds)) if (!this.#feeds[t].clock) this.moved(t)
      },
      Math.max(300, this.#settle - (Date.now() - this.#told)),
    )
  }

  #beat() {
    for (const c of this.conns) {
      if (!c.alive) {
        c.end(1001)
        continue
      }
      c.alive = false
      c.raw(frame('', 9))
    }
  }

  /** take over a socket that asked to be upgraded; false if it was not a WebSocket asking, or the hub has stopped */
  upgrade(req, socket) {
    if (this.#stopped) {
      socket.destroy()
      return false
    }
    const conns = this.conns
    const key = req.headers['sec-websocket-key']
    if ((req.headers.upgrade ?? '').toLowerCase() !== 'websocket' || !key) {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n')
      return false
    }
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept(key)}\r\n\r\n`,
    )
    socket.setNoDelay(true)
    let buf = Buffer.alloc(0),
      parts = [],
      open = true
    const c = {
      topics: [],
      alive: true,
      raw: (b) => {
        if (open) socket.write(b)
      },
      send: (o) => c.raw(frame(JSON.stringify(o))),
      end(code = 1000) {
        if (!open) return
        const b = Buffer.alloc(2)
        b.writeUInt16BE(code)
        socket.write(frame(b, 8))
        open = false
        conns.delete(c)
        socket.end()
      },
    }
    conns.add(c)
    const gone = () => {
      open = false
      conns.delete(c)
    }
    socket.on('close', gone).on('error', gone)
    socket.on('data', (d) => {
      buf = buf.length ? Buffer.concat([buf, d]) : d
      for (;;) {
        if (buf.length < 2) return
        const fin = buf[0] & 0x80,
          op = buf[0] & 15,
          masked = buf[1] & 0x80
        let n = buf[1] & 127,
          at = 2
        // a page always masks what it sends, and nothing was agreed that uses the spare bits
        if (!masked || buf[0] & 0x70) return c.end(1002)
        if (n === 126) {
          if (buf.length < 4) return
          n = buf.readUInt16BE(2)
          at = 4
        } else if (n === 127) {
          if (buf.length < 10) return
          const big = buf.readBigUInt64BE(2)
          if (big > BigInt(MAX)) return c.end(1009)
          n = Number(big)
          at = 10
        }
        if (n > MAX) return c.end(1009)
        if (buf.length < at + 4 + n) return
        const mask = buf.subarray(at, at + 4),
          body = Buffer.from(buf.subarray(at + 4, at + 4 + n))
        for (let i = 0; i < n; i++) body[i] ^= mask[i & 3]
        buf = buf.subarray(at + 4 + n)
        if (op === 8) return c.end(1000)
        if (op === 9) {
          c.raw(frame(body, 10))
          continue
        }
        if (op === 10) {
          c.alive = true
          continue
        }
        if (op === 2) return c.end(1003) // text only
        if (op !== 1 && op !== 0) return c.end(1002)
        parts.push(body)
        if (!fin) continue
        const text = Buffer.concat(parts).toString('utf8')
        parts = []
        let msg
        try {
          msg = JSON.parse(text)
        } catch {
          return c.end(1007)
        }
        this.#said(c, msg)
      }
    })
    c.send({ hello: true, seq: this.#store.lastSeq() })
    return true
  }
  #said(c, msg) {
    const db = this.#store,
      feeds = this.#feeds,
      limit = this.#limit
    if (Array.isArray(msg.unsub)) c.topics = c.topics.filter((t) => !msg.unsub.includes(t))
    if (Array.isArray(msg.sub)) {
      const fresh = msg.sub.filter((t) => typeof t === 'string' && !c.topics.includes(t))
      c.topics.push(...fresh)
      for (const t of fresh)
        if (feeds[t])
          Promise.resolve()
            .then(() => feeds[t].make())
            .then(
              (state) => c.send({ topic: t, state }),
              () => {},
            ) // where it stands
      if (msg.since == null || !fresh.length) return
      const last = db.lastSeq(),
        behind = db.get('select count(*) n from change where seq > ?', +msg.since).n
      if (+msg.since > last || behind > limit || db.cutOff(+msg.since)) return c.send({ reset: true, seq: last })
      for (const x of db.changesSince(+msg.since, fresh, limit)) c.send(x)
    }
  }
}
