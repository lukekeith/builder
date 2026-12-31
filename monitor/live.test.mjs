import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { live } from './live.mjs'
import { open } from './store.mjs'

const until = async (is) => {
  for (let i = 0; i < 200 && !is(); i++) await new Promise((r) => setTimeout(r, 10))
  assert.ok(is(), 'in time')
}

test('a state is sent on subscribing, then only when it has moved, and only the entries that did', async () => {
  const db = open(':memory:'),
    kpis = { a: 1, b: 1 }
  let made = 0,
    now = 5
  const states = {
    kpis: {
      parts: 'kpis',
      make: async () => {
        made++
        return { now: Date.now(), kpis: { ...kpis } }
      },
    },
    clock: { clock: 20, make: () => ({ now: Date.now(), v: now }) },
  }
  const sockets = live(db, { states, settle: 0 }),
    server = createServer().on('upgrade', sockets.upgrade)
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}`),
    got = []
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.topic) got.push(m)
  }
  const of = (t) => got.filter((m) => m.topic === t && m.state)
  const change = () => db.put('project', { id: `p${made}`, identity: `n:p${made}${Math.random()}`, name: 'p' })
  try {
    await new Promise((r) => {
      ws.onopen = r
    })
    change()
    await new Promise((r) => setTimeout(r, 400))
    assert.equal(made, 0) // nobody hears it: it is not worked out
    ws.send(JSON.stringify({ sub: ['kpis', 'clock'] }))
    await until(() => of('kpis').length && of('clock').length)
    assert.deepEqual(of('kpis')[0].state.kpis, { a: 1, b: 1 })
    await sockets.push('kpis') // the first to be compared with
    const n = of('kpis').length
    kpis.b = 2
    change()
    await until(() => of('kpis').some((m) => m.part && m.state.kpis.b === 2))
    assert.deepEqual(of('kpis').at(-1).state.kpis, { b: 2 })
    await sockets.push('kpis')
    await new Promise((r) => setTimeout(r, 50))
    assert.ok(of('kpis').length <= n + 2)
    const still = of('clock').length
    await new Promise((r) => setTimeout(r, 120))
    assert.ok(of('clock').length <= still + 1) // the time alone is not a change
    now = 6
    await until(() => of('clock').at(-1).state.v === 6)
  } finally {
    ws.close()
    sockets.close()
    server.close()
    db.close()
  }
})
