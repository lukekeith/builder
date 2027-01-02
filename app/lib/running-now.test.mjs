import test from 'node:test'
import assert from 'node:assert/strict'
import { itemsOf } from './items.js'
import { SPAN, heights, lastEnded, marksOf, moreOf, outside, rowsAt, scaleOf, steady, zoomed } from './running-now.js'

const M = 60000,
  NOW = new Date(2027, 0, 1, 12).getTime(),
  ago = (m) => NOW - m * M
const run = (a, b, o = {}) => ({ id: `r${a}`, lane: 'build', stage: 'build', a: ago(a), b: ago(b), disp: [], ...o })
const feature = (name, o = {}) => ({
  id: `p1/${name}`,
  name,
  project: 'p1',
  open: true,
  status: 'building',
  a: ago(90),
  b: NOW,
  progress: { pct: 60, label: 'build' },
  readings: [],
  runs: [run(90, 0, { open: true })],
  ...o,
})
const merged = (name, a, b) => feature(name, { open: undefined, a: ago(a), b: ago(b), runs: [run(a, b)] })
const unit = (id, a, b, o = {}) => ({
  id,
  p: 0,
  k: 'session',
  title: id,
  feature: null,
  a: ago(a),
  b: ago(b),
  n: 9,
  ...o,
})
const fleet = (feats, o = {}) => ({ id: 'f1', p: 0, a: ago(90), b: NOW, open: true, feats, ...o })
const wait = (name, m, p = 'p1') => ({
  id: `${p}/${name}`,
  project: 'shop',
  feature: name,
  status: 'parked',
  at: ago(m),
})
const records = ({ units = [], fleets = [], ...o } = {}) => {
  const work = { projects: ['shop', 'blog'], ids: ['p1', 'p2'], units, fleets }
  return { work, items: itemsOf(work), features: [], waits: [], sessions: null, only: null, ...o }
}
const said = (r, T = NOW) => rowsAt(r, T, NOW).map((x) => [x.name, x.state, x.mark])
const still = (name, pct, status) => feature(name, { status, progress: { pct }, b: ago(5), runs: [run(90, 5)] })

test('a feature going, between runs or stopped, and a session at work', () => {
  const r = records({
    features: [still('stuck', 40, 'parked'), still('between', 50, 'held'), feature('going')],
    fleets: [fleet(['going', 'between', 'stuck'])],
    waits: [wait('stuck', 5)],
    units: [unit('s1', 200, 150), unit('s1', 60, 0.5), unit('h', 30, 0, { k: 'run', feature: 'going' })],
  })
  assert.deepEqual(said(r), [
    ['going', 'going', null],
    ['between', 'going', null],
    ['stuck', 'asks', null],
    ['s1', 'going', null],
  ])
  const [going, , stuck] = rowsAt(r, NOW, NOW)
  assert.deepEqual([going.project, going.fleet, going.kind, stuck.till], ['p1', 'f1', 'feature', ago(5)])
  assert.deepEqual(said({ ...r, only: 'p2' }), [])
})
// D1
test('no row: an idle session, a wait put aside, a feature whose fleet is over', () => {
  const sessions = { sessions: { s1: { busy: false, since: ago(30) } } }
  const x = (status, open) => records({ features: [still('x', 40, status)], fleets: [fleet(['x'], { open })] })
  for (const r of [records({ units: [unit('s1', 60, 30)], sessions }), x('parked', true), x('held')])
    assert.deepEqual(said(r), [])
})
// D9, D11
test('a session that asks says so at the present alone', () => {
  const units = [unit('s1', 60, 3)],
    on = (o) => ({ sessions: { s1: { busy: true, since: ago(3), ...o } } })
  const [row] = rowsAt(records({ units, sessions: on({ asks: true }) }), NOW, NOW)
  assert.deepEqual([row.state, row.till], ['asks', ago(3)])
  assert.deepEqual(said(records({ units, sessions: on({ asks: true }) }), ago(4)), [['s1', 'going', null]])
})
// D10, D23
test('one that ends stays ten minutes', () => {
  const closed = { sessions: {} },
    one = (id, b, o) => said(records({ units: [unit(id, 60, b, o)], sessions: closed }))
  assert.deepEqual(said(records({ features: [merged('m', 90, 9), merged('n', 90, 11)] })), [['m', 'over', 'merged']])
  assert.deepEqual([one('s', 9), one('s', 11)], [[['s', 'over', 'done']], []])
  const run = { k: 'run' }
  assert.deepEqual(
    [one('h', 9, run), one('h', 11, run), one('h', 21, run)],
    [[['h', 'going', null]], [['h', 'over', 'done']], []],
  )
  const [row] = rowsAt(
    records({ units: [unit('s', 60, 15), unit('s/a', 20, 4, { k: 'agent' })], sessions: closed }),
    NOW,
    NOW,
  )
  assert.deepEqual([row.state, row.till], ['over', ago(4)])
})
// D24
test('names alike are told apart, and one with no run still asks', () => {
  const features = [
    ['p1', 'shop'],
    ['p2', 'blog'],
  ].map(([project, p]) => feature('', { id: `${project}/login`, project, name: `login · ${p}` }))
  const rows = rowsAt(records({ features, waits: [wait('login', 2, 'p2')] }), NOW, NOW)
  assert.deepEqual(rows.map((r) => [r.name, r.project, r.state]).sort(), [
    ['login', 'p1', 'going'],
    ['login', 'p2', 'asks'],
  ])
  const [lost] = rowsAt(records({ waits: [wait('lost', 20)] }), NOW, NOW)
  assert.deepEqual([lost.name, lost.state, lost.a, lost.fleet], ['lost', 'asks', ago(20), null])
})
// D11, D23
test('at an earlier moment the rows are what ran then', () => {
  const r = records({
    features: [merged('a', 150, 100), merged('m', 200, 125), feature('later')],
    waits: [wait('a', 1)],
    units: [unit('long', 200, 118), unit('short', 150, 125), unit('gone', 180, 135)],
  })
  assert.deepEqual(said(r, ago(120)), [
    ['m', 'over', 'merged'],
    ['a', 'going', null],
    ['long', 'going', null],
    ['short', 'over', 'done'],
  ])
  const open = records({ features: [feature('o', { runs: [run(90, 60)] })] })
  assert.deepEqual([said(open, ago(70)).length, said(open, ago(45)).length], [1, 0])
})
// D12
test('rows keep their places until one joins or leaves', () => {
  const at = (pcts) =>
    rowsAt(records({ features: Object.entries(pcts).map(([n, pct]) => feature(n, { progress: { pct } })) }), NOW, NOW)
  const was = at({ x: 50, y: 40 }).map((r) => r.key),
    names = (pcts) => steady(at(pcts), was).map((r) => r.name)
  assert.deepEqual(
    [names({ x: 50, y: 60 }), names({ x: 50, y: 60, z: 55 })],
    [
      ['x', 'y'],
      ['y', 'z', 'x'],
    ],
  )
})
test('features are in the order of how far they are drawn', () => {
  const features = [feature('going'), still('full', null, 'parked'), merged('old', 300, 200), merged('landed', 90, 5)]
  const asked = []
  const levelOf = (f, t) => {
    asked.push([f.name, t])
    return { going: 0.6, full: 0.98 }[f.name]
  }
  const r = { ...records({ features, waits: [wait('full', 5), wait('lost', 3)] }), levelOf }
  assert.deepEqual(
    rowsAt(r, NOW, NOW).map((x) => [x.name, x.near]),
    [
      ['landed', 1],
      ['full', 0.98],
      ['going', 0.6],
      ['lost', 0],
    ],
  )
  // where each is drawn to, and no more than those with a row
  assert.deepEqual(asked, [
    ['going', NOW],
    ['full', ago(5)],
  ])
  const then = { ...records({ features: [feature('a'), feature('b', { a: ago(80) })] }) }
  assert.deepEqual(
    rowsAt({ ...then, levelOf: (f) => ({ a: 0.2, b: 0.7 })[f.name] }, ago(30), NOW).map((x) => x.name),
    ['b', 'a'],
  )
})
// D13
test('rows share the height down to their least', () => {
  const rows = (f, s) => [
    ...Array(f).fill({ kind: 'feature', state: 'going' }),
    ...Array(s).fill({ kind: 'session', state: 'asks' }),
  ]
  const round = ({ each, over }) => [each.map((h) => +h.toFixed(1)), over]
  for (const [room, each, over] of [
    [9000, [125.8, 74, 74], 0],
    [185, [85, 50, 50], 0],
    [160, [72, 44, 44], 0],
    [120, [64, 44, 44], 32],
  ])
    assert.deepEqual(round(heights(rows(1, 2), room)), [each, over])
  assert.deepEqual(outside(rows(1, 2), [64, 44, 44], 0, 120), { above: { n: 0, asks: 0 }, below: { n: 1, asks: 1 } })
  assert.deepEqual(
    [moreOf({ n: 9, asks: 1 }, 'below'), moreOf({ n: 3, asks: 2 }, 'above')],
    ['9 more below · 1 needs you', '3 more above · 2 need you'],
  )
})
// D4, D14
test('time is even on both sides of now', () => {
  const H = 60 * M,
    { x, per } = scaleOf(1000, NOW, SPAN)
  for (const [t, px] of [
    [NOW, 700],
    [NOW - 3 * H, 0],
    [NOW - 1.5 * H, 350],
    [NOW + 1.5 * H, 1050],
  ])
    assert.ok(Math.abs(x(t) - px) < 1e-6)
  assert.deepEqual([zoomed(SPAN, 1e5), zoomed(SPAN, -1e5)], [24 * H, 20 * M])
  assert.deepEqual(
    marksOf(NOW - H, NOW + H, per).map((t) => (t - NOW) / M),
    [-60, -30, 0, 30, 60],
  )
})
test('with nothing running, what ended last is known', () => {
  const r = records({ features: [merged('m', 300, 200)], units: [unit('s', 200, 100)] })
  assert.deepEqual([lastEnded(r, NOW), lastEnded(records(), NOW)], [{ name: 's', at: ago(100) }, null])
})
// D1
test('a feature at work stays on a clock left behind, however long ago the feed was read', () => {
  const quiet = feature('long', { b: ago(5), runs: [run(90, 5, { open: true })] })
  assert.deepEqual(said(records({ features: [quiet] }), ago(2)), [['long', 'going', null]])
})
