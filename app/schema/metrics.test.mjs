import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import { KPIS } from './kpi.js'
import { CHARTS, chartOf, GROUPS, METRICS, metricOf, shownAs } from './metrics.js'
import { check } from './options.js'
import { VIEWS } from '../views/index.js'

test('every view is a kind of chart, and every kind has a view', () => {
  assert.deepEqual(Object.keys(chartOf).sort(), Object.keys(VIEWS).sort())
  assert.deepEqual(new Set(Object.values(chartOf)), new Set(Object.keys(CHARTS)))
})
test('every KPI is a metric, under a heading', () => {
  assert.ok(KPIS.every((k) => METRICS.some((m) => m.id === k.id)))
  assert.equal(new Set(METRICS.map((m) => m.id)).size, METRICS.length)
  assert.ok(METRICS.every((m) => m.title && m.about && m.group in GROUPS && m.shown.length))
})
test('a metric sets its views up as they understand it', () => {
  for (const s of METRICS.flatMap((m) => m.shown)) {
    const view = VIEWS[s.view]
    assert.deepEqual(check(view, s.config), [], s.view)
    for (const [k, v] of Object.entries(s.config)) {
      const o = view.options.find((o) => o.key === k) ?? view.addressing.find((o) => o.key === k)
      assert.ok(o, `${s.view} ${k}`)
      // it is one of the choices its form has, so the form can say what is on show
      if (o.type === 'choice') assert.ok(o.values.includes(v), `${s.view} ${k}=${v}`)
    }
  }
})
test('a view set up some way shows a metric, or none', () => {
  assert.equal(metricOf('chart', { kpi: 'lines-added' }).id, 'lines-added')
  assert.equal(metricOf('focus', { by: 'tokens' }).id, 'tokens')
  assert.equal(metricOf('river', {}), null)
  assert.equal(metricOf('kpis', {}), null) // many metrics: about no one of them
  const lines = METRICS.find((m) => m.id === 'lines-added')
  assert.equal(shownAs(lines, 'chart', { kpi: 'lines-added', vs: 'none' }).view, 'chart')
  assert.equal(shownAs(lines, 'chart', { kpi: 'spend' }), null)
})
test('every view has a picture of itself, a small one', () => {
  for (const name of Object.keys(VIEWS)) {
    const file = new URL(`../views/${name}/thumb.jpg`, import.meta.url)
    assert.ok(existsSync(file), `${name}: node dev/thumbs.mjs ${name}`)
    assert.ok(statSync(file).size < 60000, name)
  }
})
