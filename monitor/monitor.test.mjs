import test from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  appendFileSync,
  renameSync,
  rmSync,
  realpathSync,
  utimesSync,
} from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from './core/store.mjs'
import { Monitor, pass, tidy, readersOf } from './monitor.mjs'
import { ownersOf } from './web/owners.mjs'
import { T0, NOW, at, line, done, machine } from './testing.mjs'
import { stages, sizeOf } from './fleets/fleet.mjs'
import { problemsView } from './core/problems.mjs'
import { workView } from './reports/views.mjs'

/** one set of owners for each store, as the monitor has */
const made = new WeakMap(),
  owners = (db) => made.get(db) ?? made.set(db, ownersOf(db)).get(db)
/** and what reads the transcripts, which keeps how far it followed each from one pass to the next */
const following = new WeakMap()
const passOver = (db, opts) => {
  const readers = readersOf(owners(db), opts),
    transcripts = following.get(db) ?? following.set(db, readers.transcripts).get(db)
  return pass(owners(db), { ...readers, transcripts }, opts)
}
/** a monitor that is never started, over a database in memory, for one pass at a time */
const monitorOf = (m) => new Monitor({ ...m.options, path: ':memory:' })

const flying = (m, f) => writeFileSync(join(m.proj, '.builder', 'fleet', 'fleet.json'), JSON.stringify({ features: f }))

test('a pass reads sessions, agents, fleet records and spend into rows', () => {
  const m = machine(),
    monitor = monitorOf(m),
    db = monitor.store,
    r = monitor.pass(NOW)
  assert.equal(r.read, 2)
  assert.equal(r.fleets, 1)
  const proj = db.all('select * from project')
  assert.deepEqual(
    proj.map((p) => [p.name, p.identity, p.untimed]),
    [['shop', 'name:shop', 1]],
  )
  const agents = db.all(
    'select id, kind, role, task, what, model, feature, fleet, calls, run_id, parent_id, priced from agent order by a',
  )
  assert.deepEqual(
    agents.map((a) => [a.id, a.kind, a.role, a.fleet]),
    [
      ['aaaa0000-1', 'session', null, 0],
      ['ffff0000-1', 'run', 'orchestrator', 1],
      ['ffff0000-1/agent-b1', 'agent', 'implement', 1],
    ],
  )
  const sub = agents[2]
  assert.deepEqual(
    [sub.task, sub.what, sub.model, sub.feature, sub.parent_id, sub.calls],
    ['T2', 'Task 2: the basket', 'haiku-5-5', 'cart', 'ffff0000-1', 2],
  )
  // the forty-minute gap splits it
  assert.equal(db.get("select count(*) n from stretch where agent_id = 'aaaa0000-1'").n, 2)
  // a fleet transcript's calls are kept one by one, with their kind and how long each ran
  assert.deepEqual(db.all("select at, band, ms from call where agent_id = 'ffff0000-1' order by at"), [
    { at: T0 + 600000, band: 'agents', ms: 120000 },
    { at: T0 + 1200000, band: 'read', ms: 0 },
  ])
  // a session of your own, changed within the day: its calls too (an older one: counts only, until it is opened)
  assert.equal(db.get("select count(*) n from call where agent_id = 'aaaa0000-1'").n, 3)
  // features, runs, what a run sent out, the park
  assert.deepEqual(
    db
      .all('select name, open, status, parks from feature order by name')
      .map((f) => [f.name, f.open, f.status, f.parks]),
    [
      ['cart', 0, 'landed', 1],
      ['old-one', 0, 'landed', 0],
    ],
  )
  assert.deepEqual(db.all('select lane, stage, a, b, open from run order by a'), [
    { lane: 'build', stage: 'build', a: T0 + 300000, b: T0 + 1800000, open: 0 },
    { lane: 'walk', stage: 'walk', a: T0 + 2100000, b: T0 + 3000000, open: 0 },
  ])
  assert.deepEqual(db.all('select kind, task, model from dispatch'), [
    { kind: 'implement', task: 'T2', model: 'haiku-5-5' },
  ])
  assert.deepEqual(db.all('select feature, status, why from stop'), [
    { feature: 'cart', status: 'parked', why: 'a decision is open' },
  ])
  // the two runs are five minutes apart: one fleet run, worked out
  assert.deepEqual(db.all('select a, b, open, feats, conf from fleet_run'), [
    { a: T0 + 300000, b: T0 + 3000000, open: 0, feats: '["cart"]', conf: 'inferred' },
  ])
  // the fleet's transcript is tied to the run it overlaps, and so are the agents it sent out
  assert.ok(agents[1].run_id.endsWith('/cart#build#1'))
  assert.equal(sub.run_id, agents[1].run_id)
  // the recorded cost is all there, split by kind of agent
  assert.equal(agents[1].priced, 1)
  const spend = db.all('select role, round(sum(usd), 4) usd from spend group by role order by role')
  assert.deepEqual(
    spend.map((s) => s.role),
    ['implement', 'orchestrator'],
  )
  assert.equal(
    spend.reduce((n, s) => n + s.usd, 0),
    3,
  )
})

test('a second pass over the same sources writes nothing', () => {
  const m = machine(),
    monitor = monitorOf(m)
  monitor.pass(NOW)
  const r = monitor.pass(NOW)
  assert.deepEqual([r.read, r.changes], [0, 0])
})

test('only what grew is read again', () => {
  const m = machine(),
    monitor = monitorOf(m),
    db = monitor.store
  monitor.pass(NOW)
  appendFileSync(join(m.sess, 'aaaa0000-1.jsonl'), line(41, m.proj, 'Read'))
  const r = monitor.pass(NOW)
  assert.equal(r.read, 1)
  assert.equal(r.changes, 1)
  assert.equal(db.get("select calls from agent where id = 'aaaa0000-1'").calls, 4)
})

test('a source that is gone removes nothing', () => {
  const m = machine(),
    monitor = monitorOf(m),
    db = monitor.store
  monitor.pass(NOW)
  const count = () =>
    db.get(
      'select (select count(*) from agent) a, (select count(*) from feature) f, (select count(*) from run) r, (select count(*) from call) c, (select count(*) from fleet_run) fr',
    )
  const before = count()
  rmSync(m.config, { recursive: true })
  rmSync(m.proj, { recursive: true })
  const r = monitor.pass(NOW)
  assert.equal(r.changes, 0)
  assert.deepEqual(count(), before)
})

test('a run going now is open, its progress is kept each time it moves, and it closes when the fleet writes it down', () => {
  const m = machine(),
    db = new Store(':memory:'),
    alive = () => true
  const f = (pct, extra = {}) => ({
    search: {
      status: 'building',
      runStartedAt: at(200),
      pgid: 1,
      timing: [{ n: 1, lane: 'build', start: at(100), end: at(150) }],
      lastProgress: { pct, label: `build ${pct}` },
      facts: { size: { tasks: 4 } },
      ...extra,
    },
  })
  flying(m, f(27))
  passOver(db, { ...m.opts, alive })
  const feat = db.get("select id, open, status, pct, label from feature where name = 'search'")
  assert.deepEqual([feat.open, feat.status, feat.pct, feat.label], [1, 'building', 27, 'build 27'])
  assert.deepEqual(db.all('select n, a, b, open from run where feature_id = ? order by a', feat.id), [
    { n: 1, a: T0 + 6000000, b: T0 + 9000000, open: 0 },
    { n: 2, a: T0 + 12000000, b: null, open: 1 },
  ])
  assert.equal(db.get('select count(*) n from fleet_run where open = 1').n, 1)
  passOver(db, { ...m.opts, alive, now: NOW + 1000 })
  flying(m, f(32))
  passOver(db, { ...m.opts, alive, now: NOW + 2000 })
  assert.deepEqual(db.all('select at, pct from progress where feature_id = ? order by at', feat.id), [
    { at: NOW, pct: 27 },
    { at: NOW + 2000, pct: 32 },
  ])
  // the run ends and is written down: the same row, closed
  const closed = f(32)
  closed.search.timing.push({ n: 2, lane: 'build', start: at(200), end: at(260) })
  closed.search.status = 'awaiting-walk'
  flying(m, closed)
  passOver(db, { ...m.opts, alive, now: NOW + 3000 })
  assert.deepEqual(db.all('select n, b, open from run where feature_id = ? order by a', feat.id).at(-1), {
    n: 2,
    b: T0 + 15600000,
    open: 0,
  })
  assert.equal(db.get('select count(*) n from fleet_run where open = 1').n, 0)
  // it lands: the same feature, no longer open, and its progress readings are still its own
  appendFileSync(
    join(m.proj, '.builder', 'fleet', 'archive.jsonl'),
    JSON.stringify({ feature: 'search', landedAt: at(280), timing: closed.search.timing }) + '\n',
  )
  flying(m, {})
  passOver(db, { ...m.opts, alive, now: NOW + 4000 })
  assert.deepEqual(db.all("select id, open, status from feature where name = 'search'"), [
    { id: feat.id, open: 0, status: 'landed' },
  ])
  assert.equal(db.get('select count(*) n from progress where feature_id = ?', feat.id).n, 2)
})

/** the fleet's own process: the lock it holds from its launch (at a minute of the test's clock) to its end */
const locked = (m, min, pid = process.pid) => {
  const f = join(m.proj, '.builder', 'fleet', 'lock')
  writeFileSync(f, String(pid))
  utimesSync(f, new Date(at(min)), new Date(at(min)))
}
const fleetRunsOf = (db) =>
  db
    .all('select a, b, open from fleet_run order by a')
    .map((r) => [(r.a - T0) / 60000, r.b == null ? null : (r.b - T0) / 60000, r.open])

test('a fleet run stays open between two runs, while the fleet that made them is at work', () => {
  const m = machine(),
    db = new Store(':memory:'),
    go = (n) => passOver(db, { ...m.opts, alive: () => true, now: NOW + n * 1000 })
  const built = {
    status: 'awaiting-walk',
    runStartedAt: at(200),
    timing: [{ n: 1, lane: 'build', start: at(200), end: at(290) }],
  }
  // one feature is built; the walk of another is being made ready, and has no run yet
  const next = {
    status: 'walking',
    runStartedAt: at(210),
    timing: [{ n: 1, lane: 'build', start: at(210), end: at(280) }],
  }
  locked(m, 195)
  flying(m, { search: built, cart2: next })
  go(0)
  assert.deepEqual(fleetRunsOf(db).at(-1), [200, null, 1])
  assert.equal(db.get('select count(*) n from run where open = 1').n, 0) // no run is made up for it
  assert.equal(workView(db, { days: 9999, now: NOW }).fleets.at(-1).between, true)
  // the walk starts: the same fleet run, and nothing was written of it in between
  const seq = db.lastSeq()
  flying(m, { search: built, cart2: { ...next, runStartedAt: at(299), pgid: 1 } })
  go(1)
  assert.deepEqual(fleetRunsOf(db).at(-1), [200, null, 1])
  assert.equal(db.get("select count(*) n from change where entity = 'fleet_run' and seq > ?", seq).n, 0)
  assert.equal(workView(db, { days: 9999, now: NOW }).fleets.at(-1).between, undefined)
})

test('a fleet run is over when its fleet is gone, or has only features that wait for a person', () => {
  const m = machine(),
    db = new Store(':memory:'),
    go = (n) => passOver(db, { ...m.opts, now: NOW + n * 1000 })
  const f = (status) => ({
    search: { status, runStartedAt: at(200), timing: [{ n: 1, lane: 'build', start: at(200), end: at(290) }] },
  })
  locked(m, 195)
  flying(m, f('queued'))
  go(0)
  assert.deepEqual(fleetRunsOf(db).at(-1), [200, null, 1])
  flying(m, f('parked'))
  go(1)
  assert.deepEqual(fleetRunsOf(db).at(-1), [200, 290, 0])
  flying(m, f('queued'))
  go(2)
  assert.equal(fleetRunsOf(db).at(-1)[2], 1)
  locked(m, 195, 99999999)
  go(3) // killed: its lock is still there, its process is not
  assert.deepEqual(fleetRunsOf(db).at(-1), [200, 290, 0])
})

test('a fleet just launched does not open the fleet run of the launch before it', () => {
  const m = machine(),
    db = new Store(':memory:')
  locked(m, 295)
  flying(m, {
    search: {
      status: 'queued',
      runStartedAt: at(200),
      timing: [{ n: 1, lane: 'build', start: at(200), end: at(290) }],
    },
  })
  passOver(db, m.opts)
  assert.deepEqual(fleetRunsOf(db).at(-1), [200, 290, 0])
})

test('a run whose process has died is not shown as going', () => {
  const m = machine(),
    db = new Store(':memory:')
  flying(m, { search: { status: 'building', runStartedAt: at(200), pgid: 1, timing: [] } })
  passOver(db, { ...m.opts, alive: () => true })
  assert.equal(db.get('select count(*) n from run where open = 1').n, 1)
  passOver(db, { ...m.opts, alive: () => false, now: NOW + 1000 })
  assert.equal(db.get('select count(*) n from run where open = 1').n, 0)
})

test("a feature planned and waiting to build has its plan's size, read from its worktree", () => {
  const wt = realpathSync(mkdtempSync(join(tmpdir(), 'monitor-w-'))),
    dir = join(wt, 'docs', 'features', 'checkout')
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'MANIFEST.md'), '# checkout\n')
    assert.equal(sizeOf(wt, 'checkout', { worktree: wt, facts: { size: null } }), null) // no plan yet
    writeFileSync(
      join(dir, 'PLAN.md'),
      '## Phases\n\n| Phase | App | Tasks | Goal |\n|---|---|---|---|\n| 1 | api | 1–2 | The routes |\n| 2 | web | 3 | The `page` |\n\n### Task 1: a\n\n### Task 2: b\n\n### Task 3: c\n',
    )
    const groups = [
      { n: 1, app: 'api', from: 1, to: 2, goal: 'The routes' },
      { n: 2, app: 'web', from: 3, to: 3, goal: 'The page' },
    ]
    assert.deepEqual(sizeOf(wt, 'checkout', { worktree: wt, facts: { size: null } }), {
      tasks: 3,
      phases: 2,
      apps: 2,
      groups,
    })
    assert.deepEqual(sizeOf(wt, 'checkout', { worktree: wt, facts: { size: { tasks: 9, phases: 1, apps: 1 } } }), {
      tasks: 9,
      phases: 1,
      apps: 1,
      groups,
    }) // what the fleet wrote down stands, with the plan's phases
  } finally {
    rmSync(wt, { recursive: true, force: true })
  }
})

test('what a run was for follows from what it sent out and where it sits', () => {
  const r = (lane, ...kinds) => ({ lane, disp: kinds.map((kind) => ({ kind })) })
  assert.deepEqual(
    stages([r('build', 'audit'), r('build'), r('build', 'implement'), r('walk'), r('build'), r('build')]),
    ['audit', 'plan', 'build', 'walk', 'fixes', 'ship'],
  )
  assert.deepEqual(stages([r('build', 'audit'), { ...r('build'), open: true }], 'build'), ['audit', 'build'])
})

test('what the calls of each agent came to is kept, and is what reading them all again says after every write', () => {
  const m = machine(),
    path = join(m.base, 'kept.db'),
    db = new Store(path),
    other = new Store(path),
    starts = [T0, T0 + 11 * 60000, T0 + 41 * 60000]
  const same = (why) => {
    // what was kept is kept by its owner: a new one each time has nothing, and reads them all
    const fresh = ownersOf(other).agents.callTimes(starts)
    assert.deepEqual(new Map([...owners(db).agents.callTimes(starts)].sort()), new Map([...fresh].sort()), why)
    return fresh
  }
  const file = join(m.sess, 'aaaa0000-1.jsonl'),
    took = () => same('read')?.get('aaaa0000-1')?.[0][1] ?? 0
  passOver(db, m.opts)
  same('the first reading')
  appendFileSync(file, line(41, m.proj, 'Bash', 'late'))
  passOver(db, m.opts)
  const before = took()
  appendFileSync(file, done(43, 'late'))
  passOver(db, m.opts)
  assert.equal(took() - before, 120000, 'a call that was going is over: its row was written again')
  other.run("insert into call (agent_id, at, band, ms) values ('aaaa0000-1', ?, 'shell', 7)", T0 + 50 * 60000)
  assert.equal(took() - before, 120007, 'written by another program')
  owners(db).agents.rollup(1, NOW + 2 * 86400000)
  assert.equal(same('let go of').size, 0)
  db.close()
  other.close()
})

test('old tool calls become counts per minute, and nothing is lost in the sum', () => {
  const m = machine(),
    db = new Store(':memory:')
  passOver(db, m.opts)
  const before = db.get('select count(*) n, sum(ms) ms from call')
  assert.equal(owners(db).agents.rollup(1, NOW + 2 * 86400000), before.n)
  assert.equal(db.get('select count(*) n from call').n, 0)
  assert.deepEqual({ ...db.get('select sum(n) n, sum(ms) ms from call_minute') }, { ...before })
})

test('once an hour: old changes and old single calls are let go of, and a page away for longer than the log is told', () => {
  const db = new Store(':memory:'),
    DAY = 86400000
  db.put('project', { id: 'p', identity: 'n:p', name: 'p' })
  db.put('agent', { id: 'a', project_id: 'p', kind: 'session', a: NOW, b: NOW })
  for (const at of [NOW - 91 * DAY, NOW - 91 * DAY + 5, NOW - DAY])
    db.run("insert into call (agent_id, at, band, ms) values ('a', ?, 'read', 7)", at)
  db.run('update change set at = ?', NOW - 5 * DAY)
  const seq = db.lastSeq()
  tidy(owners(db), NOW)
  assert.deepEqual(
    [db.lastSeq(), db.get('select count(*) n from change').n, +db.meta('first_read')],
    [seq, 1, NOW - 5 * DAY],
  )
  assert.deepEqual([db.cutOff(seq - 2), db.cutOff(seq - 1), db.cutOff(seq)], [true, false, false])
  assert.deepEqual(
    [db.all('select at from call'), db.all('select n, ms from call_minute')],
    [[{ at: NOW - DAY }], [{ n: 2, ms: 14 }]],
  )
  db.close()
})

test('a fleet session still going is priced by an estimate, and by its own cost once it records one', () => {
  const m = machine(),
    db = new Store(':memory:')
  try {
    passOver(db, m.opts)
    const file = join(m.fleet, 'eeee0000-1.jsonl'),
      spent = () =>
        db.get(
          "select a.priced, sum(s.usd) usd from agent a join spend s on s.agent_id = a.id where a.id = 'eeee0000-1'",
        )
    writeFileSync(file, line(100, `${m.proj}.fleet/cart`))
    passOver(db, m.opts)
    assert.equal(spent().priced, 2)
    assert.ok(Math.abs(spent().usd - 0.75) < 1e-9) // the recorded session's four like messages came to $3
    appendFileSync(
      file,
      JSON.stringify({
        type: 'cost-state',
        timestamp: at(101),
        modelUsage: { 'claude-sonnet-5-6': { costUSD: 0.5 } },
      }) + '\n',
    )
    passOver(db, m.opts)
    assert.deepEqual({ ...spent() }, { priced: 1, usd: 0.5 })
  } finally {
    rmSync(m.base, { recursive: true, force: true })
  }
})

test('fleet records that cannot be read are said to be, and what was read before is kept', () => {
  const m = machine(),
    db = new Store(':memory:'),
    alive = () => true,
    said = (now) => problemsView(db, now).problems.map((p) => [p.kind, p.project])
  flying(m, { search: { status: 'building', runStartedAt: at(200), pgid: 1, timing: [] } })
  passOver(db, { ...m.opts, alive })
  writeFileSync(join(m.proj, '.builder', 'fleet', 'fleet.json'), '{ "features": { "sea')
  passOver(db, { ...m.opts, alive, now: NOW + 1000 })
  assert.deepEqual(said(NOW + 1000), []) // once may be a bad moment
  passOver(db, { ...m.opts, alive, now: NOW + 16000 })
  assert.deepEqual(said(NOW + 16000), [['fleet', 'shop']])
  assert.match(problemsView(db, NOW + 16000).problems[0].why, /fleet\.json is not whole/)
  assert.equal(db.get("select open from feature where name = 'search'").open, 1)
  flying(m, {})
  passOver(db, { ...m.opts, alive, now: NOW + 31000 })
  assert.deepEqual(said(NOW + 31000), [])
  rmSync(m.base, { recursive: true, force: true })
})

test('a fleet at work whose records are nowhere is said to be, until they are found or it stops', () => {
  const m = machine(),
    db = new Store(':memory:'),
    T = T0 + 22 * 60000,
    said = (now) => problemsView(db, now).problems.map((p) => p.what)
  const f = join(m.proj, '.builder', 'fleet'),
    look = (now) => {
      passOver(db, { ...m.opts, now })
      return said(now)
    }
  renameSync(f, f + '.away')
  assert.deepEqual(look(T), [])
  assert.deepEqual(look(T + 30000), []) // it may be about to write them
  assert.deepEqual(look(T + 75000), ["A fleet is running in shop, but its records weren't found"])
  renameSync(f + '.away', f)
  assert.deepEqual(look(T + 90000), [])
  renameSync(f, f + '.away')
  look(T + 3600000)
  assert.deepEqual(look(T + 3700000), []) // long quiet: nothing is running
  rmSync(m.base, { recursive: true, force: true })
})

test('a pass goes through the readers in one order', () => {
  const m = machine(),
    db = new Store(':memory:'),
    o = ownersOf(db),
    readers = readersOf(o, m.opts),
    done = []
  const noting = (of, name) => {
    const was = of[name].bind(of)
    of[name] = (...a) => {
      if (done.at(-1) !== name) done.push(name)
      return was(...a)
    }
  }
  noting(readers.transcripts, 'read')
  noting(readers.records, 'read')
  noting(o.fleets, 'missing')
  noting(o.fleets, 'link')
  noting(readers.transcripts, 'rest')
  noting(readers.transcripts, 'keep')
  noting(o.agents, 'trimLive')
  noting(readers.sessions, 'read')
  noting(o.agents, 'rollup')
  pass(o, readers, m.opts)
  // the transcripts, then the fleet records (both called read)
  assert.deepEqual(done, ['read', 'missing', 'link', 'rest', 'keep', 'trimLive', 'read', 'rollup'])
  assert.equal(+db.meta('last_pass'), NOW)
})

test("a fleet's transcript that grows is read, and its project's id is told", async () => {
  const m = machine(),
    db = new Store(':memory:'),
    o = ownersOf(db),
    { transcripts } = readersOf(o, m.opts)
  transcripts.read(NOW)
  const told = []
  transcripts.start((id) => told.push(id))
  try {
    // written again until it is heard: watching a folder takes a moment to begin
    for (let n = 0; !told.length && n < 10; n++) {
      appendFileSync(join(m.fleet, 'ffff0000-1.jsonl'), line(100 + n, `${m.proj}.fleet/cart`))
      await new Promise((r) => setTimeout(r, 1000))
    }
    assert.equal(told[0], db.get("select id from project where name = 'shop'").id)
  } finally {
    transcripts.stop()
    rmSync(m.base, { recursive: true, force: true })
  }
})

test('every reader is safe to stop before a start and twice, and watches no folder afterwards', async () => {
  const m = machine(),
    o = ownersOf(new Store(':memory:')),
    { transcripts, records, sessions } = readersOf(o, m.opts),
    watching = () => process.getActiveResourcesInfo().filter((r) => /FSEvent|FSReq|Timeout/i.test(r)).length
  pass(o, { transcripts, records, sessions }, m.opts)
  mkdirSync(join(m.config, 'sessions'))
  await new Promise((r) => setTimeout(r, 100))
  const before = watching()
  for (const reader of [transcripts, records, sessions]) reader.stop()
  records.folders() // not started: nothing to watch for
  assert.equal(watching(), before)
  transcripts.start(() => {})
  records.start(() => {})
  sessions.start()
  assert.ok(watching() > before)
  for (const reader of [transcripts, records, sessions, transcripts, records, sessions]) reader.stop()
  await new Promise((r) => setTimeout(r, 100))
  assert.equal(watching(), before)
  rmSync(m.base, { recursive: true, force: true })
})

/** what the process has under way, but for the terminal it may have been started from */
const busy = () =>
  process
    .getActiveResourcesInfo()
    .filter((r) => !/^(TTY|Pipe)Wrap$/.test(r))
    .sort()
/** wait up to 5 s for it to be as it was; fails if it does not come to that */
const quiet = async (was) => {
  for (let n = 0; n < 500 && String(busy()) !== String(was); n++) await new Promise((r) => setTimeout(r, 10))
  assert.deepEqual(busy(), was)
}
const until = async (said) => {
  for (let n = 0; n < 500 && !said(); n++) await new Promise((r) => setTimeout(r, 10))
  assert.ok(said())
}

// one pass is a command of its own (cli.mjs scan): what only a started monitor serves with is not loaded for it
test('the monitor is read in without the web server', () => {
  const ask = `await import(${JSON.stringify(new URL('./monitor.mjs', import.meta.url).href)})
    process.stdout.write(String(process.moduleLoadList.includes('NativeModule http')))`
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', ask], { encoding: 'utf8' }), 'false')
})

test('a monitor started and stopped, and another after it, leave nothing running', async () => {
  const m = machine(),
    was = busy(),
    wrong = [],
    heard = (e) => wrong.push(e)
  process.on('unhandledRejection', heard)
  for (let i = 0; i < 2; i++) {
    const one = new Monitor(m.options)
    await one.start()
    await until(() => one.store.meta('last_pass'))
    for (const p of ['/api/kpis', '/api/kpis/focus', '/sample/api/kpis'])
      assert.equal((await fetch(one.url + p.slice(1))).status, 200)
    await new Promise((r) => (new WebSocket(one.url.replace('http', 'ws') + 'api/live').onopen = r))
    fetch(one.url + 'api/kpis').catch(() => {}) // still being worked out as it stops
    await Promise.all([one.stop(), one.stop()])
    await quiet(was)
  }
  process.off('unhandledRejection', heard)
  assert.deepEqual(wrong, [])
})

test('one stopped while it is still starting never makes its first pass', async () => {
  const m = machine(),
    one = new Monitor(m.options),
    up = one.start()
  await one.stop()
  await up
  await new Promise((r) => setTimeout(r, 200))
  const s = new Store(m.options.path)
  assert.deepEqual([s.meta('last_pass'), s.get('select count(*) n from agent').n], [null, 0])
  s.close()
})

test('a feed still being made when the monitor stops says nothing', async (t) => {
  const m = machine(),
    said = t.mock.method(console, 'error', () => {}),
    one = new Monitor(m.options)
  await one.start()
  await until(() => one.store.meta('last_pass'))
  const socket = new WebSocket(one.url.replace('http', 'ws') + 'api/live')
  await new Promise((r) => (socket.onopen = r))
  const asked = fetch(one.url + 'api/kpis').catch(() => {})
  socket.send(JSON.stringify({ sub: ['kpis', 'kpis:focus', 'kpis:hours'] }))
  await new Promise((r) => setTimeout(r, 20))
  await one.stop()
  await asked
  await new Promise((r) => setTimeout(r, 300))
  assert.deepEqual(
    said.mock.calls.map((c) => c.arguments),
    [],
  )
})
