import test from 'node:test'
import assert from 'node:assert/strict'
import { read, write, withParam, exampleOf } from './state.js'
import { codeFor } from './code.js'
import { LISTED } from '../../lib/views.js'

const KPIS = LISTED.find((s) => s.name === 'kpis')
test('what is shown is kept in the address, and an old link still works', () => {
  assert.deepEqual(read('#kpis'), {
    tab: 'viz',
    id: 'kpis',
    mode: 'full',
    size: null,
    docs: false,
    amount: null,
    preset: null,
    params: {},
    panel: {},
  })
  for (const h of [
    '#kpis',
    '#kpis?mode=grid&docs&o.period=30&o.set=usage',
    '#fleet-run?mode=grid&size=tall',
    '#kpis?mode=configure&size=900x420&preset=1a2b3c4d&o.period=30&p.title=Mine&p.live=off&p.bar=bottom',
    '#grid:fleet-watch',
    '#components:button',
  ])
    assert.equal(write(read(h)), h)
  assert.equal(read('#nothing').id, 'river')
  assert.equal(read('').id, 'river')
  assert.equal(read('#grid:nothing').tab, 'grids')
  assert.deepEqual([read('#components:nothing').tab, read('#components:nothing').id], ['components', 'badge'])
})
test("a setting that is the view's own default is not kept", () => {
  assert.deepEqual(withParam(KPIS, {}, 'period', '30'), { period: '30' })
  assert.deepEqual(withParam(KPIS, { period: '30', set: 'usage' }, 'period', '7'), { set: 'usage' })
})
test('which example is on show', () => {
  const ex = [{ params: {} }, { params: { a: '1', b: '2' } }]
  assert.deepEqual([exampleOf(ex, {}), exampleOf(ex, { b: '2', a: '1' }), exampleOf(ex, { a: '1' })], [0, 1, -1])
})
test('the code is of what is on show', () => {
  const [cell, frame, feed] = codeFor(KPIS, { period: '30', set: "it's" }, ['kpis', 'waits'])
  assert.equal(cell.text, "{ m: id('kpis'), params: { period: '30', set: 'it\\'s' } }")
  assert.match(frame.text, /m=kpis&amp;period=30/)
  assert.equal(
    feed.text,
    "export async function mount(panel) {\n  panel.data.watch('kpis', (d) => …)\n  const waits = await panel.data.read('waits')\n}",
  )
  assert.equal(codeFor({ ...KPIS, options: undefined }, {}).length, 1)
})
test('how many there are of what a view shows is in the address, none of them too', () => {
  for (const n of [0, 24]) assert.equal(read(write({ ...read('#test-runs'), amount: n })).amount, n)
  for (const odd of ['', '-3', 'x', '99999']) assert.equal(read(`#test-runs?n=${odd}`).amount, null)
  assert.equal(write(read('#test-runs')), '#test-runs')
})
