import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { C } from './colors.js'
globalThis.location ??= { search: '', protocol: 'http:', host: 'x' }
globalThis.window ??= globalThis
globalThis.addEventListener ??= () => {}
const { THEME, FAMILIES, STEPS, colorOf, palette } = await import('./palette.js')
const { read: parseKpis, write, goodOf } = await import('../schema/tiles.js')

test('every family has every step, and a colour is found by its name', () => {
  for (const l of Object.values(FAMILIES)) {
    assert.equal(l.length, STEPS.length)
    for (const c of l) assert.match(c, /^#[0-9a-f]{6}$/)
  }
  assert.deepEqual(
    [colorOf('blue-500'), colorOf('blue-550'), colorOf('constructor-50'), colorOf(null)],
    ['#3b82f6', null, null, null],
  )
  assert.equal(palette('tint', 'rose-950').match(/<button/g).length, 198 + 18)
  assert.equal(Object.keys(THEME).length, Object.keys(FAMILIES).length) // the arrows go down a column
})
test('the theme is what the charts are drawn in', () => {
  const from = (f) => readFileSync(new URL(f, import.meta.url), 'utf8')
  const fleet = C.st
  assert.equal(Object.keys(fleet).length, 6)
  for (const [k, hex] of Object.entries(fleet)) assert.equal(colorOf(k), hex, k)
  for (const hex of from('./work.js')
    .match(/HUES = \[(.*?)\]/)[1]
    .match(/#\w+/g))
    assert.ok(
      Object.values(THEME).some(([c]) => c === hex),
      hex,
    )
})
test('polarity: what more or less of is neither good nor bad has none, unless a tile says so', () => {
  const [a, b, c, d] = parseKpis(
    'features-landed:b-avg:t-split,features-landed:b-avg:t-split:g-up,lead-time,lead-time:g-none',
  )
  assert.deepEqual(
    [a, b, c, d].map((k) => [goodOf(k), !!k.split]),
    [
      ['none', false],
      ['up', true],
      ['down', false],
      ['none', false],
    ],
  )
  assert.equal(
    write([a, b, c, d]),
    'features-landed:b-avg,features-landed:b-avg:t-split:g-up,lead-time,lead-time:g-none',
  )
  assert.equal(write(parseKpis('lead-time:g-down')), 'lead-time') // the KPI's own is not written
})
test('an accent and a chart colour are kept with the KPI, and only ones there are', () => {
  const same = (t) => assert.equal(write(parseKpis(t)), t)
  same('spend:t-neutral')
  same('spend:t-blue-500:a-rose-300')
  same('spend:b-avg:t-split')
  // no baseline, so no line and nothing to colour by same('spend')
  assert.equal(write(parseKpis('spend:t-split')), 'spend')
  same('spend:t-green:a-blue') // the theme's, which the accents were before there was a palette
  assert.equal(write(parseKpis('spend:t-blue-555:a-red;--x:a-constructor')), 'spend')
})
