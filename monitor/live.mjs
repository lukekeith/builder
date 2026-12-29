// Real time: a WebSocket (RFC 6455) on the monitor's own HTTP server — text frames, ping and pong, close; no
// extensions and no library. A page opens one connection for a whole dashboard and says what it wants to hear:
//   page → server   { sub: [topic…], since: <seq> }   hear these; and first, what changed after that number
//                   { unsub: [topic…] }
//   server → page   { hello: true, seq }               on connecting: the number the change log is at
//                   { seq, at, topic, entity, id, op, data }   one change
//                   { reset: true, seq }               too far behind to catch up change by change: read it all again
// Topics: 'work' (every project), 'project:<id>', 'dashboard:<id>'.
import { createHash } from 'node:crypto'
import { wants } from './store.mjs'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', MAX = 1 << 20

/** one frame, as a server sends it: not masked */
export function frame(payload, op = 1) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(payload), n = data.length
  const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return h })()
  return Buffer.concat([head, data])
}
export const accept = (key) => createHash('sha1').update(key + GUID).digest('base64')

export function live(db, { limit = 5000, pingEvery = 30000 } = {}) {
  const conns = new Set()
  const heard = (changes) => { for (const c of conns) for (const x of changes) if (wants(c.topics, x.topic)) c.send(x) }
  db.listeners.add(heard)
  const beat = setInterval(() => { for (const c of conns) { if (!c.alive) { c.end(1001); continue } c.alive = false; c.raw(frame('', 9)) } }, pingEvery)
  beat.unref?.()

  /** take over a socket that asked to be upgraded; false if it was not a WebSocket asking */
  function upgrade(req, socket) {
    const key = req.headers['sec-websocket-key']
    if ((req.headers.upgrade ?? '').toLowerCase() !== 'websocket' || !key) { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return false }
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept(key)}\r\n\r\n`)
    socket.setNoDelay(true)
    let buf = Buffer.alloc(0), parts = [], open = true
    const c = {
      topics: [], alive: true,
      raw: (b) => { if (open) socket.write(b) },
      send: (o) => c.raw(frame(JSON.stringify(o))),
      end(code = 1000) { if (!open) return; const b = Buffer.alloc(2); b.writeUInt16BE(code); socket.write(frame(b, 8)); open = false; conns.delete(c); socket.end() },
    }
    conns.add(c)
    const gone = () => { open = false; conns.delete(c) }
    socket.on('close', gone).on('error', gone)
    socket.on('data', (d) => {
      buf = buf.length ? Buffer.concat([buf, d]) : d
      for (;;) {
        if (buf.length < 2) return
        const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80
        let n = buf[1] & 127, at = 2
        if (!masked || buf[0] & 0x70) return c.end(1002) // a page always masks what it sends, and nothing was agreed that uses the spare bits
        if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4 } else if (n === 127) { if (buf.length < 10) return; const big = buf.readBigUInt64BE(2); if (big > BigInt(MAX)) return c.end(1009); n = Number(big); at = 10 }
        if (n > MAX) return c.end(1009)
        if (buf.length < at + 4 + n) return
        const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + n))
        for (let i = 0; i < n; i++) body[i] ^= mask[i & 3]
        buf = buf.subarray(at + 4 + n)
        if (op === 8) return c.end(1000)
        if (op === 9) { c.raw(frame(body, 10)); continue }
        if (op === 10) { c.alive = true; continue }
        if (op === 2) return c.end(1003) // text only
        if (op !== 1 && op !== 0) return c.end(1002)
        parts.push(body)
        if (!fin) continue
        const text = Buffer.concat(parts).toString('utf8'); parts = []
        let msg
        try { msg = JSON.parse(text) } catch { return c.end(1007) }
        said(c, msg)
      }
    })
    c.send({ hello: true, seq: db.lastSeq() })
    return true
  }
  function said(c, msg) {
    if (Array.isArray(msg.unsub)) c.topics = c.topics.filter((t) => !msg.unsub.includes(t))
    if (Array.isArray(msg.sub)) {
      const fresh = msg.sub.filter((t) => typeof t === 'string' && !c.topics.includes(t))
      c.topics.push(...fresh)
      if (msg.since == null || !fresh.length) return
      const last = db.lastSeq(), behind = db.get('select count(*) n from change where seq > ?', +msg.since).n
      if (+msg.since > last || behind > limit) return c.send({ reset: true, seq: last })
      for (const x of db.changesSince(+msg.since, fresh, limit)) c.send(x)
    }
  }
  return { upgrade, conns, close() { clearInterval(beat); db.listeners.delete(heard); for (const c of [...conns]) c.end(1001) } }
}
