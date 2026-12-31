import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawnOf, leaves, resize, savedOf, sizesOf, without } from './layout.js'

const panels = Object.fromEntries(['a', 'b', 'c'].map((id) => [id, { id, viz: `v-${id}`, config: { k: id } }]))
const saved = () => ({
  split: 'row',
  sizes: [60, 40],
  parts: [{ panel: 'a' }, { split: 'col', sizes: [50, 50], parts: [{ panel: 'b' }, { panel: 'c' }], ties: [true] }],
})
const tree = () => drawnOf(saved(), panels),
  at = (t, id) => leaves(t).find((n) => n.id === id)

test('a layout is saved as it was read', () => {
  assert.deepEqual(savedOf(tree()), saved())
  assert.deepEqual(
    leaves(tree()).map((n) => n.m),
    ['v-a', 'v-b', 'v-c'],
  )
})
test('a panel taken off leaves its room to the others, and a pair of one is that one', () => {
  const t = tree()
  assert.deepEqual(without(t, at(t, 'b')), {
    split: 'row',
    sizes: [60, 40],
    parts: [{ panel: 'a' }, { panel: 'c', fixed: null }],
  })
  const one = drawnOf({ panel: 'a' }, panels)
  assert.equal(without(one, one), null)
})
test('the size of a panel is that of the part of the split it sits in', () => {
  const t = tree(),
    z = sizesOf(t, at(t, 'b'), 1000, 500)
  assert.equal(z.row.text, '40%')
  assert.equal(z.row.shared, true)
  assert.equal(z.col.text, '50%')
  assert.equal(z.col.shared, false)
  assert.equal(sizesOf(t, at(t, 'a'), 1000, 500).col, null)
})
test('a part is held to pixels, or given a share of the dashboard', () => {
  const t = tree()
  resize(sizesOf(t, at(t, 'a'), 1000, 500).row, { value: 300, unit: 'px' })
  assert.equal(at(t, 'a').fixed, 300)
  resize(sizesOf(t, at(t, 'a'), 1000, 500).row, { value: 25, unit: '%' })
  assert.equal(at(t, 'a').fixed, null)
  assert.deepEqual(t.sizes, [25, 75])
})
