import test from 'node:test'
import assert from 'node:assert/strict'
import { folded, groupsOf, huesOf, ranked, REST, stacked } from './bars.js'
import { busiest } from './heat.js'
import { INK } from './palette.js'
import { HUES, WORK } from './work.js'

const row = (project, feature, tokens, was) => ({ project, feature, work: 'building', model: null, tokens, was })
const ROWS = [
  row('one', 'a', 10, { tokens: 4 }),
  row('one', null, 5, {}),
  row('two', 'a', 30, { tokens: 6 }),
  row('gone', null, undefined, { tokens: 9 }),
]
test('what is ranked: the largest first, with what each was before', () => {
  const r = ranked(ROWS, { by: 'project', measure: 'tokens', had: { tokens: true } })
  assert.deepEqual(
    r.list.map((g) => [g.name, g.value, g.prev]),
    [
      ['two', 30, 6],
      ['one', 15, 4],
    ],
  )
  assert.deepEqual([r.sum, r.was], [45, 19]) // one with nothing now still counts for the period before
  const f = ranked(ROWS, { by: 'feature', measure: 'tokens' })
  // features of one name in two projects are two, and work for none is in no total
  assert.deepEqual([f.list.map((g) => g.key), f.sum, f.was], [['two|a', 'one|a'], 40, null])
  assert.equal(ranked(ROWS, { by: 'model', measure: 'tokens' }).list[0].name, 'not recorded')
})
test('what there is no room for is one bar', () => {
  const { list } = ranked(ROWS, { by: 'project', measure: 'tokens', had: { tokens: true } })
  assert.equal(folded(list, 2), list)
  assert.deepEqual(folded(list, 1), [{ key: REST, name: '2 more', project: null, value: 45, prev: 10 }])
})
test('a day is in parts: the largest, and the rest', () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ name: `p${i}`, v: [9 - i, 1] }))
  const s = stacked(rows, 6)
  assert.deepEqual([s.length, s[6].key, s[6].v], [7, REST, [6, 3]])
  assert.equal(stacked(rows.slice(0, 7), 6).length, 7) // one more is itself, not the rest
})
test('a thing keeps its colour from one period to another, and no two of the largest share one', () => {
  const all = ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    long = huesOf('project', all, all),
    week = huesOf('project', all, ['g', 'c', 'a'])
  assert.equal(week('c'), long('c'))
  assert.equal(week('a'), HUES[0])
  assert.equal(new Set(['g', 'c', 'a'].map(week)).size, 3)
  assert.equal(long('g'), INK.queued)
  assert.equal(huesOf('work', [], [])('building'), WORK.building)
})
test('what a figure can be grouped by', () => {
  assert.deepEqual(groupsOf('tokens'), ['project', 'feature', 'work', 'model'])
  assert.deepEqual(groupsOf('tokens', true), ['project', 'work', 'model'])
  assert.deepEqual(groupsOf('commits'), ['project'])
})
test('the busiest hours in a row, over midnight too', () => {
  const xs = new Array(24).fill(0)
  xs[23] = 5
  xs[0] = 4
  xs[12] = 6
  assert.deepEqual(busiest(xs, 2), { from: 23, sum: 9 })
})
