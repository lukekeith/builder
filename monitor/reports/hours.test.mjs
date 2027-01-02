import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleDb } from '../sample.mjs'
import { bucketsOf } from '../../app/lib/buckets.js'
import { hoursOf, WHEN } from './hours.mjs'
import { kpisView } from './kpis/index.mjs'

const NOW = Date.now(),
  sum = (l) => l.flat().reduce((a, b) => a + b, 0)
test('the hours of a week add up to what the KPI says of it', () => {
  const db = sampleDb(NOW),
    { kpis } = kpisView(db, { now: NOW, commits: db.commits?.map(([t]) => t) ?? null }),
    h = hoursOf(db, { now: NOW, commits: db.commits }),
    from = h.hours.at.findIndex((t) => t >= bucketsOf(7, NOW).at[0])
  for (const id of WHEN.filter((x) => x !== 'failed-steps')) {
    const got = sum(h.hours.v[id].slice(from)),
      want = kpis[id][7].cur ?? 0
    assert.ok(Math.abs(got - want) <= Math.max(0.05, want * 0.001), `${id}: ${got}, not ${want}`)
  }
  assert.ok(h.hours.v['active-time'].flat().every((v) => v <= 1.0001)) // an hour is an hour at most
  assert.ok(WHEN.every((id) => sum(h.hours.v[id]) > 0 && h.tens.v[id].length === 144))
  db.meta('untallied', 2)
  assert.deepEqual(hoursOf(db, { now: NOW }).reading, ['lines-added', 'test-runs', 'failed-steps'])
  db.close()
})
