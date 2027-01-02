import test from 'node:test'
import assert from 'node:assert/strict'
import * as mobx from '../../vendor/mobx.esm.js'
import { Resource } from './resource.js'
import { Server } from './server.js'
import { Domain } from './index.js'

const settled = () => new Promise((yes) => setTimeout(yes, 5))
/** a monitor that answers what it is told to, and says what it was asked */
function monitor(answers = {}) {
  const asked = [],
    sockets = []
  globalThis.fetch = async (path, o = {}) => {
    asked.push(`${o.method && o.method !== 'GET' ? `${o.method} ` : ''}${path}`)
    const a = answers[path] ?? answers[path.split('?')[0]]
    if (a === undefined) return { ok: false, status: 404, json: async () => ({ error: 'no such thing' }) }
    const got = typeof a === 'function' ? a(o) : a
    return { ok: true, status: 200, json: async () => structuredClone(got) }
  }
  globalThis.WebSocket = class {
    constructor(url) {
      this.url = url
      this.readyState = 0
      this.sent = []
      sockets.push(this)
    }
    send(m) {
      this.sent.push(JSON.parse(m))
    }
    open() {
      this.readyState = 1
      this.onopen()
    }
    say(m) {
      this.onmessage({ data: JSON.stringify(m) })
    }
  }
  return { asked, sockets }
}
const mine = () => new Domain({ socket: 'ws://here/api/live' })

test('two askers, one request: shared, with copies of their own', async () => {
  const { asked } = monitor({ '/api/view/work': { units: [1] } }),
    { feeds } = mine()
  const [a, b] = [feeds.open('work'), feeds.open('work')]
  await settled()
  assert.equal(asked.length, 1)
  assert.deepEqual(a.value, { units: [1] })
  assert.notEqual(a.value, b.value)
  assert.equal(a.value, a.value)
  a.value.units.push(2)
  assert.deepEqual(b.value.units, [1])
})
test('a feed says when it is being read, and what went wrong; asked again, it may be there', async () => {
  const answers = {},
    { asked } = monitor(answers),
    { feeds } = mine(),
    a = feeds.open('projects')
  assert.equal(a.loading, true)
  await settled()
  assert.equal(a.loading, false)
  assert.equal(a.value, null)
  assert.match(a.error, /did not answer/)
  answers['/api/projects'] = [{ id: 'docs' }]
  await a.load()
  assert.deepEqual(a.value, [{ id: 'docs' }])
  assert.equal(a.error, null)
  assert.equal(asked.length, 2)
})
test('what changes is told to whoever is looking, with no asking', async () => {
  const { sockets } = monitor(),
    { feeds } = mine(),
    a = feeds.open('tokens'),
    seen = []
  mobx.autorun(() => seen.push(a.value?.n ?? null))
  sockets[0].open()
  sockets[0].say({ topic: 'tokens', state: { n: 1, more: { x: 1, y: 1 } } })
  sockets[0].say({ topic: 'tokens', state: { n: 2, more: { x: 5 } }, part: 'more' })
  assert.deepEqual(seen, [null, 1, 2])
  assert.deepEqual(a.value.more, { x: 5, y: 1 })
  a.dispose()
  assert.deepEqual(sockets[0].sent.at(-1), { unsub: ['tokens'] })
})
test('what was had is there at once for who asks next, and then what it is by now', async () => {
  const answers = { '/api/view/work': { n: 1 } },
    { asked, sockets } = monitor(answers),
    { feeds } = mine(),
    follow = (seen) => feeds.follow('tokens', (d) => seen.push(d.n)),
    work = feeds.open('work')
  const off = follow([])
  sockets[0].open()
  sockets[0].say({ topic: 'tokens', state: { n: 1 } })
  await work.first
  off()
  work.dispose()
  sockets[0].say({ topic: 'project:docs', seq: 4 })
  answers['/api/view/work'] = { n: 2 }
  globalThis.fetch = ((now) => async (path) => (await settled(), now(path)))(globalThis.fetch)
  const seen = [],
    again = follow(seen),
    after = feeds.open('work')
  await Promise.all([again.first, after.first])
  assert.deepEqual([seen, after.value], [[1], { n: 1 }])
  sockets[0].say({ topic: 'tokens', state: { n: 2 } })
  await after.load()
  assert.deepEqual([seen, after.value], [[1, 2], { n: 2 }])
  assert.equal(asked.length, 2)
})
test('followed only while it is wanted', async () => {
  const { sockets } = monitor()
  let on = false
  const { feeds } = mine(),
    a = feeds.open('pace', {}, { while: () => on })
  feeds.on('work', () => {})
  sockets[0].open()
  const says = () =>
    sockets[0].sent.filter((m) => (m.sub ?? m.unsub)?.includes('kpis:now')).map((m) => (m.sub ? 'on' : 'off'))
  assert.deepEqual(says(), [])
  on = true
  a.look()
  a.look()
  on = false
  a.look()
  a.dispose()
  assert.deepEqual(says(), ['on', 'off'])
})
test('a record nobody is told changes of is not kept: read again after a while, and not while it is followed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 })
  const { asked } = monitor({ '/api/view/work': { units: [] } }),
    { feeds } = mine()
  await feeds.read('work')
  t.mock.timers.tick(4000)
  await feeds.read('work')
  assert.equal(asked.length, 1)
  t.mock.timers.tick(2000)
  await feeds.read('work')
  assert.equal(asked.length, 2)
  const a = feeds.open('work')
  t.mock.timers.tick(9000)
  await feeds.read('work')
  assert.equal(asked.length, 2)
  a.dispose()
})
test('a project that has changed is read again, and only what shows it', async () => {
  const { asked, sockets } = monitor({ '/api/view/fleet': { a: 1 }, '/api/vizzes': [] }),
    { feeds } = mine(),
    fleet = (project) => feeds.json(`/api/view/fleet?project=${project}`)
  feeds.on('work', () => {})
  sockets[0].open()
  await fleet('docs')
  await fleet('shop')
  await feeds.json('/api/vizzes')
  asked.length = 0
  sockets[0].say({ topic: 'project:docs', seq: 4 })
  await fleet('docs')
  await fleet('shop')
  await feeds.json('/api/vizzes')
  assert.deepEqual(asked, ['/api/view/fleet?project=docs'])
})
test('back after a break, the socket says where it had got to', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { sockets } = monitor(),
    server = new Server({ socket: 'ws://here', heard: {} })
  server.hear('work', true)
  server.hear('tokens')
  sockets[0].open()
  sockets[0].say({ hello: true, seq: 7 })
  sockets[0].onclose()
  assert.equal(server.state, 'idle')
  t.mock.timers.tick(1000)
  sockets[1].open()
  assert.equal(server.state, 'live')
  assert.deepEqual(
    sockets.map((s) => s.sent),
    [
      [{ sub: ['work'] }, { sub: ['tokens'] }],
      [{ sub: ['work'], since: 7 }, { sub: ['tokens'] }],
    ],
  )
})
test("made-up records are kept apart from this machine's, figures too", async () => {
  const { asked, sockets } = monitor({
    '/api/waits': { open: [{}, {}], past: [], ignored: [] },
    '/sample/api/waits': { open: [{}], past: [], ignored: [] },
  })
  const a = mine(),
    b = new Domain({ sample: true })
  await a.waits.load()
  await b.waits.load()
  assert.deepEqual(asked, ['/api/waits', '/sample/api/waits'])
  assert.equal(a.kpis.figure('open-waits', 7).cur, 2)
  assert.equal(b.kpis.figure('open-waits', 7).cur, 1)
  assert.equal(a.kpis.made('open-waits'), false)
  assert.equal(a.kpis.made('spend'), true)
  assert.equal(b.kpis.made('spend'), false)
  b.feeds.on('work', () => {})
  assert.equal(sockets.length, 0)
})
test("a dashboard is written one change after another, each on the last one's number", async () => {
  let rev = 3
  const bodies = [],
    { asked } = monitor({
      '/api/dashboards/d1': (o) => {
        bodies.push(JSON.parse(o.body))
        return { rev: ++rev }
      },
      '/api/panels/p1': (o) => {
        bodies.push(JSON.parse(o.body))
        return {}
      },
    })
  const d = mine().dashboards.edit('d1', { by: 'me', rev: 3, wait: 1 })
  let layout = 1
  d.later('layout', () => d.whole({ layout }))
  layout = 2
  d.later('layout', () => d.whole({ layout }))
  d.later('title', () => d.whole({ title: 'New' }))
  d.later('picks:p1', () => d.panel('p1', { picks: {} }))
  await new Promise((yes) => setTimeout(yes, 30))
  assert.deepEqual(asked, ['PATCH /api/dashboards/d1', 'PATCH /api/dashboards/d1', 'PATCH /api/panels/p1'])
  assert.deepEqual(bodies, [
    { layout: 2, by: 'me', rev: 3 },
    { title: 'New', by: 'me', rev: 4 },
    { picks: {}, by: 'me' },
  ])
})
test('leaving with a change not yet written sends it on the way out', () => {
  monitor()
  const sent = []
  Object.defineProperty(globalThis, 'navigator', {
    value: { sendBeacon: (path, b) => sent.push([path, b.type]) },
    configurable: true,
  })
  const d = mine().dashboards.edit('d1', { by: 'me', rev: 3 })
  d.later('title', () => d.whole({ title: 'New' }))
  d.leave()
  d.leave()
  assert.deepEqual(sent, [['/api/dashboards/d1', 'application/json']])
})
test('one of your own presets, made and changed, is in the list it belongs to', async () => {
  const { asked } = monitor({
      '/api/presets': (o) => (o.method === 'POST' ? { id: 'n', viz: 'x', name: 'New' } : [{ id: 'a', name: 'A' }]),
      '/api/presets/a': (o) => ({ id: 'a', name: JSON.parse(o.body ?? '{}').name }),
    }),
    { presets } = mine()
  assert.equal(presets.known('x', 'a'), null)
  const list = await presets.mine('x')
  await presets.mine('x')
  assert.equal(asked.length, 1)
  await presets.create({ viz: 'x', name: 'New' })
  await presets.change('a', { name: 'B' })
  assert.deepEqual(
    list.map((p) => p.name),
    ['B', 'New'],
  )
  assert.equal(presets.known('x', 'n').name, 'New')
  assert.deepEqual(await presets.change('gone', {}), { why: 'no such thing' })
})
test("an answer that comes after it was asked for again does not take the newer one's place", async () => {
  const waiting = [],
    r = new Resource(() => new Promise((yes) => waiting.push(yes))),
    first = r.load()
  r.stale()
  const second = r.load()
  waiting[1]({ n: 2 })
  await second
  waiting[0]({ n: 1 })
  assert.deepEqual(await first, { n: 1 })
  assert.deepEqual(r.value, { n: 2 })
  assert.equal(r.loading, false)
})
