import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { check } from './options.js'
import { settled, valueOfPick } from './picks.js'
import { VIEWS } from '../views/index.js'

const bars = JSON.parse(readFileSync(new URL('../../dev/parity/bars.json', import.meta.url), 'utf8'))
// on a bar and nowhere else: a moment to go to, or how many rows a drag shows
const ONLY = [/^#/, /^features on screen/, /^how far past now/, /^keep$/]
test('what is picked in a title bar and can be set says which setting it is, and each choice is one of its values', () => {
  for (const [name, controls] of Object.entries(bars))
    for (const [as, words] of Object.entries(controls)) {
      const o = VIEWS[name].options.find((x) => x.bar?.as === as)
      if (ONLY.some((x) => x.test(as))) {
        assert.equal(o, undefined, `${name}: ${as}`)
        continue
      }
      assert.ok(o, `${name}: “${as}” is a setting of none`)
      for (const w of words) {
        const v = valueOfPick(o, w)
        assert.notEqual(v, undefined, `${name}: ${as}: ${w}`)
        assert.deepEqual(check([o], { [o.key]: v }), [], `${name}: ${as}: ${w}`)
      }
    }
})
test('settings open with what the panel shows, and what they hold is no longer a pick', () => {
  const at = { config: { legend: 'both', size: 'runs' }, picks: { 'sized by': 'Runs at work, live', other: 'x' } }
  assert.deepEqual(settled(VIEWS.spread, { ...at, memory: { turning: false, share: { high: 0.3 } } }), {
    config: { legend: 'both', size: 'agents', turning: 'off' },
    picks: { other: 'x' },
    memory: { share: { high: 0.3 } },
  })
  assert.deepEqual(settled(VIEWS.spread, { config: null, picks: null, memory: null }), {
    config: {},
    picks: null,
    memory: null,
  })
  // words it no longer has: left as they are
  assert.deepEqual(settled(VIEWS.spread, { picks: { 'sized by': 'gone' } }).picks, { 'sized by': 'gone' })
})
test('a pick that puts other settings back does so', () => {
  const got = settled(VIEWS.focus, { config: { group: 'work', labels: 'corner' }, picks: { 'the map': 'Rework' } })
  assert.deepEqual(got.config, { labels: 'corner', map: 'rework' })
})
