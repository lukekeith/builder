import test from 'node:test'
import assert from 'node:assert/strict'
import { misfits } from './misfits.mjs'
import { listed } from './approval.mjs'
import { viz } from '../testing.mjs'

const VIEWS = await listed(),
  of = () => {
    const said = []
    return {
      said,
      ...misfits(
        () => VIEWS,
        (t) => said.push(t),
      ),
    }
  }
test('a setting that does not fit its view is written down, and one that does is not', () => {
  const m = of()
  m.panel(viz('tokens'), { period: '7', by: 'model', elsewhere: 'x' }, 'panel a')
  assert.deepEqual(m.said, [])
  m.panel(viz('tokens'), { period: 'soon' }, 'panel a')
  assert.equal(m.said.length, 1)
  assert.match(m.said[0], /panel a: tokens period: “soon”/)
  m.panel('99-other', { period: 'soon' }, 'panel b')
  assert.equal(m.said.length, 1) // a view it does not know is not checked
})
test('and so in a layout, however deep', () => {
  const m = of()
  m.tree(
    {
      split: 'row',
      parts: [
        { m: viz('fleet-run'), params: { rows: 'auto' } },
        { split: 'col', parts: [{ m: viz('fleet-run'), params: { rows: 'many' } }, { m: 'empty' }] },
      ],
    },
    'a new dashboard',
  )
  assert.equal(m.said.length, 1)
  m.tree(null, 'nothing')
  m.tree({ m: viz('fleet-run') }, 'one')
  assert.equal(m.said.length, 1)
})
