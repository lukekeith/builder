import { test } from 'node:test'
import assert from 'node:assert/strict'
import { levels, rate, quiet, counts, inCall, spent } from './eq.js'

const ev = [0, 0, 0, 10, 2, 0, 10, 2, 0, 50, 3, 0],
  long = [0, 2, 100],
  near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`)

test('levels weigh recent calls more and never read the future', () => {
  const l = levels(ev, 10, 20)
  near(l[2], 1 - Math.exp(-1))
  near(l[0], 1 - Math.exp(-0.25))
  assert.deepEqual(levels(ev, 31, 20), [0, 0, 0, 0, 0, 0])
  assert.equal(levels(ev, 5, 20)[2], 0)
  assert.deepEqual(levels([], 5, 20), [0, 0, 0, 0, 0, 0])
})
test('a call holds its bar up for as long as it runs, then falls away', () => {
  near(levels(long, 50, 20)[2], 1 - Math.exp(-0.5))
  near(levels(long, 110, 20)[2], 1 - Math.exp(-0.25))
  assert.deepEqual(levels(long, 121, 20), [0, 0, 0, 0, 0, 0])
  near(levels([0, 2, 100, 90, 0, 0], 95, 20)[2], 1 - Math.exp(-0.5)) // a newer call does not hide the long one
})
test('rate counts calls started in the last minute, thinking left out', () => {
  assert.equal(rate(ev, 60), 3)
  assert.equal(rate([0, 5, 0, 1, 5, 0, 2, 0, 0], 10), 1)
})
test('quiet is the time since the agent last did anything', () => {
  assert.equal(quiet(ev, 49), 39)
  assert.equal(quiet([], 7), 7)
  assert.equal(quiet(long, 50), 0)
  assert.equal(quiet(long, 130), 30)
})
test('inCall names the call still running', () => {
  assert.deepEqual(inCall(long, 50), { band: 2, for: 50 })
  assert.equal(inCall(long, 101), null)
  assert.equal(inCall(ev, 10.5), null)
})
test('spent is the time gone into each band so far, a running call counted up to now', () => {
  const e = [0, 2, 100, 90, 0, 0, 95, 5, 10]
  assert.deepEqual(spent(e, 50), [0, 0, 50, 0, 0, 0])
  assert.deepEqual(spent(e, 200), [0, 0, 100, 0, 0, 10])
  assert.deepEqual(spent(e, Infinity), [0, 0, 100, 0, 0, 10])
  assert.deepEqual(spent([], 9), [0, 0, 0, 0, 0, 0])
})
test('counts add up per band so far', () => assert.deepEqual(counts(ev, 10), [1, 0, 2, 0, 0, 0]))
