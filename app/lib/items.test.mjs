import assert from 'node:assert/strict'
import { test } from 'node:test'
import { itemsOf, asRun, itemOf, marked, middleOf, turnTo } from './items.js'

const M = 60000,
  B = 1e12,
  at = (m) => B + m * M
const unit = (id, a, b, o = {}) => ({
  id,
  p: 0,
  k: 'session',
  title: 'Fix',
  feature: null,
  a: at(a),
  b: at(b),
  n: 5,
  ...o,
})
const work = {
  projects: ['shop'],
  ids: ['p1'],
  units: [
    unit('s1', 0, 10),
    unit('s1/agent-1', 2, 8, { k: 'agent' }),
    unit('s1', 15, 30),
    unit('s1', 60, 70),
    unit('r1', 100, 110, { k: 'run', feature: 'cart-totals' }),
    unit('r2', 120, 130, { k: 'run', feature: 'cart-totals' }),
    unit('r3', 205, 215, { k: 'run', feature: 'login' }),
  ],
  fleets: [{ id: 'f1', p: 0, a: at(200), b: at(240), feats: ['login'], open: true }],
}

test('stretches close together are one item', () => {
  assert.deepEqual(
    itemsOf(work).map((i) => [i.k, i.title, i.ids ?? i.id, i.n ?? null, i.a, i.b]),
    [
      ['fleet', null, 'f1', null, at(200), at(240)],
      ['run', 'Cart totals', ['r1', 'r2'], 2, at(100), at(130)],
      ['session', 'Fix', ['s1'], 1, at(60), at(70)],
      ['session', 'Fix', ['s1'], 2, at(0), at(30)],
    ],
  )
})
// D16, D18
test('what is picked is found again', () => {
  const items = itemsOf(work)
  for (const it of items) assert.equal(itemOf(items, asRun(it)), it)
  assert.equal(itemOf(items, { kind: 'run', ids: ['r2'], at: 1 }), items[1]) // begun elsewhere, and the same run
  assert.deepEqual(marked(items, [asRun(items[3]), asRun(items[0])]), { key: items[3].key, more: ['fleet:f1'] })
  assert.deepEqual(marked(items, []), { key: null, more: [] })
})
// D22
test('the clock moves only to a fleet run not drawn', () => {
  const H = 60,
    fleet = (id, a, b, p = 0) => ({ k: 'fleet', id, p, a: at(a), b: at(b) }),
    [old, last, other] = [fleet('old', 0, 4 * H), fleet('last', 50 * H, 52 * H), fleet('other', 60 * H, 61 * H, 1)],
    when = { items: [old, last, other], now: at(100 * H), live: at(100 * H), span: null }
  assert.equal(turnTo(last, when), null)
  assert.deepEqual(turnTo(old, when), { at: at(2 * H), end: at(4.5 * H) })
  assert.equal(turnTo(old, { ...when, now: at(3 * H) }), null) // the clock is there already
  assert.equal(middleOf(fleet('x', 98 * H, 100 * H), when).end, null)
})
