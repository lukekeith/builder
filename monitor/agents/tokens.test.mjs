import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tokenReader, writeTokens, keepTokens, readTokens, modelOf } from './tokens.mjs'
import { tokensView, tokensNow, agentsNow } from '../reports/tokens.mjs'
import { paceView } from './pace.mjs'
import { sampleDb } from '../sample.mjs'
import { Store } from '../core/store.mjs'
import { ownersOf } from '../web/owners.mjs'

const M = 60000,
  NOW = Math.floor(Date.now() / M) * M
const reply = (at, id, out, model = 'claude-opus-5-6') => ({
  type: 'assistant',
  timestamp: new Date(at).toISOString(),
  message: {
    id,
    model,
    usage: { output_tokens: out, input_tokens: 2, cache_creation_input_tokens: 10, cache_read_input_tokens: 100 },
  },
})
const base = () => {
  const db = new Store(':memory:')
  db.put('project', { id: 'p', identity: 'n:p', name: 'p' })
  db.put('agent', { id: 's', project_id: 'p', kind: 'session', a: NOW - 9 * M, b: NOW })
  return db
}
const total = (db) => db.get('select sum(out) n from tokens').n

test('a reply on several lines counts once, by its minute and model', () => {
  const r = tokenReader()
  for (const o of [
    reply(NOW, 'a', 50),
    reply(NOW + 9, 'a', 50),
    reply(NOW + 20, 'b', 7),
    reply(NOW + 30, 'c', 5, 'claude-haiku-5-5-20261001'),
    { type: 'user' },
    reply(NOW, 'd', 0, ''),
  ])
    r.take(o)
  assert.deepEqual(r.cells(), [
    [NOW / M, 'opus-5-6', 57, 4, 20, 200],
    [NOW / M, 'haiku-5-5', 5, 2, 10, 100],
  ])
  assert.equal(modelOf('claude-opus-5-6[1m]'), 'opus-5-6')
})
test('only what changed is written again, and old minutes are kept by tens', () => {
  const db = base(),
    { agents } = ownersOf(db)
  try {
    const r = tokenReader(),
      old = NOW - 5 * 1440 * M
    r.take(reply(old, 'a', 10))
    r.take(reply(old + M, 'b', 20))
    r.take(reply(NOW - M, 'c', 30))
    agents.counted('s', r, NOW)
    assert.equal(total(db), 60)
    r.take(reply(NOW, 'd', 40))
    writeTokens(db, 's', r, false, NOW)
    writeTokens(db, 's', r, false, NOW)
    assert.equal(total(db), 100)
    assert.ok(db.all('select minute m from tokens where minute < ?', NOW / M - 2880).every((x) => x.m % 10 === 0))
    agents.fold(NOW + 3 * 1440 * M)
    agents.fold(NOW + 3 * 1440 * M)
    assert.equal(total(db), 100)
    assert.ok(db.all('select minute m from tokens').every((x) => x.m % 10 === 0))
  } finally {
    db.close()
  }
})
test('transcripts read before tokens were kept are read for them; one that is gone is passed over', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tokens-')),
    db = base()
  try {
    const top = join(dir, 's.jsonl')
    mkdirSync(join(dir, 's', 'subagents'), { recursive: true })
    writeFileSync(top, [reply(NOW, 'a', 11), reply(NOW, 'é', 4)].map((o) => JSON.stringify(o)).join('\n'))
    writeFileSync(join(dir, 's', 'subagents', 'agent-1.jsonl'), JSON.stringify(reply(NOW, 'x', 5)) + '\n{"usage"')
    db.put('agent', { id: 's/agent-1', project_id: 'p', kind: 'agent', role: 'review', parent_id: 's', b: NOW })
    db.put('agent', { id: 'gone', project_id: 'p', kind: 'session', b: NOW })
    db.run('insert into source_pos values (?, ?)', top, 'x')
    assert.equal(readTokens(top).cells()[0][2], 15)
    assert.equal(tokensView(db, NOW + 1).todo, 3)
    assert.equal(keepTokens(ownersOf(db).agents, { ms: 1e4, now: NOW }), 0)
    assert.deepEqual(
      db.all('select id, counted c from agent order by id').map((a) => [a.id, a.c]),
      [
        ['gone', 0],
        ['s', 1],
        ['s/agent-1', 1],
      ],
    )
    assert.deepEqual(
      tokensView(db, NOW + 1).periods.hour.rows.work.map((r) => [r.name, r.v.at(-1)]),
      [
        ['at the keyboard', 15],
        ['reviewing', 5],
      ],
    )
  } finally {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
test("every way of dividing them comes to the same, and the rate to the KPI's", () => {
  const now = Date.now(),
    db = sampleDb(now)
  try {
    const v = tokensView(db, now),
      sum = (rows) => rows.reduce((n, r) => n + r.v.reduce((a, b) => a + b, 0), 0)
    for (const p of Object.values(v.periods)) {
      assert.ok(sum(p.rows.project) > 0)
      assert.equal(sum(p.rows.project), sum(p.rows.work))
      assert.equal(sum(p.rows.project), sum(p.rows.model))
      assert.ok(p.rows.work.every((r) => r.v.length === p.at.length))
    }
    assert.equal(v.tens.v.length, 144)
    assert.equal(v.hours.v.length, 91)
    const n = tokensNow(db, now),
      kpi = paceView(db, now).values['tokens-rate']
    kpi.forEach((x, i) => {
      if (i % 30 === 0) assert.ok(Math.abs(n.rows.work.reduce((a, r) => a + r.v[i], 0) - x) < 1, `${i}`)
    })
    const at = agentsNow(db, now).agents
    assert.ok(at.length > 4 && at.every((a) => a.a <= now && a.out > 0 && a.name))
  } finally {
    db.close()
  }
})
