import test from 'node:test'
import assert from 'node:assert/strict'
import { match, ownConfig, same } from './setup.js'
const V = {
    options: [
      { key: 'p', default: '7' },
      { key: 'q', default: '' },
    ],
  },
  now = (config, more) => ({ config, look: { bar: 'top', live: true }, memory: null, ...more })

test('a default said out loud is no difference', () => {
  assert.deepEqual(ownConfig(V, { p: '7', q: '', r: 2 }), { r: '2' })
  assert.ok(same(V, { config: { p: '7' } }, now({})))
})
test('a preset with a look is held to it; one without says nothing of it', () => {
  const hidden = now({}, { look: { bar: 'none', live: false } })
  assert.ok(same(V, { config: {} }, hidden))
  assert.ok(!same(V, { config: {}, look: { live: true } }, hidden))
  assert.ok(same(V, { config: {}, look: { bar: 'none', live: false } }, hidden))
  assert.ok(same({ ...V, bare: true }, { config: {}, look: { live: false } }, hidden))
})
test('what the view kept counts, whatever order it is in', () => {
  const m = now({}, { memory: { a: 1, b: { c: 2, d: 3 } } })
  assert.ok(same(V, { config: {}, memory: { b: { d: 3, c: 2 }, a: 1 } }, m))
  assert.ok(!same(V, { config: {} }, m))
})
test('the one it came from is named first', () => {
  const all = {
    mine: [
      { id: 'a', config: {} },
      { id: 'b', config: {} },
    ],
    builtin: [
      { id: '', config: {} },
      { id: 'x', config: { p: '30' } },
    ],
  }
  assert.equal(match(V, all, now({}), 'b').id, 'b')
  assert.equal(match(V, all, now({})).id, 'a')
  assert.equal(match(V, all, now({ p: '30' }), 'b').id, 'x')
  assert.equal(match(V, all, now({ p: '1' })), null)
})
