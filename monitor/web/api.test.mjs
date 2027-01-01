import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { derive, link } from '../fleets/fleet.mjs'
import { Projects } from '../projects/index.mjs'
import { exportTo, importFrom, status } from '../cli.mjs'
import { Dashboards } from '../dashboards/dashboards.mjs'
import * as V from '../reports/views.mjs'
import { ROUTES } from './routes.mjs'
import { T0, MIN, seeded, served, viz } from '../testing.mjs'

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
    const spend = (await s.get('/api/datasets')).body.find((d) => d.id === 'spend')
    assert.ok(spend.charts.some((c) => c.view === 'bars' && c.config.measure === 'spend'))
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
  derive(db, new Projects(db), 'p1')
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
test('a copy is exported whole, imported on another machine, and never written over a database that has data unless told', () => {
  const dir = mkdtempSync(join(tmpdir(), 'monitor-m-')),
    here = seeded(join(dir, 'here.db')),
    file = join(dir, 'out', 'copy.db')
  new Dashboards(here).create({ title: 'Mine', tree: { m: viz('fleet-run') } })
  exportTo(here, file)
  assert.ok(existsSync(file))
  assert.throws(() => exportTo(here, file), /already there/)
  const there = join(dir, 'there', 'builder', 'monitor.db'),
    got = importFrom(file, there)
  assert.deepEqual(got.rows, status(here).rows)
  assert.throws(() => importFrom(file, there), /already has data/)
  importFrom(file, there, { replace: true })
  const db = new Store(there)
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
  derive(db, new Projects(db), 'p2', T0 + 300 * MIN)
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

test("a project's views say when they were made", async () => {
  const m = await served()
  try {
    for (const name of ['fleet', 'activity', 'spend']) {
      const before = Date.now(),
        { body } = await m.get(`/api/view/${name}?project=p1`),
        made = Date.parse(body.exported)
      assert.ok(made >= before && made <= Date.now(), `${name}: ${body.exported}`)
    }
  } finally {
    m.close()
  }
})
