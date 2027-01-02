import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CHARTS,
  chartsOf,
  choiceOf,
  DATASETS,
  datasetsOf,
  describe,
  feedOf,
  FORMS,
  having,
  indexOf,
} from './datasets.js'
import { KPIS } from './kpi.js'
import { check } from './options.js'
import { FEEDS } from '../lib/feeds.js'
import { SPREADS } from '../lib/spread.js'
import { MEASURES } from '../lib/density.js'
import { VIEWS } from '../views/index.js'

test('every KPI is a dataset with a figure, and every form has a feed there is', () => {
  for (const k of KPIS) assert.ok(DATASETS[k.id].forms.includes('figure'), k.id)
  for (const [id, d] of Object.entries(DATASETS)) assert.ok(d.about && d.best && d.tags.length, id)
  for (const [form, f] of Object.entries(FORMS)) {
    for (const feed of [f.feed, ...Object.values(f.other ?? {})]) assert.ok(FEEDS[feed], `${form}: ${feed}`)
    for (const id of Object.keys(f.other ?? {})) assert.ok(having(form).includes(id), `${form}: ${id}`)
    assert.ok(having(form).length)
  }
  assert.ok(Object.values(DATASETS).every((d) => d.forms.length && d.forms.every((f) => FORMS[f])))
})
test('a chart is a view, and offers what the index says it can show and nothing else', () => {
  for (const [name, c] of Object.entries(CHARTS)) {
    const view = VIEWS[name],
      all = datasetsOf(name)
    assert.ok(view && all.length, name)
    for (const { id, config } of all) {
      assert.ok(DATASETS[id], `${name}: ${id}`)
      assert.deepEqual(check(view, config), [], `${name}: ${id}`)
    }
    const option = view.options.find((o) => o.key === c.key && o.type === 'choice')
    if (!option) continue // the tiles are picked on the panel
    const offered = all.map((d) => d.config[c.key]).filter(Boolean)
    assert.deepEqual(option.values.filter(Boolean).sort(), offered.sort(), name)
  }
})
test('no view has a choice of datasets that is not in the index', () => {
  for (const v of Object.values(VIEWS))
    for (const o of v.options) {
      const ids = (o.values ?? []).filter((x) => DATASETS[x])
      // what the KPI chart is held against is a few of the figures, and not what it shows
      if (ids.length > 3 && !(v.name === 'chart' && o.key === 'vs')) assert.equal(CHARTS[v.name]?.key, o.key, v.name)
    }
})
test('what is laid out by the run has a scale for every dataset it can show', () => {
  for (const { id, config } of datasetsOf('run-density')) if (config.measure) assert.ok(MEASURES[id], id)
  for (const { id } of datasetsOf('spread')) assert.ok(SPREADS[id], id)
})
test('the index, asked either way', () => {
  assert.ok(chartsOf('commits').some((c) => c.view === 'day-clock' && c.config.measure === 'commits'))
  assert.ok(!chartsOf('commits').some((c) => c.view === 'spread')) // no run has commits of its own
  assert.deepEqual(chartsOf('active-time').find((c) => c.view === 'focus').config, { map: 'time', by: 'time' })
  assert.equal(feedOf('hours', 'tokens'), 'tokens')
  // a share as a KPI, and a count everywhere else
  assert.notEqual(describe('failed-steps', 'kpis').about, describe('failed-steps', 'bars').about)
  assert.equal(feedOf('hours', 'spend'), 'hours')
  assert.deepEqual(choiceOf('focus', { first: ['', 'any'] }).values.slice(0, 3), ['', 'tokens', 'time'])
  const spend = indexOf().find((d) => d.id === 'spend')
  assert.deepEqual(
    spend.forms.map((f) => f.form),
    ['figure', 'shares', 'hours', 'runs'],
  )
  assert.equal(spend.charts.length, 11)
})
