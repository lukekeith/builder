import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../../core/store.mjs'
import { ownersOf } from '../../web/owners.mjs'
import { focusOf } from '../focus.mjs'
import { kpisView } from './index.mjs'
import { ROWS, rowsOf, doneTasks, beganAt } from './rows.mjs'

test('rows are read when first asked, and once in a build', () => {
  const s = new Store(':memory:'),
    sent = [],
    all = s.all.bind(s)
  s.all = (text, ...args) => {
    sent.push(text)
    return all(text, ...args)
  }
  const of = rowsOf(s, { now: 77, commits: [], lasting: [] })
  assert.deepEqual(sent, [])
  for (const name of [...Object.keys(ROWS), ...Object.keys(ROWS)]) of(name)
  assert.ok(sent.length)
  assert.deepEqual(
    sent.filter((q, i) => sent.indexOf(q) !== i),
    [],
  )
})

test('a task is done once, by who was last at it, and not while it may still be going', () => {
  const r = (id, b, more) => ({ id, b, p: 'p', f: 'cart', parent: null, task: 'T1', role: 'implement', ...more })
  const done = doneTasks(
    [
      r('a', 10),
      r('b', 30),
      r('c', 30),
      r('d', 20),
      r('e', 40, { role: 'fix' }),
      r('f', 999999, { task: 'T2' }),
      r('g', 5, { f: null, parent: 's1' }),
    ],
    1000000,
  )
  assert.deepEqual(
    [...done],
    [
      ['p|cart|T1', { id: 'c', at: 30 }],
      ['p|s1|T1', { id: 'g', at: 5 }],
    ],
  )
})

test('when the monitor began is worked out, and never written here', () => {
  const s = new Store(':memory:')
  assert.equal(beganAt(s, 77), 77)
  s.put('project', { id: 'p', identity: 'p', name: 'p' })
  s.run('update change set at = 50')
  kpisView(s, { now: 77 })
  assert.deepEqual([beganAt(s, 77), s.meta('first_read')], [50, null])
  s.meta('first_read', 40)
  assert.equal(beganAt(s, 77), 40)
})

test('where the time went goes by when the monitor began, before that is written down', () => {
  const s = new Store(':memory:')
  s.put('project', { id: 'p', identity: 'p', name: 'p' })
  s.run('update change set at = 50')
  const focus = focusOf(s, { agents: ownersOf(s).agents, now: Date.parse('2026-12-29T12:00:00.000Z') })
  assert.equal(focus[90].had.time, true)
})
