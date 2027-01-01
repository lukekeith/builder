import test from 'node:test'
import assert from 'node:assert/strict'
import { seeded } from '../testing.mjs'
import { ownersOf } from '../web/owners.mjs'

test('a session that cannot be saved whole is not saved at all', () => {
  const { store: s, agents } = ownersOf(seeded()),
    count = () => ['agent', 'stretch', 'change'].map((t) => s.get(`select count(*) n from ${t}`).n)
  const was = count(),
    read = { w: { stretches: [{ a: 1, b: 2, n: 1, bins: [0, 1] }] }, a: 1, b: 2, calls: 1 }
  assert.throws(
    () =>
      s.tx(
        () => (
          agents.save('s1', { project_id: 'p1', kind: 'session' }, read),
          agents.spent('s1', () => {
            throw new Error('no')
          })
        ),
      ),
    /no/,
  )
  assert.deepEqual(count(), was)
})

test('what a session cost is worked out with its old rows gone', () => {
  const { store: s, agents } = ownersOf(seeded()),
    id = 'ffff0000-1',
    rows = () => s.all('select step, usd from spend where agent_id = ?', id)
  let left = null
  agents.spent(id, () => ((left = rows()), { cells: [[1, 'walk', 'opus-5-6', 2]], priced: 2 }))
  assert.deepEqual(
    [left, rows(), s.get('select priced from agent where id = ?', id).priced],
    [[], [{ step: 1, usd: 2 }], 2],
  )
})

test('the open sessions are written again only when they have moved', () => {
  const { store: s, agents } = ownersOf(seeded()),
    open = (busy) => ({ sessions: { s1: { busy, since: 5 } } }),
    rows = () => s.all('select id, busy from live_session')
  agents.open(open(true))
  s.run('delete from live_session')
  agents.open(open(true))
  assert.deepEqual(rows(), [])
  agents.open(open(false))
  assert.deepEqual(rows(), [{ id: 's1', busy: 0 }])
})
