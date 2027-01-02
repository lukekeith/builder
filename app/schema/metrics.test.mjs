import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import { KPIS } from './kpi.js'
import { apart, CHARTS, chartOf, eachOf, GROUPS, METRICS, metricOf, pictureOf, shownAs, USUAL } from './metrics.js'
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
  assert.equal(metricOf('chart', {}).id, 'spend') // what it shows until it is told
  assert.equal(metricOf('run-density', {}).id, 'tool-calls')
  for (const [name, usual] of Object.entries(USUAL))
    for (const [k, v] of Object.entries(usual))
      assert.equal(VIEWS[name].options.find((o) => o.key === k).default || 'time', v)
  assert.equal(metricOf('focus', {}).id, 'active-time')
  assert.equal(metricOf('focus', { map: 'now' }).id, 'agents-now')
  assert.equal(metricOf('focus', { map: 'rework' }), null) // its own size, and not a metric's
  assert.deepEqual(
    eachOf('focus')
      .flatMap((x) => x.shown.config.by ?? [])
      .sort(),
    VIEWS.focus.options
      .find((o) => o.key === 'by')
      .values.filter(Boolean)
      .sort(),
  )
  for (const [name, key] of [
    ['run-density', 'measure'],
    ['token-heatmap', 'measure'],
    ['chart', 'kpi'],
    ['rank-flow', 'measure'],
    ['agent-constellation', 'measure'],
    ['bars', 'measure'],
    ['day-clock', 'measure'],
    ['spread', 'measure'],
  ])
    assert.deepEqual(
      eachOf(name)
        .map((x) => x.shown.config[key])
        .sort(),
      [...VIEWS[name].options.find((o) => o.key === key).values].sort(),
    )
  assert.equal(metricOf('kpis', {}), null) // many metrics: about no one of them
  const lines = METRICS.find((m) => m.id === 'lines-added')
  assert.equal(shownAs(lines, 'chart', { kpi: 'lines-added', vs: 'none' }).view, 'chart')
  assert.equal(shownAs(lines, 'chart', { kpi: 'spend' }), null)
})
test('the cards of a view are mixed, and each still shows its metric', () => {
  for (const name of Object.keys(VIEWS).filter(apart)) {
    const all = eachOf(name),
      looks = all.map(({ metric, shown }) => {
        const config = { ...shown.config, ...shown.look }
        assert.deepEqual(check(VIEWS[name], config), [], `${name} ${metric.id}`)
        assert.equal(metricOf(name, config), metric)
        assert.equal(shownAs(metric, name, config), shown)
        assert.equal(pictureOf(name, config), pictureOf(name, shown.config))
        return JSON.stringify(shown.look).replace(metric.id, '')
      })
    assert.ok(new Set(looks).size > 1, `${name}: all alike`)
  }
  // the view's own choices alone, each named, so that one look takes the place of another
  for (const { shown } of eachOf('bars')) assert.deepEqual(Object.keys(shown.look), ['drawn', 'by'])
  assert.equal(metricOf('kpis', { kpis: 'spend:hero,commits' }), null)
})
test('every view has a picture of itself, a small one', () => {
  const files = Object.keys(VIEWS)
    .filter(apart)
    .flatMap((name) => eachOf(name).map((x) => [name, pictureOf(name, x.shown.config)]))
  for (const [name, of] of [...Object.keys(VIEWS).map((name) => [name, 'thumb']), ...files]) {
    const file = new URL(`../views/${name}/${of}.jpg`, import.meta.url)
    assert.ok(existsSync(file), `${name} ${of}: node dev/thumbs.mjs ${name}`)
    assert.ok(statSync(file).size < 60000, name)
  }
})
