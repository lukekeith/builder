import test from 'node:test'
import assert from 'node:assert/strict'
import { squarify, label, pivot, agentsBy, steady, possible, MAPS } from './treemap.js'

const measure = (t) => t.length * 0.55,
  at = (name, w, h, want) => label(name, '6.0 h · 15%', { w, h, want, measure })
test('the blocks fill the box, each by its value', () => {
  const r = squarify([6, 3, 1], 0, 0, 100, 50)
  assert.equal(Math.round(r.reduce((a, b) => a + b.w * b.h, 0)), 5000)
  assert.equal(Math.round(r.find((b) => b.i === 0).w * r.find((b) => b.i === 0).h), 3000)
})
test('words with room are the size their value asks for, in one line, the value under them', () => {
  const l = at('returns', 400, 300, 40)
  assert.deepEqual([l.lines, l.value], [['returns'], true])
  assert.ok(l.fit >= 40)
})
test('a long name is broken in two where that lets it be larger, and never wider or taller than its block', () => {
  const l = at('catalog search', 120, 160, 40)
  assert.deepEqual(l.lines, ['catalog', 'search'])
  for (const [w, h] of [
    [60, 200],
    [120, 40],
    [300, 60],
    [90, 90],
  ]) {
    const x = at('saved-cart reminders', w, h, 50)
    if (x && !x.cut) {
      const s = Math.min(x.fit, 50)
      assert.ok(Math.max(...x.lines.map(measure)) * s <= w)
      assert.ok(x.lines.length * s * 1.12 + (x.value ? Math.max(10, s / 2) * 1.3 : 0) <= h)
    }
  }
})
test('with less room the value goes first, then the name is cut short, then there is nothing', () => {
  assert.equal(at('returns', 60, 20, 30).value, false)
  assert.equal(at('a-name-too-long-for-this', 60, 20, 30).cut, true)
  assert.equal(at('returns', 20, 20, 30), null)
})

const row = (project, feature, work, time, was = 0, more = {}) => ({
  project,
  feature,
  work,
  model: 'm',
  time,
  was: { time: was },
  act: [time / 2, time / 2, 0, 0, 0, 0],
  ...more,
})
const ROWS = [
    row('a', 'x', 'building', 4, 2),
    row('a', 'x', 'fixing', 2, 3),
    row('a', null, 'at the keyboard', 3),
    row('b', 'x', 'building', 1),
  ],
  had = { time: true }
test('the same rows, put together any way, come to the same', () => {
  const sum = (l) => l.reduce((n, g) => n + g.value, 0)
  for (const group of ['project', 'work', 'model', 'act'])
    for (const within of ['none', 'project', 'feature', 'work', 'model', 'act']) {
      const l = pivot(ROWS, { group, within, size: 'time', had })
      assert.equal(sum(l), 10)
      for (const g of l) assert.ok(Math.abs(sum(g.parts) - g.value) < 1e-9)
    }
  const [a, b] = pivot(ROWS, { group: 'project', within: 'feature', size: 'time', had })
  assert.deepEqual(
    [a.name, a.value, a.prev, a.parts.map((p) => [p.name, p.value, p.work]), b.value],
    [
      'a',
      9,
      5,
      [
        ['x', 6, 'building'],
        ['no feature', 3, 'at the keyboard'],
      ],
      1,
    ],
  )
})
test('a map of features leaves out work for none, and keeps two of one name apart', () =>
  assert.deepEqual(
    pivot(ROWS, { ...MAPS.rework, had }).map((g) => [g.key, g.value]),
    [
      ['a|x', 6],
      ['b|x', 1],
    ],
  ))
test('what is not on record is not asked for', () => {
  assert.deepEqual(possible({ group: 'work', within: 'model', size: 'commits' }), {
    group: 'project',
    within: 'none',
    size: 'commits',
  })
  assert.equal(possible({ group: 'project', within: 'act', size: 'spend' }).size, 'time')
  assert.deepEqual(possible({ group: 'work', within: 'feature', size: 'features-landed' }), {
    group: 'project',
    within: 'feature',
    size: 'features-landed',
  })
  assert.equal(possible({ group: 'work', within: 'model', size: 'lines-added' }).group, 'work')
  assert.equal(possible({ group: 'work', within: 'work', size: 'time' }).within, 'none')
  assert.equal(pivot(ROWS, { group: 'project', within: 'feature', size: 'time', had: { time: false } })[0].prev, null)
})
test('many are cut to the largest, the rest as one', () => {
  const l = pivot(
    Array.from({ length: 30 }, (_, i) => row(`p${i}`, null, 'other', i + 1)),
    { group: 'project', within: 'none', size: 'time' },
  )
  assert.deepEqual([l.length, l.at(-1).name], [9, '22 other projects'])
})
test('of many features the largest are shown, and the whole is still that of all of them', () => {
  const l = pivot(
    Array.from({ length: 30 }, (_, i) => row('p', `f${i}`, 'fixing', i + 1)),
    { ...MAPS.rework, had },
  )
  assert.deepEqual([l.length, l.of, l.total, l[0].name], [12, 30, 465, 'f29'])
})
test('agents at work: one that has written nothing is still seen, and blocks stay in place until the sizes are well out of order', () => {
  const l = agentsBy(
    [
      { id: '1', name: 'n', project: 'a', work: 'fixing', out: 100, a: 1 },
      { id: '2', name: 'm', project: 'a', work: 'building', out: 0, a: 2 },
    ],
    'project',
  )
  assert.deepEqual([l[0].out, l[0].parts[1].value], [100, 5])
  const x = (key, value) => ({ key, value }),
    keys = (l) => l.map((i) => i.key)
  assert.deepEqual(keys(steady(['a', 'b'], [x('b', 12), x('a', 10)])), ['a', 'b'])
  assert.deepEqual(keys(steady(['a', 'b'], [x('b', 20), x('a', 10)])), ['b', 'a'])
  assert.deepEqual(keys(steady(['a'], [x('b', 20), x('a', 10)])), ['b', 'a'])
})
