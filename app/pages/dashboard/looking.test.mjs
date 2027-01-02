import test from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../../stores/session/index.js'
import { timelineOf } from '../../lib/timelines.js'
import { knownOf, looking } from './looking.js'

const H = 3600000,
  FLEET = { kind: 'fleet', id: 'r1' },
  NEW = { id: 'r2', project: 'p2' }
const open = async ({
  focus = null,
  everything = true,
  provided = ['project', 'run'],
  search = '',
  work = null,
} = {}) => {
  globalThis.location = new URL(`http://x/d/1${search}`)
  globalThis.history = { replaceState: (_, __, u) => (globalThis.location = new URL(u)) }
  const heard = {},
    now = {},
    session = new Session()
  session.selection.provide(provided)
  const dashboards = {
    projects: async () => ({ ok: true, body: [{ id: 'p1' }, { id: 'p2' }] }),
    focus: async () => (await now.wait, { ok: true, body: { project: 'p1', running: now.running } }),
  }
  const feeds = { on: (topic, fn) => ((heard[topic] = fn), () => delete heard[topic]), read: async () => work }
  const known = await knownOf({ dashboards })
  const look = looking({ domain: { dashboards, feeds }, session, known, focus, everything })
  await look.ready
  return {
    session,
    known,
    look,
    now: () => session.selection.now,
    heard,
    asking: now,
    start: async (r) => ((now.running = r), heard.work()),
  }
}
/** two projects' records: a session, and two fleet runs of the first, the later one begun twenty hours on */
const records = (t) => ({
  projects: ['shop', 'docs'],
  ids: ['p1', 'p2'],
  units: [{ id: 's1', p: 1, k: 'session', title: 'x', feature: null, a: t, b: t + H, n: 5 }],
  fleets: [
    { id: 'r1', p: 0, a: t, b: t + 2 * H, feats: ['a'] },
    { id: 'r3', p: 0, a: t + 20 * H, b: t + 21 * H, feats: ['b'] },
  ],
})

// D3, D15, D21
test('a fleet that starts is looked at only until Running now is approved', async () => {
  const d = await open(),
    old = await open({ everything: false })
  for (const x of [d, old]) await x.start(NEW)
  assert.deepEqual([d.now().project, d.now().fleetRun, d.now().seen, d.now().run], [null, null, 'r2', null])
  assert.deepEqual([old.now().project, old.now().run, old.now().picked], ['p2', { kind: 'fleet', id: 'r2' }, false])
})
test('with nothing picked it opens on all projects, whichever it was left on, once Running now is approved', async () => {
  const focus = { project: 'p2', fleetRun: 'r1', seen: 'r1', run: null }
  const at = async (o) => (await open(o)).session.selection.context.project
  assert.deepEqual([await at({ focus }), await at({}), await at({ focus, everything: false })], ['*', '*', 'p2'])
})
// D20
test('with only a run to pick, a fleet that starts does not move the project a picked run is shown in', async () => {
  const focus = { project: 'p1', fleetRun: 'r1', seen: 'r1', picked: true, run: FLEET }
  const d = await open({ focus, provided: ['run'] })
  await d.start(NEW)
  assert.deepEqual([d.now().project, d.now().fleetRun, d.now().seen, d.now().run], ['p1', 'r1', 'r2', FLEET])
})
test('only a run the dashboard picked by itself is dropped on opening', async () => {
  const run = async (focus) =>
    (await open({ focus: { project: 'p1', fleetRun: 'r1', seen: 'r1', run: FLEET, ...focus } })).now()
  const mine = await run({ picked: true }),
    session = { kind: 'session', ids: ['s1'], at: 5 }
  assert.deepEqual(
    [(await run({})).run, mine.run, mine.picked, (await run({ run: session })).run],
    [null, FLEET, true, session],
  )
})
test('a run that was picked out of everything still is, on a page opened again with or without its address', async () => {
  const t = Date.now() - 50 * H,
    run = { kind: 'session', ids: ['s1'], at: t },
    focus = { project: 'p2', picked: true, run, among: 'x' },
    among = async (o) => (await open({ focus, work: records(t), provided: ['run'], ...o })).now().among
  assert.deepEqual(
    [await among({}), await among({ search: `?run=session:s1:${t}` }), await among({ search: '?run=fleet:r1' })],
    ['x', 'x', null],
  )
})
// D22, D25
test('a link is picked where there is no work list to read it', async () => {
  const t = Date.now() - 50 * H,
    work = records(t)
  const search = `?run=session:s1:${t}&run=fleet:r1`,
    session = { kind: 'session', ids: ['s1'], at: t }
  const one = await open({ search, work, provided: ['run'] })
  assert.deepEqual([one.now().run, one.now().more, one.now().project], [session, [FLEET], 'p2'])
  const old = await open({ search: '?run=fleet:r1', work, provided: ['run'] })
  assert.deepEqual([old.now().took, old.now().fleetRun, Math.round((old.session.clock.now() - t) / H)], [true, 'r1', 1])
  assert.equal((await open({ search, work })).now().run, null) // the work list takes it
})
test('timelines laid out after a link moved the clock show that moment', async () => {
  const t = Date.now() - 50 * H
  const d = await open({ search: '?run=fleet:r1', work: records(t), provided: ['run'] })
  d.session.timelines.set([timelineOf('a', { params: { span: '12h' } })])
  assert.equal(d.session.timelines.viewEnd, t + 2.5 * H)
})
test('let go of, it hears and moves nothing more; the page still knows what runs', async () => {
  const d = await open({ everything: false })
  let answer
  d.asking.wait = new Promise((yes) => (answer = yes))
  const asked = d.start(NEW),
    was = d.now(),
    { href } = globalThis.location
  d.look.dispose()
  assert.equal(d.heard.work, undefined)
  answer()
  await asked
  assert.equal(d.now(), was)
  assert.equal(d.known.at.running, NEW)
  d.session.selection.pick({ run: { kind: 'session', ids: ['s1'], at: 5 } })
  assert.equal(globalThis.location.href, href)
})
