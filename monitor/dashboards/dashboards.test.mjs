// The owner of the dashboards and their panels, over a store of its own.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../core/store.mjs'
import { Dashboards } from './dashboards.mjs'

test('a dashboard is made and removed through its owner, over a store of its own', () => {
  const d = new Dashboards(new Store(':memory:')),
    one = d.ensureFirst({ start: { m: 'empty' } })
  assert.deepEqual([d.ensureFirst({ start: { m: 'empty' } }), d.remove(one.id)], [null, 'last'])
  assert.deepEqual([d.create({ from: one.id }).title, d.remove(one.id)], ['Fleet watch copy', true])
})
