import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store, MIGRATIONS, wants } from './store.mjs'

const tmp = () => join(mkdtempSync(join(tmpdir(), 'monitor-')), 'monitor.db')
const seed = (db) => {
  db.put('project', { id: 'p', identity: 'p', name: 'p' })
}

test('an empty file gets every table, and opening it again changes nothing', () => {
  const at = tmp(),
    db = new Store(at)
  const tables = db.all("select name from sqlite_master where type = 'table'").map((r) => r.name)
  for (const t of [
    'meta',
    'project',
    'project_path',
    'feature',
    'fleet_run',
    'run',
    'dispatch',
    'agent',
    'stretch',
    'call',
    'call_minute',
    'stop',
    'progress',
    'spend',
    'change',
    'dashboard',
    'panel',
    'source_pos',
  ])
    assert.ok(tables.includes(t), t)
  assert.equal(db.schema, MIGRATIONS().at(-1).n)
  db.close()
  const again = new Store(at)
  assert.equal(again.meta('schema'), String(MIGRATIONS().at(-1).n))
  again.close()
})

test('a database newer than the code is refused', () => {
  const at = tmp(),
    db = new Store(at)
  db.meta('schema', 99)
  db.close()
  assert.throws(() => new Store(at), /newer than this code/)
})

test('a later migration is run on a database that is behind', () => {
  const at = tmp()
  new Store(at).close()
  const next = MIGRATIONS().at(-1).n + 1
  const db = new Store(at, {
    migrations: [...MIGRATIONS(), { n: next, sql: 'create table extra (x integer) strict;' }],
  })
  assert.equal(db.meta('schema'), String(next))
  assert.deepEqual(db.all('select * from extra'), [])
})

test('put writes a row once, and logs one change each time it differs', () => {
  const db = new Store(':memory:')
  seed(db)
  const before = db.lastSeq()
  assert.equal(db.put('feature', { id: 'p/f', project_id: 'p', name: 'f', open: true, size: { tasks: 3 } }), true)
  assert.equal(db.put('feature', { id: 'p/f', project_id: 'p', name: 'f', open: true, size: { tasks: 3 } }), false)
  assert.equal(db.lastSeq(), before + 1)
  assert.equal(db.put('feature', { id: 'p/f', pct: 27 }), true)
  const log = db.changesSince(before)
  assert.equal(log.length, 2)
  assert.deepEqual(
    [log[1].topic, log[1].entity, log[1].id, log[1].op, log[1].data.pct, log[1].data.name],
    ['project:p', 'feature', 'p/f', 'put', 27, 'f'],
  )
})

test('a transaction that fails leaves neither the row nor its change', () => {
  const db = new Store(':memory:')
  seed(db)
  const before = db.lastSeq(),
    heard = []
  db.listeners.add((c) => heard.push(...c))
  assert.throws(() =>
    db.tx(() => {
      db.put('feature', { id: 'p/g', project_id: 'p', name: 'g' })
      throw new Error('no')
    }),
  )
  assert.equal(db.get('select count(*) n from feature').n, 0)
  assert.equal(db.lastSeq(), before)
  assert.equal(heard.length, 0)
  db.tx(() => db.put('feature', { id: 'p/g', project_id: 'p', name: 'g' }))
  assert.equal(heard.length, 1)
})

test('the fixed lists are held by the database', () => {
  const db = new Store(':memory:')
  seed(db)
  db.put('feature', { id: 'p/f', project_id: 'p', name: 'f' })
  assert.throws(() => db.put('run', { id: 'r', feature_id: 'p/f', project_id: 'p', lane: 'sideways', a: 1 }))
  assert.throws(() =>
    db.put('run', { id: 'r', feature_id: 'p/f', project_id: 'p', lane: 'build', stage: 'lunch', a: 1 }),
  )
  assert.throws(() => db.put('agent', { id: 'a', project_id: 'p', kind: 'robot' }))
  assert.throws(() => db.put('agent', { id: 'a', project_id: 'p', kind: 'agent', role: 'boss' }))
  db.put('agent', { id: 'a', project_id: 'p', kind: 'agent', role: 'review' })
  assert.throws(() => db.run("insert into call (agent_id, at, band) values ('a', 1, 'dance')"))
  assert.throws(() => db.put('fleet_run', { id: 'x', project_id: 'p', a: 1, conf: 'maybe' }))
})

test('topics: a project listener hears its project, a work listener every project, a dashboard listener its dashboard', () => {
  assert.ok(wants(['project:p'], 'project:p'))
  assert.ok(!wants(['project:q'], 'project:p'))
  assert.ok(wants(['work'], 'project:p'))
  assert.ok(!wants(['work'], 'dashboard:d'))
  assert.ok(wants(null, 'dashboard:d'))
})

test('a panel keeps its title bar when the marks for it become one: none stays none, the rest are at the top', () => {
  const at = join(mkdtempSync(join(tmpdir(), 'mon-')), 'monitor.db'),
    old = new Store(at, { migrations: MIGRATIONS().filter((m) => m.n < 10) })
  old.run(
    "insert into dashboard (id, title, position, layout, created, updated, rev) values ('d', 'D', 0, '{}', 1, 1, 1)",
  )
  for (const [id, clear, bare] of [
    ['a', 0, 0],
    ['b', 1, 0],
    ['c', 0, 1],
  ])
    old.run(
      "insert into panel (id, dashboard_id, viz, config, clear, bare) values (?, 'd', '16-run', '{}', ?, ?)",
      id,
      clear,
      bare,
    )
  for (const [id, bar] of [
    ['p', 'over'],
    ['q', 'hidden'],
  ])
    old.run(
      "insert into preset (id, viz, name, look, created, updated) values (?, '16-run', ?, ?, 1, 1)",
      id,
      id,
      JSON.stringify({ bar, live: false }),
    )
  old.close()
  const db = new Store(at)
  assert.deepEqual(
    db.all('select id, bar from panel order by id').map((p) => p.bar),
    ['top', 'top', 'none'],
  )
  assert.deepEqual(
    db.all('select look from preset order by id').map((p) => JSON.parse(p.look)),
    [
      { bar: 'top', live: false },
      { bar: 'none', live: false },
    ],
  )
  db.close()
})
test('what kept a view by the name of its folder has it by its id', async () => {
  const at = join(mkdtempSync(join(tmpdir(), 'mon-')), 'monitor.db'),
    old = new Store(at, { migrations: MIGRATIONS().filter((m) => m.n < 12) }),
    were = [
      ...MIGRATIONS()
        .find((m) => m.n === 12)
        .sql.matchAll(/\('(\d\d-[\w-]+)'/g),
    ].map((m) => m[1])
  old.run(
    "insert into dashboard (id, title, position, layout, created, updated, rev) values ('d', 'D', 0, '{}', 1, 1, 1)",
  )
  for (const viz of [...were, 'empty', '99-other']) {
    old.run("insert into panel (id, dashboard_id, viz, config) values (?, 'd', ?, '{}')", viz, viz)
    old.run("insert into preset (id, viz, name, created, updated) values (?, ?, 'Mine', 1, 1)", viz, viz)
  }
  old.close()
  const db = new Store(at),
    { VIEWS } = await import('../../app/views/index.js'),
    named = (was) => VIEWS[was === '16-run' ? 'fleet-run' : was.slice(3)]?.id
  assert.equal(were.length, 18)
  for (const table of ['panel', 'preset'])
    for (const { id, viz } of db.all(`select id, viz from ${table}`))
      assert.equal(viz, named(id) ?? id, `${table} ${id}`)
  db.close()
})
test('what has been read so far is kept by path, and found by session', () => {
  const s = new Store(':memory:')
  assert.equal(s.seen('/c/projects/-a/s_1.jsonl'), null)
  s.saw('/c/projects/-a/sx1.jsonl', '6:1')
  s.saw('/c/projects/-a/s_1.jsonl', '7:2')
  assert.equal(s.seen('/c/projects/-a/s_1.jsonl'), '7:2')
  assert.equal(s.pathOf('s_1'), '/c/projects/-a/s_1.jsonl')
  s.forget('/c/projects/-a/s_1.jsonl')
  assert.deepEqual([s.pathOf('s_1'), s.pathOf('sx1')], [null, '/c/projects/-a/sx1.jsonl'])
})
test('closing says so to what is under way, and is safe twice', () => {
  const s = new Store(':memory:')
  let open = null
  s.signal.addEventListener('abort', () => (open = s.get('select 1 x').x))
  s.close()
  s.close()
  assert.deepEqual([s.signal.aborted, open], [true, 1])
})
test('a transaction inside another joins it, and listeners are told once, after the outermost', () => {
  const s = new Store(':memory:'),
    told = []
  s.listeners.add((c) => told.push(c.map((x) => x.id)))
  s.tx(() => {
    s.tx(() => seed(s))
    s.put('project', { id: 'q', identity: 'q', name: 'q' })
    assert.deepEqual(told, [])
  })
  assert.deepEqual(told, [['p', 'q']])
})
test('the log is trimmed of what is older than the time given, but for the last line', () => {
  const s = new Store(':memory:')
  seed(s)
  s.put('project', { id: 'q', identity: 'q', name: 'q' })
  s.trimLog(0)
  assert.equal(s.changesSince(0).length, 2)
  s.trimLog(Date.now() + 1000)
  assert.deepEqual(
    s.changesSince(0).map((c) => c.id),
    ['q'],
  )
})
test("the sample's tests and commits are given as the store is made, the commits worked out once", () => {
  const plain = new Store(':memory:')
  assert.deepEqual([plain.tests, plain.commits], [undefined, undefined])
  let asked = 0
  const tests = () => [],
    s = new Store(':memory:', { tests, commits: (db) => [++asked, db.lastSeq()] })
  assert.equal(asked, 0)
  assert.equal(s.tests, tests)
  assert.deepEqual([s.commits, s.commits, asked], [[1, 0], [1, 0], 1])
})
