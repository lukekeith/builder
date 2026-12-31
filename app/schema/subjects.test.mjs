import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import { KPIS } from './kpi.js'
import { check } from './options.js'
import { asked, GROUPS, subjectOf, SUBJECTS } from './subjects.js'
import { VIEWS } from '../views/index.js'

const asks = SUBJECTS.flatMap((s) => s.asks)

test('every view and every figure can be found by what one wants to know', () => {
  const views = new Set(asks.map((a) => a.view))
  assert.deepEqual(
    Object.keys(VIEWS).filter((v) => !views.has(v)),
    [],
  )
  assert.ok(KPIS.every((k) => SUBJECTS.some((s) => s.id === k.id)))
  assert.equal(new Set(SUBJECTS.map((s) => s.id)).size, SUBJECTS.length)
  assert.ok(SUBJECTS.every((s) => s.title && s.about && s.group in GROUPS && s.asks.length))
})
test('a question sets its view up as the view understands it', () => {
  for (const a of asks) {
    const view = VIEWS[a.view]
    assert.deepEqual(check(view, a.config), [], a.view)
    for (const [k, v] of Object.entries(a.config)) {
      const o = view.options.find((o) => o.key === k) ?? view.addressing.find((o) => o.key === k)
      assert.ok(o, `${a.view} ${k}`)
      // it is one of the choices its form has, so the form can say what is on show
      if (o.type === 'choice') assert.ok(o.values.includes(v), `${a.view} ${k}=${v}`)
    }
  }
})
test('a view set up some way is about something, and that is one of its questions', () => {
  assert.equal(subjectOf('chart', { kpi: 'lines-added' }).id, 'lines-added')
  assert.equal(subjectOf('focus', { by: 'tokens' }).id, 'tokens')
  assert.equal(subjectOf('river', {}).id, 'features')
  assert.equal(subjectOf('kpis', {}), null) // many figures: about no one of them
  const lines = SUBJECTS.find((s) => s.id === 'lines-added')
  assert.equal(asked(lines, 'chart', { kpi: 'lines-added', vs: 'none' }).view, 'chart')
  assert.equal(asked(lines, 'chart', { kpi: 'spend' }), null)
})
test('every view has a picture of itself, a small one', () => {
  for (const name of Object.keys(VIEWS)) {
    const file = new URL(`../views/${name}/thumb.jpg`, import.meta.url)
    assert.ok(existsSync(file), `${name}: node dev/thumbs.mjs ${name}`)
    assert.ok(statSync(file).size < 60000, name)
  }
})
