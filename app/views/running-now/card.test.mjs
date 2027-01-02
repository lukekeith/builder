import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardOf } from './card.js'

const M = 60000,
  T = new Date(2027, 0, 1, 12).getTime(),
  ago = (m) => T - m * M
/** what a card says, without its tags: its title, its line, [what, how] … and its note */
const said = (row, o) => {
  const html = cardOf(row, { T, live: T, project: 'shop', picks: true, ...o }),
    all = (tag) => [...html.matchAll(new RegExp(`<${tag}>([^<]*)</`, 'g'))].map((m) => m[1]),
    how = all('dd'),
    line = (name) => new RegExp(`class=${name}>([^<]*)<`).exec(html)?.[1] ?? null
  return [line('tt'), line('ts'), ...all('dt').map((k, i) => [k, how[i]]), line('tn')]
}
// a climbed feature: minutes from its start
const disp = (k, t, a, b, d = '') => ({ k, t, a, b, d })
const climbed = (o) => ({ a: 0, b: 1e5, open: true, status: 'building', size: { tasks: 9 }, ...o })
const row = (o) => ({ kind: 'feature', name: 'cart-totals', a: ago(90), till: T, state: 'going', fleet: 'f1', ...o })

// D5
test('the card of a feature that is going', () => {
  const runs = [{ a: 0, b: 1e5, label: 'build', lane: 'build', open: true }]
  runs[0].disp = [disp('implement', 2, 40, 60), disp('fix', 3, 70, 89, 'Fix <3>'), disp('task-review', 3, 80, 95)]
  const r = row({ climbed: climbed({ runs }), ahead: { end: 215, sd: 5, path: [] } })
  assert.deepEqual(said(r), [
    'cart-totals',
    'shop · feature · 1 h 30 m so far',
    ['doing', 'task-review'],
    ['task', '3 of 9'],
    ['to the merge', 'about 2 h 05 m'],
    ['agents out', '2 · fix, task-review'], // one that wrote a minute ago is still out
    'Click: opens it in full',
  ])
  // a while back only what ran then did
  assert.deepEqual(said(r, { live: T + 60 * M })[5], ['agents out', '1 · task-review'])
  const between = climbed({ runs: [{ ...runs[0], b: 89, open: false, disp: [] }], status: 'awaiting-walk' })
  assert.deepEqual(said(row({ climbed: between })).slice(2, 4), [
    ['doing', 'awaiting walk'],
    ['agents out', 'none'],
  ])
})
test('the card of one that waits for a person', () => {
  const runs = [{ a: 0, b: 60, label: 'build', lane: 'build', disp: [disp('implement', 'T4', 20, 60, 'Totals & tax')] }]
  const stopped = { state: 'asks', till: ago(25), climbed: climbed({ runs, status: 'parked' }) }
  assert.deepEqual(said(row(stopped)).slice(1, 5), [
    'shop · feature · 1 h 30 m so far',
    ['needs you', 'for 25 min'],
    ['stands at', 'parked'],
    ['task', '4 of 9 · Totals &amp; tax'],
  ])
  // D24
  assert.deepEqual(said(row({ state: 'asks', a: ago(25), till: ago(25), climbed: undefined, fleet: null })), [
    'cart-totals',
    'shop · feature · 25 min so far',
    ['needs you', 'for 25 min'],
    null,
  ])
})
test('the card of a session, and of one that is over', () => {
  const did = {
    A: ago(60),
    steps: [
      { a: 2, b: 3, act: 'edit', text: '', files: ['cart.js'] },
      { a: 50, b: 58, act: 'run', text: 'npm run build' },
    ],
    agents: [{ a: 40, b: 59, role: 'review' }],
    asks: [
      { a: 0, text: 'start' },
      { a: 30, text: 'add a running total' },
    ],
  }
  const r = row({ kind: 'session', name: 'Totals', a: ago(60), fleet: null, item: {}, did })
  assert.deepEqual(said(r, { picks: false }), [
    'Totals',
    'shop · session · 1 h 00 m so far',
    ['doing', 'run · npm run build'],
    ['task', 'add a running total'],
    ['agents out', '1 · review'],
    null,
  ])
  assert.deepEqual(said({ ...r, state: 'asks', till: ago(4) }).slice(2, 4), [
    ['needs you', 'for 4 min'],
    ['last did', 'run · npm run build'],
  ])
  assert.deepEqual(said({ ...r, kind: 'run', did: null, state: 'over', mark: 'done', till: ago(5) }), [
    'Totals',
    'shop · agent run · took 55 min',
    ['done', '5 min ago'],
    'Click: opens it in full',
  ])
})
