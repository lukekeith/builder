import test from 'node:test'
import assert from 'node:assert/strict'
import { FEEDS, check } from '../../app/lib/feeds.js'
import { sampleDb } from '../sample.mjs'
import * as V from './views.mjs'
import { projectOf, projects } from './work.mjs'
import { focusOf } from './focus.mjs'
import { kpisView } from './kpis/index.mjs'
import { tokensView, tokensNow, agentsNow } from './tokens.mjs'
import { statesOf } from '../web/states.mjs'
import { ownersOf } from '../web/owners.mjs'
import { testsView } from '../testruns/tests.mjs'
import { hoursOf } from './hours.mjs'
import { MEASURES, measureView } from './measures.mjs'
import { DAYS, daysView } from './shares.mjs'

const bad = (id, data) => {
  assert.ok(data, id)
  return check(FEEDS[id], data)
    .filter((r) => r.state === 'missing' || r.state === 'wrong')
    .map((r) => `${id} ${r.at}: ${r.state} ${r.got ?? ''}`)
}
test('what the monitor sends is what its description says', async () => {
  const db = sampleDb(),
    { agents } = ownersOf(db),
    work = V.workView(db),
    fleets = projects(db).filter((p) => p.fleet_runs),
    out = []
  out.push(...bad('work', work), ...bad('projects', projects(db)))
  for (const p of fleets) {
    const at = projectOf(db, p.id)
    out.push(
      ...bad('fleet', V.fleetView(db, at)),
      ...bad('activity', V.activityView(db, at)),
      ...bad('spend', V.spendView(db, at)),
    )
  }
  for (const k of ['session', 'run'])
    for (const u of work.units.filter((x) => x.k === k).slice(0, 12))
      out.push(...bad('session', V.sessionView(db, [u.id])))
  const now = Date.now()
  out.push(
    ...bad('kpis', kpisView(db, { now, commits: [now - 1000] })),
    ...bad('focus', focusOf(db, { agents, now, commits: db.commits })),
    ...bad('tokens', tokensView(db, now)),
    ...bad('tokensNow', tokensNow(db, now)),
    ...MEASURES.flatMap((of) => bad('measure', measureView(db, of, { now }))),
    ...DAYS.flatMap((of) => bad('days', daysView(db, of, { now, commits: db.commits }))),
    ...bad('hours', hoursOf(db, { now, commits: db.commits })),
    ...bad('agents', agentsNow(db, now)),
    ...bad('tests', testsView(db, now)),
  )
  const waits = await statesOf(db, { agents }).waits?.make?.()
  if (waits) out.push(...bad('waits', waits))
  assert.deepEqual(out, [])
  const met = check(FEEDS.work, work).filter((r) => r.state === 'met').length
  assert.ok(met > 20, `${met} fields of work have something in them`)
  db.close()
})
test('a field that is gone, of another type, or with nothing to look at', () => {
  const feed = {
    fields: [
      { at: 'a[].t', type: 'time' },
      { at: 'a[].n', type: 'number', nullable: true },
      { at: 'b', type: 'text' },
      { at: 'c', type: 'flag', optional: true },
      { at: 'm{}.x', type: 'one of', values: ['p', 'q'] },
    ],
  }
  const states = (d) => check(feed, d).map((r) => r.state)
  assert.deepEqual(states({ a: [{ t: 1.8e12, n: null }], b: 'x', m: { k: { x: 'q' } } }), [
    'met',
    'met',
    'met',
    'none',
    'met',
  ])
  assert.deepEqual(states({ a: [{ t: 5, n: 1 }, { n: 'x' }], c: 1, m: { k: { x: 'z' } } }), [
    'wrong',
    'wrong',
    'missing',
    'wrong',
    'wrong',
  ])
  assert.deepEqual(states({ a: [], b: 'x', m: {} }), ['none', 'none', 'met', 'none', 'none'])
  assert.equal(states({ a: [{ n: 1 }], b: 'x', m: {} })[0], 'missing')
  for (const junk of [null, undefined, 0, 'x', [], { a: 3, m: null }, { a: [null, 4] }])
    assert.equal(states(junk).length, 5)
})
test('a session says when its last tool call was; thinking is none, and no other work says it', () => {
  const db = sampleDb(),
    units = V.workView(db).units,
    s = units.find((u) => u.k === 'session' && u.last)
  assert.equal(
    s.last,
    db.get("select max(at) t from call where agent_id = ? and at <= ? and at >= ? and band <> 'think'", s.id, s.b, s.a)
      .t,
  )
  assert.ok(units.every((u) => u.k === 'session' || !('last' in u)))
})
