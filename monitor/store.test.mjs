import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { open, MIGRATIONS, wants } from './store.mjs'

const tmp = () => join(mkdtempSync(join(tmpdir(), 'monitor-')), 'monitor.db')
const seed = (db) => { db.put('project', { id: 'p', identity: 'p', name: 'p' }) }

test('an empty file gets every table, and opening it again changes nothing', () => {
  const at = tmp(), db = open(at)
  const tables = db.all("select name from sqlite_master where type = 'table'").map((r) => r.name)
  for (const t of ['meta', 'project', 'project_path', 'feature', 'fleet_run', 'run', 'dispatch', 'agent', 'stretch', 'call', 'call_minute', 'stop', 'progress', 'spend', 'change', 'dashboard', 'panel', 'source_pos']) assert.ok(tables.includes(t), t)
  assert.equal(db.schema, MIGRATIONS().at(-1).n)
  db.close()
  const again = open(at)
  assert.equal(again.meta('schema'), String(MIGRATIONS().at(-1).n))
  again.close()
})

test('a database newer than the code is refused', () => {
  const at = tmp(), db = open(at)
  db.meta('schema', 99); db.close()
  assert.throws(() => open(at), /newer than this code/)
})

test('a later migration is run on a database that is behind', () => {
  const at = tmp(); open(at).close()
  const next = MIGRATIONS().at(-1).n + 1
  const db = open(at, { migrations: [...MIGRATIONS(), { n: next, sql: 'create table extra (x integer) strict;' }] })
  assert.equal(db.meta('schema'), String(next)); assert.deepEqual(db.all('select * from extra'), [])
})

test('put writes a row once, and logs one change each time it differs', () => {
  const db = open(':memory:'); seed(db)
  const before = db.lastSeq()
  assert.equal(db.put('feature', { id: 'p/f', project_id: 'p', name: 'f', open: true, size: { tasks: 3 } }), true)
  assert.equal(db.put('feature', { id: 'p/f', project_id: 'p', name: 'f', open: true, size: { tasks: 3 } }), false)
  assert.equal(db.lastSeq(), before + 1)
  assert.equal(db.put('feature', { id: 'p/f', pct: 27 }), true)
  const log = db.changesSince(before)
  assert.equal(log.length, 2)
  assert.deepEqual([log[1].topic, log[1].entity, log[1].id, log[1].op, log[1].data.pct, log[1].data.name], ['project:p', 'feature', 'p/f', 'put', 27, 'f'])
})

test('a transaction that fails leaves neither the row nor its change', () => {
  const db = open(':memory:'); seed(db)
  const before = db.lastSeq(), heard = []
  db.listeners.add((c) => heard.push(...c))
  assert.throws(() => db.tx(() => { db.put('feature', { id: 'p/g', project_id: 'p', name: 'g' }); throw new Error('no') }))
  assert.equal(db.get('select count(*) n from feature').n, 0)
  assert.equal(db.lastSeq(), before); assert.equal(heard.length, 0)
  db.tx(() => db.put('feature', { id: 'p/g', project_id: 'p', name: 'g' }))
  assert.equal(heard.length, 1)
})

test('the fixed lists are held by the database', () => {
  const db = open(':memory:'); seed(db)
  db.put('feature', { id: 'p/f', project_id: 'p', name: 'f' })
  assert.throws(() => db.put('run', { id: 'r', feature_id: 'p/f', project_id: 'p', lane: 'sideways', a: 1 }))
  assert.throws(() => db.put('run', { id: 'r', feature_id: 'p/f', project_id: 'p', lane: 'build', stage: 'lunch', a: 1 }))
  assert.throws(() => db.put('agent', { id: 'a', project_id: 'p', kind: 'robot' }))
  assert.throws(() => db.put('agent', { id: 'a', project_id: 'p', kind: 'agent', role: 'boss' }))
  db.put('agent', { id: 'a', project_id: 'p', kind: 'agent', role: 'review' })
  assert.throws(() => db.run("insert into call (agent_id, at, band) values ('a', 1, 'dance')"))
  assert.throws(() => db.put('fleet_run', { id: 'x', project_id: 'p', a: 1, conf: 'maybe' }))
})

test('topics: a project listener hears its project, a work listener every project, a dashboard listener its dashboard', () => {
  assert.ok(wants(['project:p'], 'project:p')); assert.ok(!wants(['project:q'], 'project:p'))
  assert.ok(wants(['work'], 'project:p')); assert.ok(!wants(['work'], 'dashboard:d')); assert.ok(wants(null, 'dashboard:d'))
})
