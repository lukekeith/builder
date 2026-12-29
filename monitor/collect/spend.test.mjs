import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readUsage, split } from './spend.mjs'

const line = (o) => JSON.stringify(o)
const msg = (id, ts, model, usage) => line({ type: 'assistant', timestamp: ts, message: { id, model, usage } })

test('a message written on several lines is counted once, and the last cost line stands', () => {
  const t = readUsage([
    msg('a', '2026-12-01T10:00:00Z', 'claude-opus-5-6', { input_tokens: 10, output_tokens: 2 }),
    msg('a', '2026-12-01T10:00:01Z', 'claude-opus-5-6', { input_tokens: 10, output_tokens: 2 }),
    msg('b', '2026-12-01T11:00:00Z', 'claude-opus-5-6', { cache_read_input_tokens: 100, cache_creation: { ephemeral_1h_input_tokens: 5, ephemeral_5m_input_tokens: 4 } }),
    line({ type: 'cost-state', modelUsage: { 'claude-opus-5-6': { costUSD: 1 } } }),
    line({ type: 'cost-state', modelUsage: { 'claude-opus-5-6': { costUSD: 3 } } }),
    'not json',
  ].join('\n'))
  assert.deepEqual(t.rows.map((r) => r[2]), [20, 25])
  assert.deepEqual(t.cost, { 'claude-opus-5-6': 3 })
})

test('no cost line: cost is null', () => {
  assert.equal(readUsage(msg('a', '2026-12-01T10:00:00Z', 'm', { output_tokens: 1 })).cost, null)
})

test("each model's recorded cost is split by tokens used, across the session and its subagents", () => {
  const out = split([
    { role: 'orchestrator', rows: [[1, 'opus', 30]] },
    { role: 'implement', rows: [[2, 'opus', 10], [3, 'sonnet', 7], [4, 'free', 9]] },
  ], { opus: 8, sonnet: 2 })
  assert.deepEqual(out, [[1, 'orchestrator', 'opus', 6], [2, 'implement', 'opus', 2], [3, 'implement', 'sonnet', 2]])
  assert.equal(out.reduce((n, r) => n + r[3], 0), 10) // nothing is added to or lost from the recorded total
})
