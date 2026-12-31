import test from 'node:test'
import assert from 'node:assert/strict'
import { placed, resized, sizeOf } from './box.js'
const room = { w: 1000, h: 700 },
  r = { x: 100, y: 100, w: 400, h: 300 }

test('any edge moves alone, a corner moves two, and what is across from them stays', () => {
  assert.deepEqual(resized(r, 'e', 50, 99, room), { ...r, w: 450 })
  assert.deepEqual(resized(r, 's', 99, 50, room), { ...r, h: 350 })
  assert.deepEqual(resized(r, 'w', 50, 0, room), { x: 150, y: 100, w: 350, h: 300 })
  assert.deepEqual(resized(r, 'n', 0, -20, room), { x: 100, y: 80, w: 400, h: 320 })
  assert.deepEqual(resized(r, 'nw', -20, 20, room), { x: 80, y: 120, w: 420, h: 280 })
})
test('it stops at the edge of the stage, and before it is too small to be a panel', () => {
  assert.deepEqual(resized(r, 'se', 9999, 9999, room), { x: 100, y: 100, w: 876, h: 576 })
  assert.deepEqual(resized(r, 'nw', 9999, 9999, room), { x: 380, y: 352, w: 120, h: 48 })
})
test('put in the middle, or kept where it was; cut to the stage where it is larger', () => {
  assert.deepEqual(placed({ w: 400, h: 300 }, room), { x: 300, y: 210, w: 400, h: 300 })
  assert.deepEqual(placed({ w: 400, h: 300 }, room, { x: 30, y: 900 }), { x: 30, y: 376, w: 400, h: 300 })
  assert.deepEqual(placed({ w: 4000, h: 3000 }, room), { x: 24, y: 44, w: 952, h: 632 })
})
test('with the left of the stage taken, it is in the middle of the rest and stops at it', () => {
  assert.deepEqual(placed({ w: 400, h: 300 }, { ...room, x: 300 }), { x: 450, y: 210, w: 400, h: 300 })
  assert.equal(placed({ w: 4000, h: 300 }, { ...room, x: 300 }).x, 324)
  assert.equal(resized({ ...r, x: 400 }, 'w', -999, 0, { ...room, x: 300 }).x, 324)
})
test('a size in the address', () =>
  assert.deepEqual([sizeOf('900x420'), sizeOf('tall'), sizeOf(null)], [{ w: 900, h: 420 }, null, null]))
