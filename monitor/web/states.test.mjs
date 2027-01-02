// A feed: one state of one database, and when it is worked out again.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Feed } from './states.mjs'
import { Store } from '../core/store.mjs'

test('a feed is worked out once while nothing moved, and again after it failed', async () => {
  let n = 0
  const make = async () => {
    if (!n++) throw new Error('no')
    return n
  }
  const f = new Feed({ path: '/x', about: '', make }, { store: new Store(':memory:') })
  await assert.rejects(f.make())
  assert.deepEqual([await f.make(), await f.make()], [2, 2])
})
