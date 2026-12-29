// node --test mockups/lib/kpi.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fmt, change, status, alerted } from './kpi.js'

test('a figure is written for its unit', () => {
  assert.deepEqual([fmt('count', 1204), fmt('count', 48213), fmt('hours', 41.25), fmt('hours', 212.4), fmt('money', 31.8), fmt('money', 1204.4)], ['1,204', '48.2k', '41.3 h', '212 h', '$31.80', '$1,204'])
  assert.deepEqual([fmt('percent', 87), fmt('percent', 4.25), fmt('ratio', 3.42), fmt('duration', 130), fmt('duration', 45), fmt('duration', 3000), fmt('score', 118.4)], ['87%', '4.3%', '3.4×', '2 h 10 m', '45 min', '2 d 2 h', '118'])
  assert.deepEqual([fmt('count', null), fmt('text', 'shop')], ['—', 'shop'])
})

test('a change is an amount, a percent and a direction; a share changes by points', () => {
  const up = change(120, 100, 'count')
  assert.deepEqual([up.amount, Math.round(up.pct), up.dir, up.text, up.pctText], [20, 20, 'up', '+20', '20%'])
  const down = change(81, 90, 'percent')
  assert.deepEqual([down.dir, down.text, down.pctText], ['down', '−9.0 pts', '10%'])
  assert.equal(change(100.2, 100, 'count').dir, 'flat') // too small to be a change
  assert.equal(change(5, 0, 'count').pctText, 'new') // from nothing: no percent to give
  assert.equal(change(5, null, 'count'), null)
  assert.equal(change('shop', 'blog', 'text'), null)
})

test('what a change says depends on which way is good, and a crossed line overrides it', () => {
  assert.equal(status(change(120, 100, 'count'), 'up'), 'good')
  assert.equal(status(change(120, 100, 'money'), 'down'), 'bad') // spend up by a fifth
  assert.equal(status(change(105, 100, 'money'), 'down'), 'warn') // up a little
  assert.equal(status(change(80, 100, 'money'), 'down'), 'good')
  assert.equal(status(change(120, 100, 'count'), 'none'), 'neutral')
  assert.equal(status(change(100, 100, 'count'), 'up'), 'neutral')
  assert.equal(status(change(2, 0, 'count'), 'down', { over: 0 }, 2), 'bad')
  assert.equal(status(change(92, 80, 'percent'), 'up', { under: 95, as: 'warn' }, 92), 'warn') // better, and still under its line
  assert.deepEqual([alerted({ over: 0 }, 0), alerted({ over: 0 }, 1), alerted({ under: 70 }, 60), alerted(null, 9)], [false, true, true, false])
})
