import test from 'node:test'
import assert from 'node:assert/strict'
import * as mobx from '../../vendor/mobx.esm.js'
import { Session } from './index.js'
import { domainOf, root } from '../root.js'
import { timelineOf } from '../../lib/timelines.js'

const HOUR = 3600000,
  page = () => ({ location: { protocol: 'http:', host: 'x', pathname: '/', search: '' } })
test('two hosts do not share a clock, and have the same records', () => {
  const at = page(),
    one = root(at),
    two = root(at)
  for (const s of [one, two]) {
    s.session.clock.setTime(1e12, 1)
    s.session.clock.pause()
  }
  one.session.clock.play()
  assert.equal(two.session.clock.playing, false)
  one.session.selection.pick({ project: 'docs' })
  assert.equal(two.session.selection.now.project, null)
  assert.equal(one.domain, two.domain)
  assert.notEqual(one.domain, domainOf(at, true))
  assert.notEqual(one.domain, domainOf(page()))
})
test('the clock runs from where it was set, never past now', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 5e12 })
  const { clock } = new Session()
  assert.equal(clock.shared, false)
  assert.equal(clock.now(), 5e12)
  clock.setTime(1e12, 1)
  t.mock.timers.tick(1000)
  assert.equal(clock.now(), 1e12 + 1000)
  clock.seek(1e12 - HOUR)
  clock.setPace(60)
  t.mock.timers.tick(1000)
  assert.equal(clock.now(), 1e12 - HOUR + 60000)
  clock.pause()
  t.mock.timers.tick(1000)
  assert.equal(clock.now(), 1e12 - HOUR + 60000)
  clock.play()
  t.mock.timers.tick(HOUR)
  assert.equal(clock.now(), clock.live())
  assert.equal(clock.live(), 1e12 + 3000 + HOUR)
  clock.seek(0)
  clock.goLive()
  assert.deepEqual([clock.pace, clock.playing, clock.now() === clock.live()], [1, true, true])
})
test('a timeline that stays keeps its window; reset puts back its length, and every window goes to now', () => {
  const { clock, timelines } = new Session()
  clock.setTime(1e12, 1)
  const day = timelineOf('a', { params: { span: '12h' } }),
    month = timelineOf('b', { params: { span: '30d' } })
  timelines.set([day, month])
  timelines.zoom('a', { span: HOUR, end: 1e12 - 40 * 24 * HOUR })
  assert.equal(timelines.get('b').end, timelines.get('a').end - HOUR + 30 * 24 * HOUR) // the longer one came along
  timelines.set([day, month])
  assert.equal(timelines.get('a').span, HOUR)
  assert.equal(timelines.viewSpan, HOUR)
  timelines.reset('a')
  assert.deepEqual([timelines.get('a').span, timelines.get('a').end, timelines.get('b').end], [12 * HOUR, null, null])
})
test('what is picked is what panels show only where something can pick', () => {
  const { selection } = new Session(),
    seen = []
  mobx.autorun(() => seen.push(selection.context.scope))
  const run = { kind: 'fleet', id: 'r' }
  selection.provide([])
  selection.pick({ project: 'docs' })
  selection.provide(['project'])
  assert.deepEqual([...new Set(seen)], [null, 'all', 'project'])
  selection.pick({ run, more: [{ kind: 'fleet', id: 'q' }] })
  assert.equal(selection.context.runs.length, 2)
  selection.pick({ run })
  assert.equal(selection.context.runs.length, 1)
  assert.equal(selection.now.project, 'docs')
})
// D21, D22
test('who picked a run is known, and if the clock was taken to it', () => {
  const { selection } = new Session(),
    run = { kind: 'fleet', id: 'r' },
    of = () => [selection.now.picked, selection.now.took]
  selection.pick({ run, took: true })
  selection.pick({ project: 'docs' })
  assert.deepEqual(of(), [true, true])
  selection.pick({ run, picked: false })
  assert.deepEqual(of(), [false, false])
})
test('a run picked out of everything is among it until another is picked, or none', () => {
  const { selection } = new Session(),
    run = { kind: 'session', ids: ['s'], at: 5 },
    after = (what) => (selection.pick(what), selection.now.among)
  assert.equal(after({ run }), null)
  assert.equal(after({ run, among: 'x' }), 'x')
  assert.equal(after({ seen: 'r' }), 'x')
  assert.equal(after({ run: { ...run } }), 'x', 'the same again, as the address has it')
  assert.equal(after({ run: { ...run, at: 6 } }), null)
  assert.equal(after({ run, among: 'x' }) && after({ run, more: [{ kind: 'fleet', id: 'q' }] }), null)
  assert.equal(after({ run, among: 'x' }) && after({ run: null }), null)
})
