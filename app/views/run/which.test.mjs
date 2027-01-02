import test from 'node:test'
import assert from 'node:assert/strict'
import { Nothing } from '../../lib/panel.js'
import { approved } from '../approved.js'
import { VIEWS } from '../index.js'
import { mount } from './draw.js'
import { barWith, whichOf } from './which.js'

test('which view Run draws', () => {
  const on = (run, all = true) => whichOf({ shared: true, run, kind: 'all', all }),
    alone = (kind, all = true) => whichOf({ shared: false, run: null, kind, all })
  const fleet = { kind: 'fleet', id: 'r' },
    run = { kind: 'run', ids: ['h'] }
  assert.deepEqual([on(null), on(fleet), on(run), on(null, false)], ['all', 'fleet', 'session', 'fleet'])
  assert.deepEqual(
    ['all', 'fleet', 'session', 'run'].map((k) => alone(k)),
    ['all', 'fleet', 'session', 'session'],
  )
  assert.equal(alone('all', false), 'fleet')
})
test('Run can pick only while Running now is approved', () => {
  assert.deepEqual(VIEWS.run.provides, approved.includes('running-now') ? ['run'] : [])
})
test('the button stays whatever the view inside says', () => {
  const told = [],
    all = { text: 'All running' },
    other = { icon: 'x' }
  const bar = barWith({ set: (v) => told.push(v) }, all)
  bar.set({ stats: [], tools: [other] })
  bar.set({})
  assert.deepEqual(told, [{ stats: [], tools: [all, other] }, { tools: [all] }])
})
test('a picked run that can not be drawn still has the way back, in the title bar or in the corner', async (t) => {
  const was = [...approved]
  approved.splice(0, Infinity, 'running-now')
  t.after(() => approved.splice(0, Infinity, ...was))
  const made = () => ({
    classList: { add: (n) => corner.push(n) },
    addEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    replaceChildren() {},
    append() {},
  })
  let corner = []
  globalThis.document = /** @type {any} */ ({ createElement: made })
  t.after(() => delete globalThis.document)
  const draws = async (present) => {
    const tools = []
    corner = []
    await assert.rejects(
      mount({
        clock: { shared: true },
        context: { run: { kind: 'session', ids: ['gone'] } },
        options: { kind: 'all' },
        bar: { present, set: (v) => tools.push(...v.tools.map((b) => b.text)) },
        el: made(),
        react() {},
        async draw() {
          throw new Nothing('no longer on record')
        },
      }),
      Nothing,
    )
    return { tools, corner }
  }
  assert.deepEqual(await draws(true), { tools: ['All running'], corner: [] })
  assert.deepEqual((await draws(false)).corner, ['run-all'])
})
