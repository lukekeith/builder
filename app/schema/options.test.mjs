import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { check, read, text, unknown } from './options.js'
import { VIEWS } from '../views/index.js'

const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')),
  WAS = json('./was.json') // was.json: what each view's own code made of each text, before there was this
const optionsOf = (v) => [...v.options, ...v.addressing].filter((o) => o.type !== 'note')

test('every value read today reads the same', () => {
  for (const [id, keys] of Object.entries(WAS))
    for (const [key, all] of Object.entries(keys))
      for (const [was, texts] of all)
        for (const t of texts) {
          assert.deepEqual(read(VIEWS[id], t == null ? {} : { [key]: t })[key], was, `${id} ${key}=${t}`)
        }
})
test('every setting of every view is in that table', () => {
  for (const [id, v] of Object.entries(VIEWS))
    for (const o of optionsOf(v)) assert.ok(WAS[id]?.[o.key] || o.type === 'tiles', `${id} ${o.key}`)
})
test('read never throws, and always gives every key', () => {
  const odd = [
    null,
    undefined,
    3,
    'x',
    [],
    [1],
    { toString: null },
    Object.create(null),
    Symbol('x'),
    NaN,
    () => 1,
    { a: { b: 1 } },
  ]
  for (const v of Object.values(VIEWS)) {
    const keys = optionsOf(v)
      .map((o) => o.key)
      .sort()
    for (const raw of [...odd, ...odd.map((x) => Object.fromEntries(keys.map((k) => [k, x])))]) {
      assert.deepEqual(Object.keys(read(v, raw)).sort(), keys)
      assert.ok(Array.isArray(check(v, raw)))
      unknown(v, raw)
    }
  }
})
test('a value written as text reads back as itself', () => {
  for (const [id, keys] of Object.entries(WAS))
    for (const [key, all] of Object.entries(keys))
      for (const [was] of all) {
        const o = optionsOf(VIEWS[id]).find((x) => x.key === key)
        if (was !== null)
          assert.deepEqual(read(VIEWS[id], { [key]: text(o, was) })[key], was, `${id} ${key}: ${text(o, was)}`)
      }
})
test('what does not fit is said, and what is not known is not a misfit', () => {
  const v = VIEWS['tokens']
  assert.deepEqual(check(v, { period: '7', target: '3M', above: 'blue-500', side: 'left', kpis: 'off' }), [])
  assert.deepEqual(
    check(v, { period: 'soon', target: 'lots', above: 'blue-555', kpis: {} }).map((x) => x.key),
    ['target', 'above', 'kpis', 'period'].sort(
      (a, b) => v.options.findIndex((o) => o.key === a) - v.options.findIndex((o) => o.key === b),
    ),
  )
  assert.deepEqual([check(v, { elsewhere: '1' }), unknown(v, { elsewhere: '1', by: 'model' })], [[], ['elsewhere']])
  assert.deepEqual(check(v, { period: '', by: null }), []) // nothing kept is the default, not a mistake
})
test('a timeline as it was once kept is read as it is now', () => {
  const v = read(VIEWS['timeline'], { overview: '30d' })
  assert.deepEqual([v.span, v.controls, v.head], ['30d', 'none', 'show'])
})
test('KPI tiles read and write their text', () => {
  const v = VIEWS['kpis'],
    t = 'lead-time:hero:b-avg:t-split,spend:a-rose-300',
    o = v.addressing.find((x) => x.key === 'kpis')
  assert.equal(text(o, read(v, { kpis: t }).kpis), t)
  assert.equal(read(v, {}).kpis, null)
})
test('a number with two ends is held between them', () => {
  const o = [{ key: 'n', title: 'N', type: 'number', slider: true, min: 1, max: 10, default: 3 }]
  const at = (n) => read(o, n == null ? {} : { n }).n
  assert.deepEqual([at(null), at('7'), at('99'), at('-2'), at('x')], [3, 7, 10, 1, 3])
})
