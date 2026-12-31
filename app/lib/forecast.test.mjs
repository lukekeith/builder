import test from 'node:test'
import assert from 'node:assert/strict'
import { goOn, doing, stamp } from './forecast.js'

const feat = (o) => ({
  open: true,
  b: 9999,
  runs: [{ a: 0, b: 10, label: 'build', lane: 'build', disp: [{ a: 2, b: 5, k: 'implement', t: '3' }] }],
  ...o,
})
const walk = (o) => ({ a: 20, b: 23, label: 'walk', lane: 'walk', disp: [], ...o })

test('a run still going goes on for as long as the page is open, not to a few minutes after it was read', () => {
  const f = feat({ status: 'walking' })
  f.runs.push(walk({ open: true }))
  goOn(f)
  assert.equal(doing(f, 60, 60).word, 'walking')
  assert.equal(doing(f, 60, 60).run, f.runs[1])
  assert.equal(f.runs[0].b, 10, 'a run that ended keeps its end')
})
test('between two runs, now: what the fleet says of it', () => {
  assert.equal(doing(feat({ status: 'held' }), 60, 60).word, 'held')
  assert.equal(doing(feat({ status: 'awaiting-walk' }), 60, 60).word, 'awaiting walk')
  assert.equal(doing(feat({ status: null }), 60, 60).word, 'waiting')
})
test('earlier than now, the status then is not known', () => {
  const f = feat({ status: 'held' })
  f.runs.push(walk())
  assert.equal(doing(f, 15, 60).word, 'waiting')
  assert.equal(doing(f, 21, 60).word, 'walk')
  assert.equal(doing(f, 3, 60).word, 'implement · T3')
  assert.equal(doing(f, 7, 60).word, 'build')
})
test('a change of status alone, or a run that ends, is something to draw again', () => {
  const f = feat({ status: 'walking' }),
    g = feat({ status: 'held' })
  f.name = g.name = 'x'
  assert.notEqual(stamp([f]), stamp([g]))
  const going = feat({ status: 'walking' }),
    ended = feat({ status: 'walking' })
  going.runs.push(walk({ open: true }))
  ended.runs.push(walk())
  assert.notEqual(stamp([going]), stamp([ended]))
})
test('near: a caller that works in hours says how close to now still counts', () => {
  assert.equal(doing(feat({ status: 'held' }), 59, 60, 1 / 30).word, 'waiting')
  assert.equal(doing(feat({ status: 'held' }), 60, 60, 1 / 30).word, 'held')
})
