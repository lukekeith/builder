import test from 'node:test'
import assert from 'node:assert/strict'
import { ALL, contextOf, pickAll, providedBy } from './context.js'
import { LISTED } from './views.js'
import { VIEWS } from '../views/index.js'

const picked = { project: 'p1', fleetRun: 'r1', run: { kind: 'fleet', id: 'r1' }, seen: 'r1' }
const CAN = ['project', 'run']
test('a dashboard with nothing to pick in looks at everything, whatever was picked before', () => {
  assert.deepEqual(contextOf(picked, []), { scope: 'all', project: ALL, fleetRun: null, run: null, runs: [] })
  assert.deepEqual(contextOf({ project: null }, CAN), {
    scope: 'all',
    project: ALL,
    fleetRun: null,
    run: null,
    runs: [],
  }) // it can pick, and nothing has been
})
test('with something to pick in, it looks at what was picked', () => {
  assert.deepEqual(contextOf(picked, CAN), {
    scope: 'project',
    project: 'p1',
    fleetRun: 'r1',
    run: picked.run,
    runs: [picked.run],
  })
})
test('a view on a page of its own has no context but one it is given', () => {
  assert.deepEqual(contextOf(null, null), { scope: null, project: null, fleetRun: null, run: null, runs: [] })
  assert.equal(contextOf(picked, null).project, 'p1')
})
test('what a dashboard can select is what its views declare', () => {
  const listed = [
    { id: 'list', provides: ['project', 'run'] },
    { id: 'chart' },
    { id: 'picker', provides: ['project'] },
  ]
  assert.deepEqual(providedBy(['chart', 'gone'], listed), [])
  assert.deepEqual(providedBy(['picker', 'chart', 'list'], listed), ['project', 'run'])
  assert.ok(providedBy([VIEWS.worklist.id], LISTED).includes('project'))
})
test('several can be picked: the last is the one a panel of one run shows, and a pick alone lets the others go', async () => {
  const more = [{ kind: 'session', ids: ['s1'], at: 5 }]
  assert.deepEqual(contextOf({ ...picked, more }, CAN).runs, [picked.run, more[0]])
  assert.deepEqual(contextOf({ ...picked, more }, []).runs, [])
})
test('picking all lets go of the project too, and brings the clock back only where a pick had moved it', () => {
  const after = (took) => {
    const told = []
    let now = { ...picked, took }
    pickAll({
      selection: {
        get now() {
          return now
        },
        set: (what) => (now = { ...now, took: false, ...what }),
      },
      timelines: { goLive: () => told.push('live') },
    })
    return [contextOf(now, CAN).scope, contextOf(now, CAN).runs.length, ...told]
  }
  assert.deepEqual(
    [after(false), after(true)],
    [
      ['all', 0],
      ['all', 0, 'live'],
    ],
  )
})
test('where only a run can be picked, all projects until one is', () => {
  const on = (focus, provided) => contextOf({ ...picked, ...focus }, provided).project
  assert.deepEqual([on({ run: null }, ['run']), on({}, []), on({}, ['run'])], [ALL, ALL, 'p1'])
})
