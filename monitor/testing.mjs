// What the tests of the API share: a small database, and a monitor that answers from it.
import { createServer } from 'node:http'
import { Store } from './core/store.mjs'
import { api } from './web/api.mjs'
import { Projects } from './projects/index.mjs'
import { ownersOf } from './web/owners.mjs'
import { live } from './web/live.mjs'
import { derive, link } from './fleets/fleet.mjs'
import { listed } from './dashboards/approval.mjs'

const views = await listed()
/** a view's id, by its name */
export const viz = (/** @type {string} */ name) => views.find((v) => v.name === name).id

export const T0 = Date.parse('2026-12-01T10:00:00.000Z'),
  MIN = 60000
/**
 * a database with one project: a landed feature with two runs, a fleet session with an agent, its calls and its cost
 */
export function seeded(path = ':memory:') {
  const db = new Store(path)
  db.put('project', { id: 'p1', identity: 'name:shop', name: 'shop' })
  db.put('project', { id: 'p2', identity: 'name:blog', name: 'blog' })
  db.put('feature', {
    id: 'p1/cart',
    project_id: 'p1',
    name: 'cart',
    open: false,
    status: 'landed',
    landed_at: T0 + 60 * MIN,
    size: { tasks: 3 },
    cost_usd: 3,
    fix_rounds: 1,
    parks: 1,
    walk: ['pass'],
    extra: { tests: 4 },
  })
  db.put('run', {
    id: 'p1/cart#build#1',
    feature_id: 'p1/cart',
    project_id: 'p1',
    n: 1,
    lane: 'build',
    stage: 'build',
    a: T0 + 5 * MIN,
    b: T0 + 30 * MIN,
    turns: 9,
    cost_usd: 3,
  })
  db.put('run', {
    id: 'p1/cart#walk#1',
    feature_id: 'p1/cart',
    project_id: 'p1',
    n: 1,
    lane: 'walk',
    stage: 'walk',
    a: T0 + 35 * MIN,
    b: T0 + 50 * MIN,
  })
  db.run(
    "insert into dispatch (run_id, idx, kind, task, ms, model, description, tool_uses, test_runs) values ('p1/cart#build#1', 0, 'implement', 'T2', 60000, 'haiku-5-5', 'Task 2', 2, 0)",
  )
  db.put('agent', {
    id: 'ffff0000-1',
    project_id: 'p1',
    feature: 'cart',
    kind: 'run',
    role: 'orchestrator',
    model: 'sonnet-5-6',
    a: T0 + 10 * MIN,
    b: T0 + 20 * MIN,
    calls: 2,
    fleet: true,
    named: 'cart',
    priced: 1,
  })
  db.put('agent', {
    id: 'ffff0000-1/agent-b1',
    project_id: 'p1',
    feature: 'cart',
    parent_id: 'ffff0000-1',
    kind: 'agent',
    role: 'implement',
    task: 'T2',
    what: 'Task 2: the basket',
    model: 'haiku-5-5',
    a: T0 + 11 * MIN,
    b: T0 + 12 * MIN,
    calls: 2,
    fleet: true,
    named: 'cart',
  })
  db.put('agent', {
    id: 'aaaa0000-1',
    project_id: 'p2',
    kind: 'session',
    model: 'opus-5-6',
    a: T0,
    b: T0 + MIN,
    calls: 2,
  })
  db.run(
    "insert into stretch (agent_id, idx, a, b, n, bins) values ('aaaa0000-1', 0, ?, ?, 2, '[0,2]'), ('ffff0000-1', 0, ?, ?, 2, '[0,1,20,1]'), ('ffff0000-1/agent-b1', 0, ?, ?, 2, '[0,1,2,1]')",
    T0,
    T0 + MIN,
    T0 + 10 * MIN,
    T0 + 20 * MIN,
    T0 + 11 * MIN,
    T0 + 12 * MIN,
  )
  db.run(
    "insert into call (agent_id, at, band, ms) values ('ffff0000-1', ?, 'agents', 120000), ('ffff0000-1', ?, 'read', 0), ('ffff0000-1/agent-b1', ?, 'edit', 1500)",
    T0 + 10 * MIN,
    T0 + 20 * MIN,
    T0 + 11 * MIN,
  )
  db.run(
    "insert into spend (agent_id, step, role, model, usd) values ('ffff0000-1', ?, 'orchestrator', 'sonnet-5-6', 1), ('ffff0000-1', ?, 'implement', 'sonnet-5-6', 2)",
    Math.floor((T0 + 10 * MIN) / 600000),
    Math.floor((T0 + 11 * MIN) / 600000),
  )
  db.put('stop', {
    id: 's1',
    project_id: 'p1',
    feature: 'cart',
    at: T0 + 33 * MIN,
    status: 'parked',
    why: 'a decision is open',
    next: 'rule on it',
  })
  derive(db, new Projects(db), 'p1', T0 + 100 * MIN)
  link(db, 'p1')
  return db
}
/** the API and the socket on a port of their own; get(path), send(method, path, body) */
export async function served(db = seeded(), { states = undefined } = {}) {
  const handle = api(ownersOf(db), {
      vizzes: [
        {
          id: viz('fleet-run'),
          title: 'Fleet run',
          options: [{ key: 'rows', type: 'choice', values: ['auto', '4'], default: 'auto' }],
        },
      ],
      ...(states ? { states } : null),
    }),
    sockets = live(db, { limit: 3, ...(states ? { states } : null) })
  const server = createServer(async (req, res) => {
    if ((await handle(req, res, new URL(req.url, 'http://x'))) === false) res.writeHead(404).end()
  })
  server.on('upgrade', (req, s) => sockets.upgrade(req, s))
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r(null)))
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())
  const base = `http://127.0.0.1:${port}`
  const send = async (method, path, body) => {
    const r = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { status: r.status, body: await r.json().catch(() => null) }
  }
  return {
    db,
    port,
    sockets,
    get: (p) => send('GET', p),
    send,
    close: () => {
      sockets.close()
      server.close()
      server.closeAllConnections?.()
    },
  }
}
