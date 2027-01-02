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

test('lines held to one another stay so in a ready-made dashboard, one taken whole, and a copy', () => {
  const d = new Dashboards(new Store(':memory:')),
    side = { split: 'col', sizes: [60, 40], parts: [{ m: 'empty' }, { m: 'empty' }] },
    tree = { split: 'row', sizes: [50, 50], parts: [{ ...side, ties: ['1:0'] }, side] },
    held = (id) => d.get(id).layout.parts.map((p) => p.ties)
  const made = d.create({ tree }),
    other = d.create()
  d.patch(other.id, { tree })
  for (const one of [made, other, d.create({ from: made.id })]) assert.deepEqual(held(one.id), [['1:0'], undefined])
})
