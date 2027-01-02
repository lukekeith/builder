import test from 'node:test'
import assert from 'node:assert/strict'
import { check, unknown } from './options.js'
import { VIEWS } from '../views/index.js'
import { GRIDS } from '../lib/grids.js'
import { approved } from '../views/approved.js'

// what is given to people ready-made: the starting dashboards, and the docs' examples, which are presets too
const of = (id) => Object.values(VIEWS).find((v) => v.id === id),
  leaves = (n) => (n.parts ? n.parts.flatMap(leaves) : [n]),
  SHIPPED = GRIDS.flatMap((g) => leaves(g.layout).map((c) => ({ from: g.id, view: c.m, config: c.params ?? {} })))
for (const id of Object.keys(VIEWS))
  for (const e of (await import(`../views/${id}/docs.js`)).default.examples)
    SHIPPED.push({ from: `${id}: ${e.name}`, view: VIEWS[id].id, config: e.params })

test('everything shipped fits', () => {
  assert.ok(SHIPPED.length > 40)
  for (const { from, view, config } of SHIPPED) {
    assert.deepEqual(check(of(view), config), [], from)
    assert.deepEqual(unknown(of(view), config), [], from)
  }
})

test('a ready-made dashboard has only views a dashboard may use, and an id of its own', () => {
  for (const g of GRIDS) for (const c of leaves(g.layout)) assert.ok(approved.includes(of(c.m).name), `${g.id}: ${c.m}`)
  assert.equal(new Set(GRIDS.map((g) => g.id)).size, GRIDS.length)
})
