// What the tests share: a small database, a monitor that answers from it, and an invented machine to read.
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from './core/store.mjs'
import { api } from './web/api.mjs'
import { ownersOf } from './web/owners.mjs'
import { SocketHub } from './web/live.mjs'
import { listed } from './dashboards/approval.mjs'

const views = await listed()
/** a view's id, by its name */
export const viz = (/** @type {string} */ name) => views.find((v) => v.name === name).id

export const T0 = Date.parse('2026-12-01T10:00:00.000Z'),
  MIN = 60000
/** a time, that many minutes after T0, as a transcript writes it */
export const at = (min) => new Date(T0 + min * MIN).toISOString(),
  NOW = T0 + 300 * MIN
/** a transcript's line: a reply with one tool call */
export const line = (min, cwd, name = 'Read', id = `t${min}`) =>
  JSON.stringify({
    timestamp: at(min),
    type: 'assistant',
    cwd,
    message: {
      id: `m${min}`,
      model: 'claude-sonnet-5-6',
      content: [{ type: 'tool_use', id, name, input: {} }],
      usage: { input_tokens: 10, output_tokens: 5 },
    },
  }) + '\n'
/** the line that ends that call */
export const done = (min, id) =>
  JSON.stringify({
    timestamp: at(min),
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: id }] },
  }) + '\n'

/** a machine: a config folder with transcripts, and a project folder with fleet records */
export function machine() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'monitor-c-'))),
    config = join(base, 'claude'),
    www = join(base, 'www'),
    proj = join(www, 'shop')
  const enc = (p) => p.replace(/[/.]/g, '-'),
    sess = join(config, 'projects', enc(proj)),
    fleet = join(config, 'projects', enc(proj) + '-fleet-cart')
  for (const d of [sess, join(fleet, 'ffff0000-1', 'subagents'), join(proj, '.builder', 'fleet')])
    mkdirSync(d, { recursive: true })
  writeFileSync(join(sess, 'aaaa0000-1.jsonl'), line(0, proj) + line(1, proj, 'Edit') + line(40, proj, 'Bash'))
  const wt = `${proj}.fleet/cart`
  writeFileSync(
    join(fleet, 'ffff0000-1.jsonl'),
    line(10, wt, 'Agent', 'c1') +
      done(12, 'c1') +
      line(20, wt) +
      JSON.stringify({ type: 'cost-state', timestamp: at(21), modelUsage: { 'claude-sonnet-5-6': { costUSD: 3 } } }) +
      '\n',
  )
  writeFileSync(join(fleet, 'ffff0000-1', 'subagents', 'agent-b1.jsonl'), line(11, wt, 'Edit') + line(12, wt, 'Bash'))
  writeFileSync(
    join(fleet, 'ffff0000-1', 'subagents', 'agent-b1.meta.json'),
    JSON.stringify({
      agentType: 'builder:implementer',
      description: 'Task 2: the basket',
      pickedEffortModel: 'claude-haiku-5-5',
    }),
  )
  const timing = [
    {
      n: 1,
      lane: 'build',
      start: at(5),
      end: at(30),
      turns: 9,
      tokens: { costUsd: 3 },
      meter: {
        dispatches: [
          {
            kind: 'implement',
            task: 'T2',
            ms: 60000,
            model: 'claude-haiku-5-5',
            description: 'Task 2',
            toolUses: 2,
            testRuns: 0,
          },
        ],
      },
    },
    { n: 1, lane: 'walk', start: at(35), end: at(50) },
  ]
  writeFileSync(
    join(proj, '.builder', 'fleet', 'archive.jsonl'),
    JSON.stringify({
      feature: 'cart',
      landedAt: at(60),
      size: { tasks: 3, phases: 1, apps: 1 },
      costUsd: 3,
      timing,
      parks: 1,
    }) +
      '\n' +
      JSON.stringify({ feature: 'old-one', landedAt: at(-5000) }) +
      '\n',
  )
  writeFileSync(
    join(proj, '.builder', 'fleet', 'fleet.out'),
    `[${at(33).slice(0, 10)} ${at(33).slice(11, 16)}Z] ⛔ cart parked\n  why:  a decision is open\n  next: rule on it\n`,
  )
  return {
    base,
    config,
    proj,
    sess,
    fleet,
    opts: { configDir: config, now: NOW, since: 0, temp: [] },
    // what a Monitor over these records is made with: a database beside them, and a port of its own
    options: { path: join(base, 'monitor.db'), configDir: config, port: 0, temp: [], say: () => {} },
  }
}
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
  const { fleets } = ownersOf(db)
  fleets.derive('p1', T0 + 100 * MIN)
  fleets.link('p1')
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
    sockets = new SocketHub(db, states ?? {}, { limit: 3 })
  sockets.start()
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
      sockets.stop()
      server.close()
      server.closeAllConnections?.()
    },
  }
}
