import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleDb } from '../sample.mjs'
import { ownersOf } from '../web/owners.mjs'
import { focusOf } from './focus.mjs'
import { DAYS, daysView } from './shares.mjs'

const NOW = Date.now(),
  sum = (l) => l.reduce((a, b) => a + b, 0),
  whole = (d, dim) => sum(d.rows[dim].flatMap((r) => r.v))
test('the bars of a period add up to what the treemap says of it, however they are split', () => {
  const db = sampleDb(NOW),
    map = focusOf(db, { agents: ownersOf(db).agents, now: NOW, commits: db.commits })
  for (const days of [1, 7, 30, 90])
    for (const id of DAYS) {
      const d = daysView(db, id, { days, now: NOW, commits: db.commits }),
        want = sum(map[days].rows.map((r) => r[id === 'active-time' ? 'time' : id] ?? 0)),
        got = whole(d, 'project'),
        near = Math.max(0.05, want * 0.001)
      assert.ok(d.rows.project.every((r) => r.v.length === d.at.length))
      // a file changed on two days is a different file on each of them, and one over both
      if (id === 'files-changed') assert.ok(got >= want - near, `${id} ${days}: ${got}, under ${want}`)
      else assert.ok(Math.abs(got - want) <= near, `${id} ${days}: ${got}, not ${want}`)
      for (const dim of ['work', 'model']) assert.ok(Math.abs(whole(d, dim) - got) <= near, `${id} by ${dim}`)
    }
  assert.ok(daysView(db, 'active-time', { days: 7, now: NOW }).at.length === 7)
  db.meta('untallied', 2)
  assert.equal(daysView(db, 'test-runs', { now: NOW }).reading, true)
  assert.equal(daysView(db, 'tokens', { now: NOW }).reading, false)
  db.close()
})
