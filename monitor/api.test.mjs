import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { connect } from 'node:net'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { open } from './store.mjs'
import { api } from './api.mjs'
import { live, accept } from './live.mjs'
import { derive, link } from './collect/fleet.mjs'
import { exportTo, importFrom, status } from './cli.mjs'
import * as D from './repo/dashboards.mjs'
import * as V from './feeds/views.mjs'
import { listed } from './approval.mjs'
import { misfits } from './misfits.mjs'
import { ROUTES } from './routes.mjs'

const T0 = Date.parse('2026-12-01T10:00:00.000Z'),
  MIN = 60000
/**
 * a database with one project: a landed feature with two runs, a fleet session with an agent, its calls and its cost
 */
function seeded(path = ':memory:') {
  const db = open(path)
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
  derive(db, 'p1', T0 + 100 * MIN)
  link(db, 'p1')
  return db
}
/** the API and the socket on a port of their own; get(path), send(method, path, body) */
async function served(db = seeded()) {
  const handle = api(db, {
      vizzes: [
        {
          id: '16-run',
          title: 'Fleet run',
          options: [{ key: 'rows', type: 'choice', values: ['auto', '4'], default: 'auto' }],
        },
      ],
    }),
    sockets = live(db, { limit: 3 })
  const server = createServer(async (req, res) => {
    if ((await handle(req, res, new URL(req.url, 'http://x'))) === false) res.writeHead(404).end()
  })
  server.on('upgrade', (req, s) => sockets.upgrade(req, s))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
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
    port: server.address().port,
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

test('projects, work, fleet runs, activity, spend and estimates are read from the tables', async () => {
  const s = await served()
  try {
    const projects = (await s.get('/api/projects')).body
    assert.deepEqual(
      projects.map((p) => [p.name, p.fleet_runs, p.features]),
      [
        ['shop', 1, 1],
        ['blog', 0, 0],
      ],
    )
    const runs = (await s.get('/api/fleet-runs?project=shop')).body
    assert.deepEqual(
      runs.map((r) => [r.a, r.b, r.feats, r.open, r.conf]),
      [[T0 + 5 * MIN, T0 + 50 * MIN, ['cart'], false, 'inferred']],
    )
    const run = (await s.get(`/api/fleet-runs/${encodeURIComponent(runs[0].id)}`)).body
    assert.deepEqual(
      run.features.map((f) => [f.name, f.runs.map((r) => [r.lane, r.stage, r.dispatches.length])]),
      [
        [
          'cart',
          [
            ['build', 'build', 1],
            ['walk', 'walk', 0],
          ],
        ],
      ],
    )
    assert.equal(run.stops[0].why, 'a decision is open')
    const agents = (await s.get(`/api/fleet-runs/${encodeURIComponent(runs[0].id)}/agents`)).body
    assert.deepEqual(
      agents.map((a) => [a.role, a.calls_at.length]),
      [
        ['orchestrator', 2],
        ['implement', 1],
      ],
    )
    const work = (await s.get(`/api/work?from=${T0}&to=${T0 + 3 * MIN}`)).body
    assert.deepEqual([work.fleet_runs.length, work.agents.map((a) => a.id)], [0, ['aaaa0000-1']])
    assert.deepEqual(
      (await s.get(`/api/work?from=${T0}&to=${T0 + 60 * MIN}&kind=agent`)).body.agents.map((a) => a.role),
      ['implement'],
    )
    const act = (await s.get(`/api/activity?from=${T0}&to=${T0 + 30 * MIN}&bin=${30 * MIN}`)).body
    assert.equal(
      act.cells.reduce((n, c) => n + c.n, 0),
      3,
    )
    assert.equal(
      (await s.get('/api/spend?project=p1')).body.cells.filter((v, i) => i % 4 === 3).reduce((n, v) => n + v, 0),
      3,
    )
    assert.deepEqual((await s.get('/api/estimates?project=p1')).body.stages, { build: 25 * MIN, walk: 15 * MIN })
    assert.equal((await s.get('/api/vizzes')).body[0].options[0].key, 'rows')
  } finally {
    s.close()
  }
})

test('what cannot be answered says so: 404 for what is not there, 400 for what makes no sense, 405 for a write to what is read', async () => {
  const s = await served()
  try {
    assert.equal((await s.get('/api/fleet-runs/nope')).status, 404)
    assert.equal((await s.get('/api/view/fleet?project=nope')).status, 404)
    assert.equal((await s.get('/api/nothing')).status, 404)
    assert.equal((await s.get(`/api/work?from=${T0}&to=${T0 - 1}`)).status, 400)
    assert.equal((await s.get('/api/work?from=soon')).status, 400)
    assert.equal((await s.get('/api/changes')).status, 400)
    assert.equal((await s.get(`/api/work?kind=robot`)).status, 400)
    assert.equal((await s.send('POST', '/api/projects', {})).status, 405)
    assert.equal((await s.send('DELETE', '/api/view/work')).status, 405)
  } finally {
    s.close()
  }
})

test('the views are given the shapes they draw from', async () => {
  const s = await served()
  try {
    const work = (await s.get('/api/view/work?days=100000')).body
    assert.deepEqual(work.projects.sort(), ['blog', 'shop'])
    assert.equal(work.bin, 30000)
    const mine = work.units.find((u) => u.k === 'agent')
    assert.deepEqual(
      { ...mine, p: work.projects[mine.p] },
      {
        id: 'ffff0000-1/agent-b1',
        p: 'shop',
        k: 'agent',
        role: 'implement',
        what: 'Task 2: the basket',
        feature: 'cart',
        title: null,
        model: 'haiku-5-5',
        a: T0 + 11 * MIN,
        b: T0 + 12 * MIN,
        n: 2,
        bins: [0, 1, 2, 1],
      },
    )
    // a run of its own has no role in the list: only the agents it sent out do
    assert.equal(work.units.find((u) => u.k === 'run').role, null)
    assert.deepEqual(
      work.fleets.map((f) => [work.projects[f.p], f.a, f.b, f.feats]),
      [['shop', T0 + 5 * MIN, T0 + 50 * MIN, ['cart']]],
    )
    assert.equal(work.ids[work.projects.indexOf('shop')], 'p1')
    const fleet = (await s.get('/api/view/fleet?project=p1')).body,
      f = fleet.sessions[0].features[0]
    assert.deepEqual(
      [fleet.project, fleet.id, fleet.sessions.length, fleet.default, fleet.skipped],
      ['shop', 'p1', 1, 0, 0],
    )
    assert.deepEqual(
      [f.name, f.a, f.b, f.size, f.cost, f.fix, f.parks, f.tests, f.walk, f.open],
      ['cart', T0 + 5 * MIN, T0 + 60 * MIN, { tasks: 3 }, 3, 1, 1, 4, ['pass'], undefined],
    )
    assert.deepEqual(
      f.runs.map((r) => [r.n, r.lane, r.a, r.b, r.turns, r.cost, r.disp]),
      [
        [
          1,
          'build',
          T0 + 5 * MIN,
          T0 + 30 * MIN,
          9,
          3,
          [{ k: 'implement', t: 'T2', ms: 60000, m: 'haiku-5-5', d: 'Task 2', u: 2, x: 0 }],
        ],
        [1, 'walk', T0 + 35 * MIN, T0 + 50 * MIN, null, 0, []],
      ],
    )
    const act = (await s.get('/api/view/activity?project=shop')).body
    assert.deepEqual(act.bands, ['read', 'edit', 'shell', 'tests', 'dispatch', 'think'])
    assert.deepEqual(
      act.sessions[0].map((a) => [a.id, a.parent, a.role, a.what, a.feature, a.lane, a.ev]),
      [
        ['ffff0000', null, 'orchestrator', 'build run #1', 'cart', 'build', [0, 4, 120, 600, 0, 0]],
        ['b1', 'ffff0000', 'implement', 'implement · T2', 'cart', 'build', [0, 1, 1.5]],
      ],
    )
    assert.deepEqual(
      act.stops.map((x) => [x.feature, x.status]),
      [['cart', 'parked']],
    )
    const spend = (await s.get('/api/view/spend?project=p1')).body
    assert.deepEqual(
      [spend.sessions, spend.unpriced, spend.step, spend.models, spend.agents.implement],
      [1, 0, 600000, ['sonnet-5-6'], 1],
    )
    assert.deepEqual(spend.runs.sort(), ['cart', 'build', 1, 0, 1, 'cart', 'build', 1, 2, 2].sort())
    // with no project named: the one whose fleet ran last
    assert.equal((await s.get('/api/view/fleet')).body.project, 'shop')
  } finally {
    s.close()
  }
})

test('a feature in flight is given as open, its run ending now, with the progress readings on record', async () => {
  const db = seeded()
  db.put('feature', {
    id: 'p1/search',
    project_id: 'p1',
    name: 'search',
    open: true,
    status: 'building',
    pct: 32,
    label: 'build 3/9',
  })
  db.put('run', {
    id: 'p1/search#build#1',
    feature_id: 'p1/search',
    project_id: 'p1',
    n: 1,
    lane: 'build',
    stage: 'build',
    a: Date.now() - 5 * MIN,
    b: null,
    open: true,
  })
  db.run(
    "insert into progress (feature_id, at, pct, label) values ('p1/search', ?, 27, 'build 2/9'), ('p1/search', ?, 32, 'build 3/9')",
    Date.now() - 4 * MIN,
    Date.now() - MIN,
  )
  derive(db, 'p1')
  const s = await served(db)
  try {
    const fleet = (await s.get('/api/view/fleet?project=p1')).body,
      ses = fleet.sessions.at(-1),
      f = ses.features[0]
    assert.deepEqual(
      [ses.open, f.open, f.status, f.progress, f.readings.map((r) => r[1])],
      [true, true, 'building', { pct: 32, label: 'build 3/9' }, [27, 32]],
    )
    assert.ok(f.runs[0].open && Math.abs(f.runs[0].b - Date.now()) < 5000)
    assert.ok((await s.get('/api/view/work?days=1')).body.fleets.at(-1).open)
  } finally {
    s.close()
  }
})

test('a session over time: its stretches, the agents it sent, calls by kind per minute, spend', () => {
  const db = seeded()
  const v = V.sessionView(db, ['ffff0000-1'])
  assert.equal(v.a, T0 + 10 * MIN)
  assert.deepEqual(
    v.parts.map((p) => [p.a, p.b, p.stretches.length]),
    [[0, 10, 1]],
  )
  assert.deepEqual(
    v.agents.map((a) => [a.role, a.task, a.what]),
    [['implement', 'T2', 'Task 2: the basket']],
  )
  assert.deepEqual(v.bands.own, { agents: [0, 1], read: [10, 1] })
  assert.deepEqual(Object.keys(v.bands.sent), ['edit'])
  assert.equal(
    v.spend.filter((_, i) => i % 2).reduce((a, x) => a + x, 0),
    3,
  )
  assert.equal(V.sessionView(db, ['nope']), null)
  assert.equal(
    V.workView(db, { now: T0 + 60 * MIN }).units.every((u) => typeof u.id === 'string'),
    true,
  )
})

test('dashboards: a ready-made one is planted whole on a blank dashboard, by its id', async () => {
  const ready = {
    id: 'watch',
    title: 'Fleet watch',
    layout: {
      split: 'row',
      sizes: [0, 100],
      parts: [
        { m: '21-worklist', params: { limit: '30d' }, title: 'Work', fixed: 320 },
        { m: '18-timeline', params: { span: '30d', controls: 'none' }, bar: 'none' },
      ],
    },
  }
  const db = seeded(),
    handle = api(db, { presets: [ready] })
  const server = createServer((req, res) => handle(req, res, new URL(req.url, 'http://x'))).listen(0)
  const at = `http://127.0.0.1:${server.address().port}`,
    send = async (m, p, b) => {
      const r = await fetch(at + p, {
        method: m,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(b),
      })
      return { status: r.status, body: await r.json() }
    }
  try {
    const made = (await send('POST', '/api/dashboards', { blank: true })).body
    assert.deepEqual(made.layout, {})
    assert.equal((await send('PATCH', `/api/dashboards/${made.id}`, { preset: 'nope', rev: made.rev })).status, 404)
    // a tree of the caller's own is not taken: only a ready-made one, by its id
    await send('PATCH', `/api/dashboards/${made.id}`, { tree: ready.layout, rev: made.rev })
    assert.deepEqual(D.get(db, made.id).panels, {})
    const rev = D.get(db, made.id).rev
    assert.equal((await send('PATCH', `/api/dashboards/${made.id}`, { preset: 'watch', rev })).status, 200)
    const d = D.get(db, made.id),
      panels = Object.values(d.panels)
    assert.equal(d.title, 'Fleet watch')
    assert.deepEqual(panels.map((p) => p.viz).sort(), ['18-timeline', '21-worklist'])
    assert.deepEqual(
      d.layout.parts.map((p) => typeof p.panel),
      ['string', 'string'],
    )
    const work = panels.find((p) => p.viz === '21-worklist')
    assert.deepEqual([work.title, work.fixed, work.bar, work.config], ['Work', 320, 'top', { limit: '30d' }])
    assert.equal(panels.find((p) => p.viz === '18-timeline').bar, 'none')
  } finally {
    server.close()
    db.close?.()
  }
})

test('dashboards: made, copied, changed with a revision, and the last one is kept', async () => {
  const s = await served()
  try {
    const tree = {
      split: 'row',
      sizes: [30, 70],
      parts: [
        {
          m: '21-worklist',
          params: { limit: '30d' },
          title: 'Work',
          fixed: 320,
          bar: 'bottom',
          memory: { kinds: ['fleet'] },
        },
        { m: '16-run', params: { rows: 'auto' }, picks: { range: '3 h' } },
      ],
    }
    const made = (await s.send('POST', '/api/dashboards', { title: 'Watch', layout: tree })).body
    assert.deepEqual(
      [made.title, made.rev, made.layout.sizes, Object.keys(made.panels).length],
      ['Watch', 1, [30, 70], 2],
    )
    const [a, b] = made.layout.parts.map((p) => made.panels[p.panel])
    assert.deepEqual(
      [a.viz, a.config, a.title, a.fixed, a.bar, a.memory, b.viz, b.picks],
      ['21-worklist', { limit: '30d' }, 'Work', 320, 'bottom', { kinds: ['fleet'] }, '16-run', { range: '3 h' }],
    )
    // the Live button is there unless it is hidden, and a copy keeps it hidden
    assert.deepEqual([a.live, b.live], [true, true])
    assert.equal((await s.send('PATCH', `/api/panels/${a.id}`, { live: 0 })).body.live, false)
    const twin = (await s.send('POST', '/api/dashboards', { from: made.id })).body
    assert.deepEqual(
      Object.values(twin.panels)
        .map((p) => [p.viz, p.live])
        .sort(),
      [
        ['16-run', true],
        ['21-worklist', false],
      ],
    )
    await s.send('DELETE', `/api/dashboards/${twin.id}`)
    // a write made from the revision the page saw goes in; one made from an older revision is turned away
    const ok = await s.send('PATCH', `/api/dashboards/${made.id}`, {
      rev: made.rev,
      layout: { ...made.layout, sizes: [40, 60] },
      by: 'tab-1',
    })
    assert.deepEqual([ok.status, ok.body.rev], [200, 2])
    assert.equal((await s.send('PATCH', `/api/dashboards/${made.id}`, { rev: made.rev, title: 'Old' })).status, 409)
    assert.deepEqual((await s.get(`/api/dashboards/${made.id}`)).body.layout.sizes, [40, 60])
    // a line held to another line of the layout is kept with the layout; anything else given as a tie is dropped
    const laid = async () => (await s.get(`/api/dashboards/${made.id}`)).body
    assert.equal(
      (
        await s.send('PATCH', `/api/dashboards/${made.id}`, {
          rev: 2,
          layout: { ...(await laid()).layout, ties: ['1.0:2'] },
        })
      ).status,
      200,
    )
    assert.deepEqual((await laid()).layout.ties, ['1.0:2'])
    assert.equal(
      (
        await s.send('PATCH', `/api/dashboards/${made.id}`, {
          rev: 3,
          layout: { ...(await laid()).layout, ties: ['somewhere else'] },
        })
      ).status,
      200,
    )
    assert.equal('ties' in (await laid()).layout, false)
    // a panel: its viz and options, and pinning it to a project
    const p = (
      await s.send('PATCH', `/api/panels/${b.id}`, { viz: '17-tunnel', config: { p: '3h' }, pin: 'p2', by: 'tab-1' })
    ).body
    assert.deepEqual([p.viz, p.config, p.pin, p.picks], ['17-tunnel', { p: '3h' }, 'p2', { range: '3 h' }])
    assert.equal((await s.send('PATCH', `/api/panels/${b.id}`, { viz: '../etc' })).status, 400)
    assert.equal((await s.send('PATCH', '/api/panels/none', { title: 'x' })).status, 404)
    // a copy has panels of its own
    const copy = (await s.send('POST', '/api/dashboards', { from: made.id })).body
    assert.equal(copy.title, 'Watch copy')
    assert.equal(Object.keys(copy.panels).length, 2)
    assert.ok(!Object.keys(copy.panels).some((k) => k in made.panels))
    assert.equal(copy.panels[copy.layout.parts[1].panel].pin, 'p2')
    assert.deepEqual(
      (await s.get('/api/dashboards')).body.map((d) => d.title),
      ['Watch', 'Watch copy'],
    )
    // the tabs are put in another order, and stay in it; an id that is no dashboard's is passed over
    assert.deepEqual(
      (await s.send('PATCH', '/api/dashboards', { order: [copy.id, 'none', made.id] })).body.map((d) => d.title),
      ['Watch copy', 'Watch'],
    )
    assert.deepEqual(
      (await s.get('/api/dashboards')).body.map((d) => d.title),
      ['Watch copy', 'Watch'],
    )
    assert.equal((await s.send('PATCH', '/api/dashboards', { order: 'x' })).status, 400)
    await s.send('PATCH', '/api/dashboards', { order: [made.id] })
    assert.deepEqual(
      (await s.get('/api/dashboards')).body.map((d) => d.title),
      ['Watch', 'Watch copy'],
    )
    assert.equal((await s.send('DELETE', `/api/dashboards/${copy.id}`)).status, 200)
    assert.equal(s.db.get('select count(*) n from panel').n, 2)
    assert.equal((await s.send('DELETE', `/api/dashboards/${made.id}`)).status, 409) // the last one
    assert.equal((await s.send('POST', '/api/dashboards', { from: 'none' })).status, 404)
  } finally {
    s.close()
  }
})

test('a setting that does not fit is refused when it is new, and is no bar to any other change when it is not', async () => {
  const said = [],
    views = await listed(),
    db = open(':memory:'),
    handle = api(db, {
      vizzes: views,
      misfit: misfits(
        () => views,
        (t) => said.push(t),
      ),
    })
  const server = createServer((req, res) => handle(req, res, new URL(req.url, 'http://x')))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const here = `http://127.0.0.1:${server.address().port}`
  const send = async (method, path, body) => {
    const r = await fetch(here + path, {
      method,
      headers: { 'content-type': 'application/json', origin: here },
      body: JSON.stringify(body),
    })
    return { status: r.status, body: await r.json() }
  }
  try {
    const bad = { period: 'soon', by: 'model' },
      made = await send('POST', '/api/dashboards', { title: 'Old', layout: { m: '28-tokens', params: bad } })
    assert.equal(made.status, 201)
    assert.equal(said.length, 1) // a whole dashboard is never refused: it is written down
    const at = `/api/panels/${Object.keys(made.body.panels)[0]}`,
      patch = (b) => send('PATCH', at, b),
      keys = (r) => [r.status, r.body.fields?.map((f) => f.key)]
    const named = await patch({ title: 'New', config: bad })
    assert.deepEqual([named.status, named.body.title, named.body.config], [200, 'New', bad])
    assert.deepEqual(keys(await patch({ config: { ...bad, by: 'nothing' } })), [400, ['by']])
    assert.deepEqual(keys(await patch({ config: { ...bad, period: 'later' } })), [400, ['period']])
    assert.deepEqual(keys(await patch({ config: { period: ['7'] } })), [400, ['period']])
    // a key it does not know is kept
    assert.equal((await patch({ config: { period: '7', elsewhere: 'x' } })).status, 200)
    // asked only when it is set against a target
    assert.deepEqual(keys(await patch({ config: { period: '7', target: 'a lot' } })), [200, undefined])
    // and that one was there
    assert.deepEqual(keys(await patch({ config: { period: '7', base: 'target', target: 'a lot' } })), [200, undefined])
    assert.deepEqual(keys(await patch({ config: { period: '7', base: 'target', target: 'very many' } })), [
      400,
      ['target'],
    ])
    // by the view it will have
    assert.deepEqual(keys(await patch({ viz: '18-timeline', config: { span: 'long' } })), [400, ['span']])
    assert.equal((await patch({ picks: { period: 'soon' }, memory: { a: 1 } })).status, 200)
    assert.deepEqual(
      keys(await send('POST', '/api/presets', { viz: '28-tokens', name: 'One', config: { by: 'nothing' } })),
      [400, ['by']],
    )
    const one = await send('POST', '/api/presets', { viz: '28-tokens', name: 'One', config: { by: 'model' } })
    assert.equal(one.status, 201)
    assert.deepEqual(keys(await send('PATCH', `/api/presets/${one.body.id}`, { config: { by: 'nothing' } })), [
      400,
      ['by'],
    ])
    assert.equal((await send('PATCH', `/api/presets/${one.body.id}`, { name: 'Two' })).status, 200)
  } finally {
    server.close()
    db.close()
  }
})
test('every route says what it is, once, and is found by its path', () => {
  assert.equal(new Set(ROUTES.map((r) => `${r.method} ${r.path}`)).size, ROUTES.length)
  for (const r of ROUTES)
    assert.ok(
      r.path.startsWith('/api/') &&
        r.about &&
        typeof r.run === 'function' &&
        ['GET', 'POST', 'PATCH', 'DELETE'].includes(r.method),
      r.path,
    )
})
test('only an approved view can be given to a panel; the one it already has stays', async () => {
  const said = [],
    views = await listed()
  const db = open(':memory:'),
    handle = api(db, {
      allowed: (v) => v === 'empty' || v === '16-run',
      misfit: misfits(
        () => views,
        (t) => said.push(t),
      ),
    })
  const server = createServer((req, res) => handle(req, res, new URL(req.url, 'http://x')))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const send = async (method, path, body) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { status: r.status, body: await r.json() }
  }
  try {
    const old = D.create(db, { title: 'Old', tree: { m: '18-timeline', params: {} } }),
      pid = Object.keys(old.panels)[0]
    const kept = await send('PATCH', `/api/panels/${pid}`, { viz: '18-timeline', config: { span: '6h' } })
    assert.deepEqual([kept.status, kept.body.config, said], [200, { span: '6h' }, []])
    // it does not fit, and is not saved
    const odd = await send('PATCH', `/api/panels/${pid}`, { config: { span: 'long' } })
    assert.deepEqual([odd.status, odd.body.fields.map((f) => f.key), said.length], [400, ['span'], 0])
    assert.deepEqual(D.panel(db, pid).config, { span: '6h' })
    assert.equal((await send('PATCH', `/api/panels/${pid}`, { viz: '26-focus' })).status, 400)
    assert.equal((await send('PATCH', `/api/panels/${pid}`, { viz: '16-run' })).status, 200)
    assert.equal((await send('PATCH', `/api/panels/${pid}`, { viz: '18-timeline' })).status, 400)
    assert.equal(
      (await send('POST', '/api/dashboards', { layout: { split: 'row', parts: [{ m: '16-run' }, { m: '26-focus' }] } }))
        .status,
      400,
    )
    assert.equal(
      (await send('POST', '/api/dashboards', { layout: { split: 'row', parts: [{ m: '16-run' }, { m: 'empty' }] } }))
        .status,
      201,
    )
  } finally {
    server.close()
    db.close()
  }
})
test('a dashboard added blank has no layout until one is designed; each panel of that layout starts empty', async () => {
  const s = await served()
  try {
    const made = (await s.send('POST', '/api/dashboards', { title: 'New dashboard', blank: true })).body
    assert.deepEqual([made.layout, made.panels, made.rev], [{}, {}, 1])
    // the layout the designer hands over: leaves with no panel yet
    const drawn = {
      split: 'row',
      sizes: [0, 75],
      parts: [{ fixed: 320 }, { split: 'col', sizes: [80, 20], parts: [{}, {}] }],
    } // the first held to 320 px
    assert.equal((await s.send('PATCH', `/api/dashboards/${made.id}`, { rev: made.rev, layout: drawn })).status, 200)
    const now = (await s.send('GET', `/api/dashboards/${made.id}`)).body
    assert.deepEqual(
      [now.layout.split, now.layout.sizes, now.layout.parts[1].sizes, now.panels[now.layout.parts[0].panel].fixed],
      ['row', [0, 75], [80, 20], 320],
    )
    const ids = [now.layout.parts[0].panel, ...now.layout.parts[1].parts.map((p) => p.panel)]
    assert.equal(new Set(ids).size, 3)
    assert.deepEqual(
      ids.map((id) => now.panels[id].viz),
      ['empty', 'empty', 'empty'],
    )
    // one panel alone is a layout too; and a layout written again keeps the panels it has
    const one = (await s.send('POST', '/api/dashboards', { blank: true })).body
    await s.send('PATCH', `/api/dashboards/${one.id}`, { rev: one.rev, layout: {} })
    assert.equal(Object.keys((await s.send('GET', `/api/dashboards/${one.id}`)).body.panels).length, 1)
    await s.send('PATCH', `/api/dashboards/${made.id}`, { layout: { ...now.layout, sizes: [30, 70] } })
    assert.deepEqual(
      Object.keys((await s.send('GET', `/api/dashboards/${made.id}`)).body.panels).sort(),
      [...ids].sort(),
    )
    // the layout edited again: one panel joined away, one cut in two, one freed from its fixed size — a panel still
    // there keeps its view, and the one the layout no longer holds is gone
    await s.send('PATCH', `/api/panels/${ids[1]}`, { viz: '16-run' })
    const again = {
      split: 'row',
      sizes: [30, 70],
      parts: [
        { panel: ids[0], fixed: null },
        { split: 'col', sizes: [50, 50], parts: [{ panel: ids[1] }, {}] },
      ],
    }
    assert.equal((await s.send('PATCH', `/api/dashboards/${made.id}`, { layout: again })).status, 200)
    const last = (await s.send('GET', `/api/dashboards/${made.id}`)).body
    assert.deepEqual(
      [
        Object.keys(last.panels).length,
        ids[2] in last.panels,
        last.panels[ids[0]].fixed,
        last.panels[ids[1]].viz,
        last.panels[last.layout.parts[1].parts[1].panel].viz,
      ],
      [3, false, null, '16-run', 'empty'],
    )
  } finally {
    await s.close()
  }
})
test('the first dashboard is the one this machine had, and only when there is none', () => {
  const db = open(':memory:')
  const first = D.ensureFirst(db, {
    kept: { layout: { m: '16-run', params: {}, picks: { a: 'b' } } },
    start: { m: '02-river' },
  })
  assert.deepEqual(
    [first.title, Object.values(first.panels)[0].viz, Object.values(first.panels)[0].picks],
    ['Fleet watch', '16-run', { a: 'b' }],
  )
  assert.equal(D.ensureFirst(db, { start: { m: '02-river' } }), null)
  assert.equal(db.get('select count(*) n from dashboard').n, 1)
})

// ── the socket ─────────────────────────────────────────────────────────────────────────────────────────────────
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

// ── moving machines ────────────────────────────────────────────────────────────────────────────────────────────
test('a copy is exported whole, imported on another machine, and never written over a database that has data unless told', () => {
  const dir = mkdtempSync(join(tmpdir(), 'monitor-m-')),
    here = seeded(join(dir, 'here.db')),
    file = join(dir, 'out', 'copy.db')
  D.create(here, { title: 'Mine', tree: { m: '16-run' } })
  exportTo(here, file)
  assert.ok(existsSync(file))
  assert.throws(() => exportTo(here, file), /already there/)
  const there = join(dir, 'there', 'builder', 'monitor.db'),
    got = importFrom(file, there)
  assert.deepEqual(got.rows, status(here).rows)
  assert.throws(() => importFrom(file, there), /already has data/)
  importFrom(file, there, { replace: true })
  const db = open(there)
  assert.equal(db.get('select title from dashboard').title, 'Mine')
  assert.equal(db.get("select count(*) n from run where project_id = 'p1'").n, 2)
  assert.throws(() => importFrom(join(dir, 'nope.db'), there), /no file/)
})

test('every project together: one answer, names told apart, what is estimated said apart', async () => {
  const db = seeded(),
    step = Math.floor((T0 + 200 * MIN) / 600000)
  db.put('feature', {
    id: 'p2/cart',
    project_id: 'p2',
    name: 'cart',
    open: false,
    status: 'landed',
    landed_at: T0 + 230 * MIN,
  })
  db.put('run', {
    id: 'p2/cart#build#1',
    feature_id: 'p2/cart',
    project_id: 'p2',
    n: 1,
    lane: 'build',
    stage: 'build',
    a: T0 + 200 * MIN,
    b: T0 + 225 * MIN,
  })
  db.put('agent', {
    id: 'eeee0000-1',
    project_id: 'p2',
    feature: 'cart',
    kind: 'run',
    role: 'orchestrator',
    model: 'sonnet-5-6',
    a: T0 + 201 * MIN,
    b: T0 + 220 * MIN,
    calls: 1,
    fleet: true,
    named: 'cart',
    priced: 2,
  })
  db.put('agent', {
    id: 'dddd0000-1',
    project_id: 'p2',
    kind: 'run',
    model: 'sonnet-5-6',
    a: T0 + 201 * MIN,
    b: T0 + 202 * MIN,
    calls: 1,
    priced: 1,
  }) // a headless run that is no fleet's
  db.run(
    "insert into spend (agent_id, step, role, model, usd) values ('eeee0000-1', ?, 'orchestrator', 'sonnet-5-6', 4), ('dddd0000-1', ?, 'orchestrator', 'sonnet-5-6', 0.5)",
    step,
    step,
  )
  derive(db, 'p2', T0 + 300 * MIN)
  link(db, 'p2')
  const s = await served(db)
  try {
    const all = (kind) => s.get(`/api/view/${kind}?project=*`).then((r) => r.body),
      [fleet, act, spend] = await Promise.all(['fleet', 'activity', 'spend'].map(all))
    assert.equal(fleet.project, 'all projects')
    assert.deepEqual(
      fleet.sessions.flatMap((x) => x.features.map((f) => [f.name, f.project])),
      [
        ['cart · shop', 'p1'],
        ['cart · blog', 'p2'],
      ],
    )
    assert.deepEqual(
      Object.keys(act.sessions).map((k) => act.sessions[k][0].feature),
      ['cart · shop', 'cart · blog'],
    )
    assert.deepEqual(
      act.stops.map((x) => x.feature),
      ['cart · shop'],
    )
    const usd = (l) => l.filter((_, k) => k % 4 === 3).reduce((n, v) => n + v, 0)
    assert.deepEqual(
      [usd(spend.cells), usd(spend.guess), spend.sessions, spend.guessed, spend.agents.other],
      [7.5, 4, 3, 1, 1],
    )
    assert.ok(spend.runs.includes('cart · blog') && spend.runs.includes('cart · shop'))
    const one = (await s.get('/api/view/spend?project=p2')).body // one project: its fleet's alone, by its own names
    assert.deepEqual([usd(one.cells), one.runs[0]], [4, 'cart'])
  } finally {
    s.close()
  }
})

test('presets: made, changed and deleted by a page of this monitor; a panel is not touched by it', async () => {
  const s = await served(),
    origin = `http://127.0.0.1:${s.port}`
  const send = async (method, path, body, from = origin) => {
    const r = await fetch(origin + path, {
      method,
      headers: { 'content-type': 'application/json', origin: from },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { status: r.status, body: await r.json() }
  }
  try {
    assert.deepEqual((await s.get('/api/presets?viz=16-run')).body, [])
    const one = {
      viz: '16-run',
      name: '  Four   rows ',
      config: { rows: 4 },
      look: { bar: 'bottom', live: false, other: 1 },
      memory: { a: [1] },
    }
    assert.equal((await send('POST', '/api/presets', one, 'http://elsewhere.test')).status, 403)
    const made = await send('POST', '/api/presets', one),
      { id } = made.body
    assert.equal(made.status, 201)
    assert.deepEqual(made.body, {
      id,
      viz: '16-run',
      name: 'Four rows',
      config: { rows: '4' },
      look: { bar: 'bottom', live: false },
      memory: { a: [1] },
    })
    for (const [bad, why] of [
      [{ ...one, name: 'four ROWS' }, /already/],
      [{ ...one, name: ' ' }, /name/],
      [{ ...one, viz: 'none' }, /view/],
      [{ ...one, name: 'x', config: [] }, /config/],
    ]) {
      const r = await send('POST', '/api/presets', bad)
      assert.equal(r.status, 400)
      assert.match(r.body.error, why)
    }
    assert.deepEqual((await send('PATCH', `/api/presets/${id}`, { name: 'FOUR rows', memory: null })).body, {
      ...made.body,
      name: 'FOUR rows',
      memory: null,
    })
    assert.deepEqual((await s.get('/api/presets?viz=other')).body, [])
    assert.equal((await s.get('/api/presets?viz=16-run')).body.length, 1)
    assert.equal((await send('DELETE', `/api/presets/${id}`)).status, 200)
    assert.equal((await send('DELETE', `/api/presets/${id}`)).status, 404)
    assert.equal((await send('PATCH', `/api/presets/${id}`, { name: 'x' })).status, 404)
  } finally {
    s.close()
  }
})
