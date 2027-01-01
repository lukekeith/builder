// The socket: what changes is sent to the pages that asked for it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { connect } from 'node:net'
import { randomBytes } from 'node:crypto'
import { accept, SocketHub } from './live.mjs'
import { feedsOf } from './states.mjs'
import { Store } from '../core/store.mjs'
import { ownersOf } from './owners.mjs'
import { seeded, served } from '../testing.mjs'

/** a WebSocket page, by hand: frames in and out over a plain socket */
function page(port) {
  const sock = connect(port, '127.0.0.1'),
    key = randomBytes(16).toString('base64'),
    got = [],
    waiting = []
  let buf = Buffer.alloc(0),
    shook = false,
    head = null
  const opened = new Promise((ok) => {
    head = ok
  })
  sock.write(
    `GET /api/live HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
  )
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d])
    if (!shook) {
      const end = buf.indexOf('\r\n\r\n')
      if (end < 0) return
      head(buf.subarray(0, end).toString())
      buf = buf.subarray(end + 4)
      shook = true
    }
    for (;;) {
      if (buf.length < 2) return
      let n = buf[1] & 127,
        at = 2
      if (n === 126) {
        if (buf.length < 4) return
        n = buf.readUInt16BE(2)
        at = 4
      } else if (n === 127) {
        if (buf.length < 10) return
        n = Number(buf.readBigUInt64BE(2))
        at = 10
      }
      if (buf.length < at + n) return
      const f = { op: buf[0] & 15, body: buf.subarray(at, at + n) }
      buf = buf.subarray(at + n)
      const m =
        f.op === 1
          ? JSON.parse(f.body.toString())
          : f.op === 8
            ? { closed: f.body.readUInt16BE(0) }
            : { op: f.op, text: f.body.toString() }
      if (waiting.length) waiting.shift()(m)
      else got.push(m)
    }
  })
  sock.on('error', () => {})
  const out = (payload, op = 1, { mask = true } = {}) => {
    const data = Buffer.from(payload),
      n = data.length,
      k = randomBytes(4)
    const len =
      n < 126
        ? Buffer.from([(mask ? 0x80 : 0) | n])
        : n < 65536
          ? Buffer.from([(mask ? 0x80 : 0) | 126, n >> 8, n & 255])
          : (() => {
              const h = Buffer.alloc(9)
              h[0] = (mask ? 0x80 : 0) | 127
              h.writeBigUInt64BE(BigInt(n), 1)
              return h
            })()
    const body = Buffer.from(data)
    if (mask) for (let i = 0; i < n; i++) body[i] ^= k[i & 3]
    sock.write(Buffer.concat([Buffer.from([0x80 | op]), len, ...(mask ? [k] : []), body]))
  }
  const next = () =>
    got.length
      ? Promise.resolve(got.shift())
      : new Promise((ok, no) => {
          waiting.push(ok)
          setTimeout(() => no(new Error('nothing came')), 2000)
        })
  return {
    key,
    opened,
    next,
    say: (o) => out(JSON.stringify(o)),
    out,
    quiet: (ms = 150) => new Promise((ok) => setTimeout(() => ok(got.length), ms)),
    end: () => sock.destroy(),
  }
}

test('socket: the handshake, a hello with where the log is, and a ping answered', async () => {
  const s = await served(),
    p = page(s.port)
  try {
    const head = await p.opened
    assert.match(head, /^HTTP\/1\.1 101/)
    assert.ok(head.includes(`Sec-WebSocket-Accept: ${accept(p.key)}`))
    assert.equal(accept('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=') // the example in RFC 6455
    assert.deepEqual(await p.next(), { hello: true, seq: s.db.lastSeq() })
    p.out('are you there', 9)
    assert.deepEqual(await p.next(), { op: 10, text: 'are you there' })
    p.out(Buffer.from([3, 232]), 8)
    assert.deepEqual(await p.next(), { closed: 1000 })
  } finally {
    p.end()
    s.close()
  }
})

test('socket: each page hears the topics it asked for, and no others', async () => {
  const s = await served(),
    shop = page(s.port),
    blog = page(s.port),
    all = page(s.port)
  try {
    for (const p of [shop, blog, all]) await p.next()
    shop.say({ sub: ['project:p1'] })
    blog.say({ sub: ['project:p2', 'dashboard:d1'] })
    all.say({ sub: ['work'] })
    await shop.quiet(60)
    s.db.put('feature', { id: 'p1/cart', pct: 50 })
    const heard = await shop.next()
    assert.deepEqual(
      [heard.topic, heard.entity, heard.id, heard.op, heard.data.pct, heard.seq],
      ['project:p1', 'feature', 'p1/cart', 'put', 50, s.db.lastSeq()],
    )
    assert.equal((await all.next()).id, 'p1/cart')
    assert.equal(await blog.quiet(), 0)
    s.db.put('dashboard', { id: 'd1', title: 'D', layout: '{}' })
    assert.equal((await blog.next()).entity, 'dashboard')
    assert.equal(await all.quiet(), 0) // 'work' is every project, not the dashboards
    blog.say({ unsub: ['dashboard:d1'] })
    await blog.quiet(60)
    s.db.put('dashboard', { id: 'd1', title: 'E' })
    assert.equal(await blog.quiet(), 0)
  } finally {
    for (const p of [shop, blog, all]) p.end()
    s.close()
  }
})

test('socket: the open sessions are sent at once, known or not, and again only when one of them has moved', async () => {
  let open = null
  const db = seeded(),
    states = feedsOf(db, { agents: ownersOf(db).agents, sessions: () => open })
  states['sessions:now'].clock = 40
  const s = await served(db, { states }),
    p = page(s.port)
  const next = async () => {
    for (;;) {
      const m = await p.next()
      if (m.topic === 'sessions:now') return m.state
    }
  }
  try {
    await p.next() // the hello
    p.say({ sub: ['sessions:now'] })
    assert.equal(await next(), null, 'not known: said so, not left unsaid')
    open = { sessions: { a: { busy: true, since: 1 } } }
    let got = await next()
    while (!got) got = await next()
    assert.deepEqual(got, open)
    await p.quiet(100)
    assert.equal(await p.quiet(200), 0, 'nothing moved')
    open = { sessions: { a: { busy: false, since: 2 } } }
    assert.deepEqual(await next(), open)
    assert.deepEqual((await s.get('/api/sessions')).body, open)
  } finally {
    p.end()
    s.close()
  }
})

test('socket: a page that was away is sent what it missed, or told to read it all again when that is too much', async () => {
  const s = await served(),
    p = page(s.port)
  try {
    const { seq } = await p.next()
    s.db.put('feature', { id: 'p1/cart', pct: 10 })
    s.db.put('agent', { id: 'aaaa0000-1', calls: 9 })
    s.db.put('feature', { id: 'p1/cart', pct: 20 })
    p.say({ sub: ['project:p1'], since: seq })
    // the other project's change is not its business
    assert.deepEqual([(await p.next()).data.pct, (await p.next()).data.pct], [10, 20])
    assert.equal(await p.quiet(), 0)
    const far = page(s.port)
    await far.next()
    s.db.put('feature', { id: 'p1/cart', pct: 30 }) // four changes since: over this server's limit of three
    far.say({ sub: ['work'], since: seq })
    assert.deepEqual(await far.next(), { reset: true, seq: s.db.lastSeq() })
    far.end()
  } finally {
    p.end()
    s.close()
  }
})

test('socket: long messages in both length forms, and what breaks the rules is closed', async () => {
  const s = await served(),
    p = page(s.port)
  try {
    await p.next()
    const mid = { sub: ['project:p1'], pad: 'x'.repeat(300) },
      big = { sub: ['project:p2'], pad: 'y'.repeat(70000) } // 16-bit and 64-bit lengths
    p.say(mid)
    p.say(big)
    await p.quiet(80)
    assert.deepEqual([...s.sockets.conns][0].topics, ['project:p1', 'project:p2'])
    s.db.put('project', { id: 'p1', name: 'x'.repeat(70000) }) // and back: a frame over 65535 bytes
    assert.equal((await p.next()).data.name.length, 70000)
    const bare = page(s.port)
    await bare.next()
    bare.out('{"sub":["work"]}', 1, { mask: false }) // a page must mask
    assert.deepEqual(await bare.next(), { closed: 1002 })
    const bin = page(s.port)
    await bin.next()
    bin.out('abc', 2)
    assert.deepEqual(await bin.next(), { closed: 1003 })
    const junk = page(s.port)
    await junk.next()
    junk.out('not json')
    assert.deepEqual(await junk.next(), { closed: 1007 })
    for (const x of [bare, bin, junk]) x.end()
  } finally {
    p.end()
    s.close()
  }
})

test('the change log can be read without a socket', async () => {
  const s = await served()
  try {
    const seq = s.db.lastSeq()
    s.db.put('feature', { id: 'p1/cart', pct: 10 })
    s.db.put('agent', { id: 'aaaa0000-1', calls: 9 })
    assert.deepEqual(
      (await s.get(`/api/changes?since=${seq}`)).body.changes.map((c) => c.entity),
      ['feature', 'agent'],
    )
    assert.deepEqual(
      (await s.get(`/api/changes?since=${seq}&topics=project:p2`)).body.changes.map((c) => c.entity),
      ['agent'],
    )
  } finally {
    s.close()
  }
})

test('a hub that is stopped holds nothing and says nothing', async () => {
  const s = new Store(':memory:'),
    sent = []
  let made = 0
  const hub = new SocketHub(s, { x: { make: async () => (made++, {}) } }, { settle: 0, minute: 20 })
  hub.stop()
  hub.start()
  hub.conns.add({ topics: ['x'], send: (o) => sent.push(o), end: () => {} })
  s.put('project', { id: 'p', identity: 'p', name: 'p' })
  const going = hub.moved('x')
  hub.stop()
  await going
  const was = made
  await new Promise((r) => setTimeout(r, 400))
  assert.deepEqual([s.listeners.size, made, sent.filter((o) => o.state)], [0, was, []])
})

test('a hub that stops closes each socket once and no longer looks again at what is being read', async () => {
  const closed = []
  let made = 0
  const make = async () => (made++, { parts: { a: [0, { reading: true }] } })
  const hub = new SocketHub(new Store(':memory:'), { x: { parts: 'parts', make } })
  hub.start()
  hub.conns.add({ topics: ['x'], send: () => {}, end: (code) => closed.push(code) })
  await hub.moved('x')
  hub.stop()
  hub.stop()
  assert.deepEqual([closed, hub.conns.size], [[1001], 0])
  hub.start() // a look left from before would now be heard
  hub.conns.add({ topics: ['x'], send: () => {}, end: () => {} })
  await new Promise((r) => setTimeout(r, 3100)) // it looks again after 3 s
  hub.stop()
  assert.equal(made, 1)
})

test('a stopped hub takes no new socket', () => {
  const hub = new SocketHub(new Store(':memory:'), {}),
    wrote = []
  let gone = false
  hub.start()
  hub.stop()
  const socket = { write: (b) => wrote.push(b), destroy: () => (gone = true) }
  const took = hub.upgrade({ headers: { upgrade: 'websocket', 'sec-websocket-key': 'k' } }, socket)
  assert.deepEqual([took, gone, wrote], [false, true, []])
})

// ── moving machines ────────────────────────────────────────────────────────────────────────────────────────────
