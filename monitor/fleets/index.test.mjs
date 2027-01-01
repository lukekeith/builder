import test from 'node:test'
import assert from 'node:assert/strict'
import { seeded } from '../testing.mjs'
import { ownersOf } from '../web/owners.mjs'

test('a run is given to a transcript and to those it sent out; one that has it is left as it is', () => {
  const { store: s, agents } = ownersOf(seeded()),
    run = 'p1/cart#build#1'
  const rows = () => s.all("select run_id r, conf c from agent where id like 'ffff%' order by id")
  s.run("update agent set run_id = null, conf = 'recorded'")
  agents.ranIn('ffff0000-1', run)
  assert.deepEqual(rows(), [
    { r: run, c: 'inferred' },
    { r: run, c: 'recorded' },
  ])
  s.run("update agent set conf = 'recorded'")
  agents.ranIn('ffff0000-1', run)
  assert.equal(rows()[0].c, 'recorded')
})
