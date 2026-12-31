import assert from 'node:assert/strict'
import { test } from 'node:test'
import { without } from '../../lib/layout.js'
import { Dashboards } from '../domain/dashboards.js'
import { Dashboard } from './dashboard.js'
import { Held } from './held.js'

const LAYOUT = { split: 'row', sizes: [1, 1], parts: [{ panel: 'a' }, { panel: 'b' }] },
  panel = (id) => ({ id, viz: 'x', title: null, config: {}, pin: null, bar: 'top', live: true, fixed: null })
const saved = () => structuredClone({ title: 'One', rev: 3, layout: LAYOUT, panels: { a: panel('a'), b: panel('b') } })

test('a change put back is no change', () => {
  const held = new Held(saved())
  held.panel('a', { viz: 'x', config: {}, title: null, pin: null, bar: 'top', live: 1 })
  held.layout(structuredClone(LAYOUT))
  assert.equal(held.changed, false)
  held.panel('a', { title: 'Mine', live: 0 })
  assert.equal(held.changed, true)
  assert.equal(held.over.panels.a.title, 'Mine')
  assert.equal(held.over.panels.a.live, false)
  held.panel('a', { title: null, live: 1 })
  assert.equal(held.changed, false)
})
test('a panel taken away is not written to, and the size of the one left is its own', () => {
  const held = new Held(saved())
  held.panel('b', { title: 'Gone' })
  held.layout({ panel: 'a', fixed: 300 })
  assert.deepEqual(held.writes, { panels: [['a', { fixed: 300 }]], layout: { panel: 'a' } })
})
test('kept over a reload, but for a layout that was changed elsewhere since', () => {
  const held = new Held(saved())
  held.panel('a', { title: 'Mine' })
  held.layout({ panel: 'a' })
  const kept = JSON.parse(JSON.stringify(held))
  assert.deepEqual(new Held(saved(), kept).writes, held.writes)
  const other = saved()
  other.layout.sizes = [2, 1]
  assert.deepEqual(new Held(other, kept).writes, { panels: [['a', { title: 'Mine' }]], layout: null })
})

function open(answer = { ok: true, status: 200, body: { rev: 4 } }, held = null) {
  const sent = [],
    server = {
      send: async (how, path, body) => {
        sent.push([path, body])
        return answer
      },
      leave() {},
    }
  const board = new Dashboard(new Dashboards(server), {
    by: 'me',
    id: 'one',
    saved: saved(),
    list: [{ id: 'one', title: 'One' }],
    again() {},
    held,
  })
  return { board, sent }
}
test('while a dashboard holds its changes none is written, then all of them are', async () => {
  const { board, sent } = open(),
    told = []
  board.hold((h) => told.push(h.changed))
  assert.equal(board.unsaved, false)
  assert.equal((await board.panel('a', { title: 'Mine' })).ok, true)
  board.tree.sizes = [3, 1]
  board.changed('sizes')
  assert.deepEqual(sent, [])
  assert.deepEqual(told, [true, true])
  assert.equal(board.unsaved, true)
  assert.equal((await board.save()).ok, true)
  assert.deepEqual(sent, [
    ['/api/panels/a', { title: 'Mine', by: 'me' }],
    ['/api/dashboards/one', { layout: { ...LAYOUT, sizes: [3, 1] }, by: 'me', rev: 3 }],
  ])
  assert.equal(board.unsaved, false)
  await board.panel('a', { title: 'After' })
  assert.equal(sent.length, 3) // no longer held: written as it is made
})
test('a panel taken out of the layout on show is a change to the saved one', () => {
  const { board } = open()
  let kept = null
  board.hold((h) => (kept = JSON.parse(JSON.stringify(h))))
  board.relayout(without(board.tree, board.cells[1]))
  assert.deepEqual([kept.from, kept.layout], [LAYOUT, { panel: 'a' }])
})
test('what could not be saved is still held', async () => {
  const { board } = open({ ok: false, status: 0, body: null })
  board.hold()
  await board.panel('a', { title: 'Mine' })
  assert.equal((await board.save()).ok, false)
  assert.equal(board.unsaved, true)
})
test('a dashboard opened with changes held is drawn with them', () => {
  const { board } = open(undefined, { from: LAYOUT, layout: { panel: 'b' }, panels: { b: { title: 'Mine' } } })
  assert.deepEqual(
    board.cells.map((c) => [c.id, c.title]),
    [['b', 'Mine']],
  )
  assert.equal(board.unsaved, true)
})
