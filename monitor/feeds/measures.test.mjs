import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleDb } from '../sample.mjs'
import { having } from '../../app/schema/datasets.js'
import { MEASURES, measureView } from './measures.mjs'

const NOW = Date.now(),
  STEP = 600000,
  at = Math.floor(NOW / STEP) - 20
const sum = (list) => list.reduce((n, v, i) => n + (i % 2 ? v : 0), 0)
/** the invented records, with a session s of two spells that sent out two reviewers */
function made() {
  const db = sampleDb(NOW),
    p = db.get('select id from project limit 1').id,
    put = (id, o) =>
      db.put(
        'agent',
        { id, project_id: p, a: at * STEP, b: (at + 9) * STEP, calls: 1, conf: 'recorded', ...o },
        { log: false },
      )
  put('s', { kind: 'session' })
  for (const id of ['s/one', 's/two']) put(id, { kind: 'agent', role: 'review', parent_id: 's' })
  for (const [idx, a, b] of [
    [0, at, at + 2],
    [1, at + 6, at + 9],
  ])
    db.run(
      'insert into stretch (agent_id, idx, a, b, n, bins) values (?, ?, ?, ?, 1, ?)',
      's',
      idx,
      a * STEP,
      b * STEP,
      '[0,1]',
    )
  return db
}

test('a session’s cost for its reviewers is shared out by what each used, and none of it is lost', () => {
  const db = made()
  for (const [id, out] of [
    ['s', 500],
    ['s/one', 100],
    ['s/two', 300],
  ])
    db.run(
      'insert into tokens (agent_id, minute, model, out, input, written, read) values (?, ?, ?, ?, 0, 0, 0)',
      id,
      at * 10 + 3,
      'claude-opus-5-6',
      out,
    )
  for (const [role, usd] of [
    ['orchestrator', 2],
    ['review', 4],
  ])
    db.run(
      'insert into spend (agent_id, step, role, model, usd) values (?, ?, ?, ?, ?)',
      's',
      at,
      role,
      'opus-5-6',
      usd,
    )
  const { runs } = measureView(db, 'spend', { now: NOW })
  assert.deepEqual(
    [runs.s, runs['s/one'], runs['s/two']],
    [
      [at, 2],
      [at, 1],
      [at, 3],
    ],
  )
  assert.deepEqual(measureView(db, 'tokens', { now: NOW }).runs['s/two'], [at, 300])
  db.close()
})
test('a file counts once in each spell of a session', () => {
  const db = made()
  for (const [step, file] of [
    [at, 'a.js'],
    [at, 'b.js'],
    [at + 1, 'a.js'],
    [at + 7, 'a.js'],
  ])
    db.run('insert into touched (agent_id, step, file) values (?, ?, ?)', 's', step, file)
  assert.deepEqual(measureView(db, 'files-changed', { now: NOW }).runs.s, [at, 2, at + 7, 1])
  db.close()
})
test('the invented records have some of every one, and none older than asked for', () => {
  const db = sampleDb(NOW)
  // what the index says can be had by the run is what there is
  assert.deepEqual([...MEASURES].sort(), having('runs', 'measure').sort())
  for (const of of MEASURES) {
    const all = Object.values(measureView(db, of, { now: NOW }).runs),
      day = Object.values(measureView(db, of, { now: NOW, days: 1 }).runs)
    assert.ok(all.length > 20 && all.every((l) => sum(l) > 0), of)
    assert.ok(day.flat().every((v, i) => i < 0 || v >= 0) && day.length < all.length, of)
  }
  db.close()
})
