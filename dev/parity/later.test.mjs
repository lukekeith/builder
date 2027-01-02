import { test } from 'node:test'
import assert from 'node:assert/strict'
import { heardAlike } from './heard.mjs'
import { held } from './hold.mjs'
import { against } from './trees.mjs'

test('a commit to compare with is read from the command line, and one from before the restructure is refused', () => {
  assert.equal(against(['--show']), null)
  assert.equal(against(['--against', '1122618']), '1122618')
  assert.throws(() => against(['--against', '185c05c']), /before the restructure/)
})
test('the store is kept hold of, as a function and as a class, at either place', async () => {
  const made = held(
    'file:///x/monitor/core/store.mjs',
    'export class Store { constructor(path) { this.path = path } }\n',
  )
  const { Store } = await import(`data:text/javascript,${encodeURIComponent(made)}`)
  new Store(':memory:')
  assert.equal(globalThis.parityDb, undefined)
  assert.equal(new Store('/a.db'), globalThis.parityDb)
  assert.throws(() => held('file:///x/monitor/store.mjs', 'export const nothing = 1'), /no record can be added/)
})
test('a store opened by a function is kept hold of too', async () => {
  delete globalThis.parityDb
  const made = held(
    'file:///x/monitor/store.mjs',
    'export function open(path) {\n  const db = { path }\n  return db\n}\n// does a listener on these topics\n',
  )
  const { open } = await import(`data:text/javascript,${encodeURIComponent(made)}`)
  open(':memory:')
  assert.equal(globalThis.parityDb, undefined)
  assert.equal(open('/a.db'), globalThis.parityDb)
})
test('a topic whose messages are missing or in another order is found', () => {
  const a = { topic: 'work', seq: 1 },
    b = { topic: 'work', seq: 2 },
    k = { topic: 'kpis', state: {} }
  assert.deepEqual(heardAlike([a, k, b], [a, b, k]), []) // how topics are mixed is not told apart
  assert.deepEqual(heardAlike([a, b, k], [b, a, k]), ['work'])
  assert.deepEqual(heardAlike([a, k], [a]), ['kpis'])
  assert.deepEqual(heardAlike([a], [a, k]), ['kpis'])
})
