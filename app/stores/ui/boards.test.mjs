import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as mobx from '../../vendor/mobx.esm.js'
import { Dashboards } from '../domain/dashboards.js'
import { Boards } from './boards.js'

const LIST = [
  { id: 'one', title: 'One' },
  { id: 'two', title: 'Two' },
]
const saved = (id, more = {}) => ({
  id,
  title: id === 'one' ? 'One' : 'Two',
  rev: 3,
  focus: null,
  layout: { split: 'row', sizes: [1, 1], parts: [{ panel: `${id}-a` }, { panel: `${id}-b` }] },
  panels: {
    [`${id}-a`]: { id: `${id}-a`, viz: 'x', config: {} },
    [`${id}-b`]: { id: `${id}-b`, viz: 'y', config: {} },
  },
  ...more,
})
const settled = () => new Promise((yes) => setTimeout(yes, 15))
function page(answers = { one: saved('one'), two: saved('two') }) {
  const sent = [],
    heard = new Map(),
    told = []
  let held = null
  const server = {
    send: async (how, path, body) => {
      sent.push(body ? [how, path, body] : [how, path])
      if (held) await held
      const d = answers[path.split('/').at(-1)]
      if (how === 'GET') return d ? { ok: true, status: 200, body: structuredClone(d) } : { ok: false, status: 404 }
      return { ok: true, status: 200, body: { rev: 4 } }
    },
    leave: (path, body) => sent.push(['LEAVE', path, body]),
  }
  const feeds = { on: (topic, fn) => (heard.set(topic, fn), () => heard.delete(topic)) }
  const boards = new Boards(new Dashboards(server), feeds, {
    by: 'me',
    list: LIST,
    again: () => told.push('again'),
    gone: () => told.push('gone'),
    soon: 1,
  })
  return {
    boards,
    sent,
    told,
    answers,
    heard,
    hold: () => {
      let go
      held = new Promise((yes) => (go = yes))
      return () => ((held = null), go())
    },
    gets: () => sent.filter(([how]) => how === 'GET').map(([, path]) => path.split('/').at(-1)),
  }
}

test('once they are here, going from one to another asks the monitor for nothing', async () => {
  const p = page(),
    open = []
  await p.boards.warm(['one', 'two'])
  p.hold() // it answers no more
  mobx.autorun(() => open.push(p.boards.now?.id))
  for (const id of ['one', 'two', 'one']) p.boards.show(id)
  assert.deepEqual(open, [undefined, 'one', 'two', 'one'])
  assert.equal(p.boards.now.cells.length, 2)
  assert.deepEqual(p.gets(), ['one', 'two'])
})
test('one that is not here yet is open at once, by its name, and drawn when it comes', async () => {
  const p = page()
  p.boards.show('two')
  assert.deepEqual([p.boards.now.id, p.boards.now.title, p.boards.now.coming], ['two', 'Two', true])
  assert.deepEqual(
    p.boards.now.all.map((d) => d.title),
    ['One', 'Two'],
  )
  const [a, b] = await Promise.all([p.boards.load('two'), p.boards.load('two')])
  assert.equal(a.board, b.board)
  assert.deepEqual(p.gets(), ['two'])
  p.boards.show('two')
  assert.equal(p.boards.now, a.board)
  assert.deepEqual(await p.boards.load('three'), { board: null, status: 404 })
})
test('what was done to a dashboard is there on coming back, and is still written', async () => {
  const p = page()
  await p.boards.warm(['one', 'two'])
  p.boards.show('one')
  const { now } = p.boards
  now.rename('Uno')
  now.cells[0].picks = { range: 'day' }
  now.changed('picks', now.cells[0])
  now.keepFocus({ project: 'docs' })
  p.boards.show('two')
  assert.deepEqual(
    p.boards.now.all.map((d) => d.title),
    ['Uno', 'Two'],
  )
  p.boards.show('one')
  assert.deepEqual(p.boards.now.cells[0].picks, { range: 'day' })
  assert.equal(p.boards.now.focus.project, 'docs')
  await p.boards.now.written()
  const wrote = p.sent.filter(([how]) => how === 'PATCH').map(([, path, body]) => [path, body.rev ?? null])
  assert.deepEqual(wrote, [
    ['/api/dashboards/one', 3],
    ['/api/panels/one-a', null],
    ['/api/dashboards/one', 4],
  ])
})
test('the page going sends what none of them has written yet', async () => {
  const p = page()
  await p.boards.warm(['one', 'two'])
  for (const id of ['one', 'two']) {
    p.boards.show(id)
    p.boards.now.changed('picks', p.boards.now.cells[0])
  }
  p.boards.leave()
  assert.deepEqual(
    p.sent.filter(([how]) => how === 'LEAVE').map(([, path]) => path),
    ['/api/panels/one-a', '/api/panels/two-a'],
  )
})
test('one changed elsewhere is read again: at once out of sight, and once left when it is open', async () => {
  const p = page()
  await p.boards.warm(['one', 'two'])
  p.boards.show('one')
  const change = (id, by) =>
    p.heard.get(`dashboard:${id}`)({ entity: 'panel', op: 'put', id: `${id}-a`, data: { viz: 'x', config: '{}', by } })
  change('two', 'me')
  await settled()
  assert.deepEqual(p.gets(), ['one', 'two'])
  p.answers.two = saved('two', { title: 'Zwei' })
  p.answers.one = saved('one', { focus: { project: 'shop' } })
  change('two', 'other')
  change('two', 'other')
  change('one', 'other')
  await settled()
  assert.deepEqual(p.gets(), ['one', 'two', 'two'])
  assert.equal(p.boards.get('two').title, 'Zwei')
  p.boards.show('two')
  await settled()
  assert.equal(p.boards.get('one').focus.project, 'shop')
  assert.deepEqual(p.told, [])
})
test('one opened while what changed is on its way is drawn again with it', async () => {
  const p = page()
  await p.boards.warm(['one', 'two'])
  p.boards.show('one')
  p.answers.two.panels['two-a'].viz = 'z'
  const go = p.hold()
  p.heard.get('dashboard:two')({ entity: 'panel', op: 'put', id: 'two-a', data: { viz: 'z', by: 'other' } })
  await settled()
  p.boards.show('two')
  go()
  await settled()
  assert.deepEqual(p.told, ['again'])
})
test('one deleted elsewhere is let go of, and the open one says so', async () => {
  const p = page()
  await p.boards.warm(['one', 'two'])
  p.boards.show('one')
  for (const id of ['two', 'one']) p.heard.get(`dashboard:${id}`)({ entity: 'dashboard', op: 'del', id, data: null })
  assert.equal(p.boards.get('two'), null)
  assert.deepEqual([...p.heard.keys()], ['dashboard:one'])
  assert.deepEqual(p.told, ['gone'])
})
