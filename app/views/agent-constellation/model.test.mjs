import test from 'node:test'
import assert from 'node:assert/strict'
import { modelOf, standing } from './model.js'

const MIN = 60000,
  A = Date.UTC(2026, 11, 3, 9),
  about = { project: 'sample-shop', color: '#fff', read: A + 60 * MIN, live: A + 60 * MIN, off: [] },
  none = { stops: [], several: true }
const session = { id: 's1', name: 'Tidy up', alone: true, a: A, b: A + 50 * MIN, open: true, runs: [] },
  rows = [
    {
      id: 's1',
      parent: null,
      role: 'orchestrator',
      what: 'session',
      feature: 'Tidy up',
      a: A,
      b: A,
      ev: [70, 2, 1, 90, 2, 1],
    },
    {
      id: 'x',
      parent: 's1',
      role: 'review',
      what: 'review',
      feature: 'Tidy up',
      a: A,
      b: A + 20 * MIN,
      ev: [30, 0, 1],
    },
  ]

test('a session stays where it is, and tells its own calls apart from its agents’', () => {
  const model = modelOf(session, rows, { ...about, name: 'session:s1', label: 'Tidy up' }),
    early = standing(model, A + 2 * MIN, none),
    late = standing(model, A + 40 * MIN, none)
  assert.deepEqual([early.level, late.level, late.merged, late.ahead.length], [0.5, 0.5, false, 0])
  assert.deepEqual([early.rate, late.rate], [2, 0])
  assert.equal(early.line, 'sample-shop · session')
  assert.equal(early.agents[0].feature, 'session:s1')
  assert.ok(late.agents[0].p < early.agents[0].p)
  assert.deepEqual([early.agents[0].live, late.agents[0].live], [true, false])
  assert.equal(standing(model, A + 200 * MIN, none).agents.length, 0, 'two hours after it ended it is gone')
})

test('what the list of what is running says of it counts', () => {
  const model = modelOf(session, rows, about),
    at = (state) => standing(model, A + 30 * MIN, { ...none, row: { state } })
  assert.deepEqual([at('over').over, at('over').word, at('over').going], [true, 'done', false])
  assert.ok(at('asks').stop)
  assert.equal(at('going').stop, null)
})

test('a feature that waits before any run of it is on record is there, and nothing is made up', () => {
  const f = { id: 'p/gift-cards', name: 'gift-cards', a: A, b: A, open: true, runs: [], size: null },
    it = standing(modelOf(f, [], about), A + MIN, { ...none, row: { state: 'asks' } })
  assert.deepEqual([it.level, it.ahead, it.agents, it.merged], [0, [], [], false])
  assert.ok(it.stop)
})
