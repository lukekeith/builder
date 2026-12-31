// node --test app/lib/kpi.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { fmt, change, status, alerted, entered } from './kpi.js'

test('a figure typed in is held to its unit', () => {
  assert.deepEqual(entered('percent', '85%'), { ok: true, v: 85 })
  assert.equal(entered('percent', '120').ok, false)
  assert.deepEqual(entered('money', '$1,250.499'), { ok: true, v: 1250.5 })
  assert.equal(entered('count', '4.5').ok, false)
  assert.deepEqual(entered('ratio', '4.2×'), { ok: true, v: 4.2 })
  assert.equal(entered('ratio', '-1').ok, false)
  assert.equal(entered('count', 'abc').ok, false)
  assert.equal(entered('duration', '').ok, false)
})

test('a figure is written for its unit', () => {
  assert.deepEqual(
    [
      fmt('count', 1204),
      fmt('count', 48213),
      fmt('hours', 41.25),
      fmt('hours', 212.4),
      fmt('money', 31.8),
      fmt('money', 1204.4),
    ],
    ['1,204', '48.2k', '41.3 h', '212 h', '$31.80', '$1,204'],
  )
  assert.deepEqual(
    [
      fmt('percent', 87),
      fmt('percent', 4.25),
      fmt('ratio', 3.42),
      fmt('duration', 130),
      fmt('duration', 45),
      fmt('duration', 3000),
    ],
    ['87%', '4.3%', '3.4×', '2 h 10 m', '45 min', '2 d 2 h'],
  )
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
  // better, and still under its line
  assert.equal(status(change(92, 80, 'percent'), 'up', { under: 95, as: 'warn' }, 92), 'warn')
  assert.deepEqual(
    [alerted({ over: 0 }, 0), alerted({ over: 0 }, 1), alerted({ under: 70 }, 60), alerted(null, 9)],
    [false, true, true, false],
  )
})

test('a panel is cut into equal cells that its tiles fill exactly', async () => {
  const { fit } = await import('./kpi.js')
  const filled = (f) => f.spans.reduce((a, s) => a + s, 0) === f.cols * f.rows
  const ten = [2, 2, 2, 1, 1, 1, 1, 1, 1, 1] // three heroes and seven others
  for (const [w, h] of [
    [1500, 160],
    [1500, 420],
    [900, 600],
    [520, 700],
    [320, 900],
    [2400, 300],
    [700, 240],
  ]) {
    const f = fit(ten, w, h)
    assert.ok(filled(f), `${w}×${h}: ${JSON.stringify(f)}`) // no empty cell, whatever the cut
    assert.ok(f.spans.every((s) => s >= 1 && s <= f.cols))
  }
  assert.ok(fit(ten, 1500, 80).rows === 1) // wide and low: one line
  assert.ok(fit(ten, 320, 900).cols <= 2) // narrow and tall: a column or two
  assert.deepEqual(fit([1, 1, 1], 900, 300, 'stack'), { cols: 1, rows: 3, spans: [1, 1, 1], min: false })
  assert.deepEqual(fit([2, 1, 1], 900, 120, 'row'), { cols: 4, rows: 1, spans: [2, 1, 1], min: false })
  assert.equal(fit(ten, 300, 90).min, true) // too many for the room: they are not squeezed past reading, they scroll
  assert.deepEqual(fit([], 100, 100), { cols: 1, rows: 1, spans: [], min: false })
})

test('a large count can be typed short, and what is not one is turned away', async () => {
  const { amount, offered } = await import('./kpi.js')
  assert.deepEqual(
    ['3M', '800k', '2,500,000', ' 1.25 m ', ''].map((t) => amount(t).v),
    [3e6, 8e5, 25e5, 125e4, null],
  )
  for (const t of ['-3M', '0', 'lots', '3MM', '1.2.3']) assert.equal(amount(t).ok, false, t)
  const all = [
    { key: 'base', default: 'average' },
    { key: 'target', when: { base: ['target'] } },
  ]
  assert.deepEqual(
    [offered(all[0], {}, all), offered(all[1], {}, all), offered(all[1], { base: 'target' }, all)],
    [true, false, true],
  )
})
