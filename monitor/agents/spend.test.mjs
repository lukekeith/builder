import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readUsage, split, rates, costAt } from './spend.mjs'

const line = (o) => JSON.stringify(o)
const msg = (id, ts, model, usage) => line({ type: 'assistant', timestamp: ts, message: { id, model, usage } })

test('a message written on several lines is counted once, and the last cost line stands', () => {
  const t = readUsage(
    [
      msg('a', '2026-12-01T10:00:00Z', 'claude-opus-5-6', { input_tokens: 10, output_tokens: 2 }),
      msg('a', '2026-12-01T10:00:01Z', 'claude-opus-5-6', { input_tokens: 10, output_tokens: 2 }),
      msg('b', '2026-12-01T11:00:00Z', 'claude-opus-5-6', {
        cache_read_input_tokens: 100,
        cache_creation: { ephemeral_1h_input_tokens: 5, ephemeral_5m_input_tokens: 4 },
      }),
      line({ type: 'cost-state', modelUsage: { 'claude-opus-5-6': { costUSD: 1 } } }),
      line({ type: 'cost-state', modelUsage: { 'claude-opus-5-6': { costUSD: 3 } } }),
      'not json',
    ].join('\n'),
  )
  assert.deepEqual(
    t.rows.map((r) => r[2]),
    [20, 25],
  )
  assert.deepEqual(t.cost, { 'claude-opus-5-6': 3 })
})

test('no cost line: cost is null', () => {
  assert.equal(readUsage(msg('a', '2026-12-01T10:00:00Z', 'm', { output_tokens: 1 })).cost, null)
})

test("each model's recorded cost is split by tokens used, across the session and its subagents", () => {
  const out = split(
    [
      { role: 'orchestrator', rows: [[1, 'opus', 30]] },
      {
        role: 'implement',
        rows: [
          [2, 'opus', 10],
          [3, 'sonnet', 7],
          [4, 'free', 9],
        ],
      },
    ],
    { opus: 8, sonnet: 2 },
  )
  assert.deepEqual(out, [
    [1, 'orchestrator', 'opus', 6],
    [2, 'implement', 'opus', 2],
    [3, 'implement', 'sonnet', 2],
  ])
  assert.equal(
    out.reduce((n, r) => n + r[3], 0),
    10,
  ) // nothing is added to or lost from the recorded total
})

test('a session with no cost yet is priced by what the recorded ones came to, a cache read apart from the rest', () => {
  // $4 a weighted token, $0.2 a cache read: rows are [time, model, weighted with a read at a tenth, reads]
  const row = (full, read) => [1, 'opus', full + 0.1 * read, read],
    usd = (full, read) => 4 * full + 0.2 * read
  const said = [
      [10, 100],
      [30, 50],
      [5, 400],
    ].map(([f, r]) => ({ rows: [row(f, r)], cost: { opus: usd(f, r) } })),
    rate = rates(said)
  assert.ok(Math.abs(rate.opus.full - 4) < 1e-6 && Math.abs(rate.opus.read - 0.2) < 1e-6)
  assert.ok(Math.abs(costAt([row(7, 90), [1, 'unheard-of', 5, 0]], rate).opus - usd(7, 90)) < 1e-6)
  // no price is made up for a model no session has recorded
  assert.deepEqual(Object.keys(costAt([[1, 'unheard-of', 5, 0]], rate)), [])
  const one = rates(said.slice(0, 1)).opus // one session cannot tell the two apart: a read is taken at a tenth
  assert.ok(
    Math.abs(one.read / one.full - 0.1) < 1e-9 &&
      Math.abs(costAt([row(10, 100)], { opus: one }).opus - usd(10, 100)) < 1e-6,
  )
})
