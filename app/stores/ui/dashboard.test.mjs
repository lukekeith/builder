import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as mobx from '../../vendor/mobx.esm.js'
import { Dashboards } from '../domain/dashboards.js'
import { Dashboard } from './dashboard.js'

const SAVED = {
  title: 'One',
  rev: 3,
  layout: { split: 'row', sizes: [1, 1], parts: [{ panel: 'a' }, { panel: 'b' }] },
  panels: { a: { id: 'a', viz: 'x', config: {} }, b: { id: 'b', viz: 'y', config: {} } },
}
function open(saved = structuredClone(SAVED)) {
  const sent = [],
    server = {
      send: async (how, path, body) => {
        sent.push([how, path, body])
        return { ok: true, status: 200, body: { id: 'made', rev: 4 } }
      },
      leave: (path, body) => sent.push(['LEAVE', path, body]),
    }
  let loads = 0
  const board = new Dashboard(new Dashboards(server), {
    by: 'me',
    id: saved ? 'one' : 'new',
    saved,
    list: [
      { id: 'one', title: 'One' },
      { id: 'two', title: 'Two' },
    ],
    again: () => {
      loads++
    },
  })
  return { board, sent, loads: () => loads }
}
const layoutOf = (l) => JSON.stringify(l)

test('a name given is seen by whoever watches the tabs, and written', async () => {
  const { board, sent } = open(),
    seen = []
  mobx.autorun(() => seen.push(board.all.map((d) => d.title).join()))
  board.rename('Uno')
  await new Promise(setImmediate)
  assert.deepEqual(seen, ['One,Two', 'Uno,Two'])
  assert.deepEqual(sent, [['PATCH', '/api/dashboards/one', { title: 'Uno', by: 'me', rev: 3 }]])
})
test('what is not yet written is sent on leaving', () => {
  const { board, sent } = open()
  board.cells[0].picks = { by: 'day' }
  board.changed('picks', board.cells[0])
  board.leave()
  assert.deepEqual(sent, [['LEAVE', '/api/panels/a', { picks: { by: 'day' }, by: 'me' }]])
})
test('a change made elsewhere is taken, or has the page loaded again', () => {
  const { board, loads } = open(),
    row = { title: 'One', layout: layoutOf(SAVED.layout), rev: 5 }
  board.take({ entity: 'dashboard', op: 'put', id: 'one', data: { ...row, title: 'mine', by: 'me' } })
  assert.equal(loads(), 0)
  board.take({ entity: 'dashboard', op: 'put', id: 'one', data: row })
  assert.equal(loads(), 0)
  assert.equal(board.rev, 5)
  board.take({
    entity: 'panel',
    op: 'put',
    id: 'a',
    data: { viz: 'x', config: '{}', picks: '{"by":"week"}', memory: null },
  })
  assert.equal(loads(), 0)
  assert.deepEqual(board.cells[0].picks, { by: 'week' })
  board.take({ entity: 'panel', op: 'put', id: 'a', data: { viz: 'z', config: '{}' } })
  assert.equal(loads(), 1)
  board.take({ entity: 'dashboard', op: 'put', id: 'one', data: { ...row, title: 'Other' } })
  assert.equal(loads(), 2)
  assert.equal(board.take({ entity: 'dashboard', op: 'del', id: 'one' }), 'gone')
})
test('a draft writes nothing until it is made', async () => {
  const { board, sent } = open(null)
  assert.equal(board.draft, true)
  assert.equal(board.all.length, 3)
  board.rename('Third')
  board.keepFocus({ project: 'p' })
  board.leave()
  assert.deepEqual(sent, [])
  assert.equal(await board.make({ layout: {} }), 'made')
  assert.deepEqual(
    sent.map(([how, path]) => `${how} ${path}`),
    ['POST /api/dashboards', 'PATCH /api/dashboards/made'],
  )
})
