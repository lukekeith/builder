import test from 'node:test'
import assert from 'node:assert/strict'
import { approved } from '../approved.js'
import { VIEWS } from '../index.js'
import { barWith, whichOf } from './which.js'

test('which view Run draws', () => {
  const on = (run, all = true) => whichOf({ shared: true, run, kind: 'all', all }),
    alone = (kind, all = true) => whichOf({ shared: false, run: null, kind, all })
  const fleet = { kind: 'fleet', id: 'r' },
    run = { kind: 'run', ids: ['h'] }
  assert.deepEqual([on(null), on(fleet), on(run), on(null, false)], ['all', 'fleet', 'session', 'fleet'])
  assert.deepEqual(
    ['all', 'fleet', 'session', 'run'].map((k) => alone(k)),
    ['all', 'fleet', 'session', 'session'],
  )
  assert.equal(alone('all', false), 'fleet')
})
test('Run can pick only while Running now is approved', () => {
  assert.deepEqual(VIEWS.run.provides, approved.includes('running-now') ? ['run'] : [])
})
test('the button stays whatever the view inside says', () => {
  const told = [],
    all = { text: 'All running' },
    other = { icon: 'x' }
  const bar = barWith({ set: (v) => told.push(v) }, all)
  bar.set({ stats: [], tools: [other] })
  bar.set({})
  assert.deepEqual(told, [{ stats: [], tools: [all, other] }, { tools: [all] }])
})
