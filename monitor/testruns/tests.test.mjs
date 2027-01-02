import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, utimesSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { FEEDS, check } from '../../app/lib/feeds.js'
import { sampleTests } from '../sample-tests.mjs'
import { testsView, viewOf, KEEP } from './tests.mjs'

const MIN = 60000
const NOW = new Date(2026, 11, 30, 15, 0).getTime()
const project = (requests, running = [], up = true) => ({
  id: 'p',
  name: 'shop',
  up,
  requests: requests.map((r, i) => ({ tier: 'commit', branch: 'builder/cart', createdAt: NOW - (20 - i) * MIN, ...r })),
  running: new Map(running),
})
const only = (p) => viewOf([p], NOW).runs[0]

test('the step is what the service says it is, and since when; the commands of one step are one stretch of it', () => {
  const steps = [
    { step: 'preparing', at: NOW - 9 * MIN },
    { step: 'checks', at: NOW - 8 * MIN, name: 'types', n: 1, of: 2 },
    { step: 'checks', at: NOW - 3 * MIN, name: 'lint', app: 'web', n: 2, of: 2 },
  ]
  const run = only(project([{ id: 'a', state: 'running' }], [['a', { limitMs: 15 * MIN, steps }]]))
  assert.equal(run.step, 'checks')
  assert.equal(run.since, NOW - 8 * MIN)
  assert.deepEqual(run.command, { name: 'lint', app: 'web', n: 2, of: 2, at: NOW - 3 * MIN, limit: 15 * MIN })
  assert.deepEqual(
    run.path.map((s) => s.step),
    ['queued', 'preparing', 'checks'],
  )
  assert.equal(run.feature, 'cart')
})
test('with nothing said, or a step there is none of, the step is not known: it is never guessed', () => {
  const at = NOW - 5 * MIN
  for (const said of [null, { steps: [] }, { steps: [{ step: 'dreaming', at }] }]) {
    const run = only(project([{ id: 'a', state: 'running', startedAt: at }], [['a', said]]))
    assert.equal(run.step, null)
    assert.equal(run.since, at)
    assert.equal(run.command, null)
  }
})
test('why one waits: another merge into the branch, a slot, or a service that is not up', () => {
  const merge = { tier: 'merge', target: 'main' },
    of = (requests, up) => viewOf([project(requests, [], up)], NOW).runs.at(-1)
  const going = { id: 'a', state: 'running', branch: 'builder/exports', ...merge }
  assert.deepEqual([of([going, { id: 'b', state: 'queued', ...merge }])].map((r) => [r.wait, r.after])[0], [
    'merge',
    'exports',
  ])
  assert.equal(of([going, { id: 'b', state: 'queued', ...merge, target: 'next' }]).wait, 'slot')
  assert.equal(of([going, { id: 'b', state: 'queued' }]).wait, 'slot')
  assert.equal(of([{ id: 'b', state: 'queued' }], false).wait, 'service')
  assert.equal(of([going], false).stopped, true)
})
test('one folded into another is not a run of its own, not even once it is over', () => {
  const verdict = { status: 'green', broke: [], failed: 0 },
    doneAt = NOW - MIN
  const { runs, today } = viewOf(
    [
      project([
        { id: 'a', state: 'folded', foldedInto: 'c' },
        { id: 'b', state: 'done', foldedInto: 'c', verdict, doneAt },
        { id: 'c', state: 'done', folds: 2, verdict, doneAt },
      ]),
    ],
    NOW,
  )
  assert.deepEqual(
    runs.map((r) => [r.id, r.folds]),
    [['p:c', 2]],
  )
  assert.deepEqual(today, { green: 1, red: 0, other: 0 })
})
test('one over for long is counted for its day and is the last there was, but is not sent', () => {
  const v = viewOf([project([{ id: 'a', state: 'done', verdict: { status: 'red' }, doneAt: NOW - KEEP - 1 }])], NOW)
  assert.equal(v.runs.length, 0)
  assert.deepEqual(v.today, { green: 0, red: 1, other: 0 })
  assert.equal(v.last.result, 'red')
})

test('from the files: read once when it is over, again while it is not, and nothing there is written', () => {
  const root = mkdtempSync(join(tmpdir(), 'tests-')),
    dir = join(root, '.builder', 'verify'),
    db = new Store(':memory:')
  mkdirSync(join(dir, 'requests'), { recursive: true })
  mkdirSync(join(dir, 'running'))
  db.put('project', { id: 'p', identity: 'name:shop', name: 'shop', first_seen: 1, last_seen: 1 })
  db.run("insert into project_path (machine, root, project_id) values ('m', ?, 'p')", root)
  let moved = NOW / 1000
  const id = (ago) => `${(NOW - ago).toString(36)}-abc`,
    put = (r) => {
      writeFileSync(join(dir, 'requests', `${r.id}.json`), JSON.stringify(r))
      utimesSync(join(dir, 'requests'), ++moved, moved)
    }
  const base = { tier: 'commit', branch: 'builder/cart', sha: 'f'.repeat(40), target: 'main' },
    a = { ...base, id: id(9 * MIN), createdAt: new Date(NOW - 9 * MIN).toISOString() }
  put({ ...a, state: 'running', startedAt: new Date(NOW - 8 * MIN).toISOString() })
  put({ ...base, id: id(9 * 86400000), state: 'queued', createdAt: new Date(NOW - 9 * 86400000).toISOString() })
  writeFileSync(join(dir, 'serve.pid'), '1')
  utimesSync(join(dir, 'serve.pid'), NOW / 1000, NOW / 1000)
  writeFileSync(join(dir, 'requests', 'half.json'), '{')
  let v = testsView(db, NOW)
  assert.deepEqual(
    v.runs.map((r) => [r.step, r.stopped]),
    [[null, false]],
  )
  // the step alone moves: no request was written
  writeFileSync(
    join(dir, 'running', `${a.id}.json`),
    JSON.stringify({ id: a.id, steps: [{ step: 'suites', at: NOW - 1000, name: 'unit' }] }),
  )
  v = testsView(db, NOW)
  assert.equal(v.runs[0].step, 'suites')
  const done = {
    ...a,
    state: 'done',
    doneAt: new Date(NOW).toISOString(),
    verdict: { status: 'red', regressions: [{ id: 'unit::a::adds', name: 'adds', introducedBy: 'abcdef0123' }] },
  }
  put(done)
  v = testsView(db, NOW)
  assert.deepEqual([v.runs[0].step, v.runs[0].result, v.runs[0].broke], ['result', 'red', [{ name: 'adds', by: 'abcdef0' }]]) // prettier-ignore
  put({ ...done, verdict: { status: 'green' } }) // it is over: what it says now is not looked at
  assert.equal(testsView(db, NOW).runs[0].result, 'red')
  const files = readdirSync(dir, { recursive: true }).map((f) => [f, statSync(join(dir, String(f))).mtimeMs])
  testsView(db, NOW)
  assert.deepEqual(
    readdirSync(dir, { recursive: true }).map((f) => [f, statSync(join(dir, String(f))).mtimeMs]),
    files,
  )
  db.close()
  rmSync(root, { recursive: true })
})
test('the made-up runs: every step, every way to end that they promise, and as the feed is described', () => {
  const ids = Object.fromEntries(['shop', 'billing', 'blog', 'mobile', 'docs'].map((n) => [n, n])),
    steps = new Set(),
    ends = new Set(),
    waits = new Set(),
    bad = new Set()
  let back = false,
    was = new Map(),
    folds = 0
  for (let s = 0; s < 360; s += 2) {
    const now = 1800000000000 + s * 1000,
      v = viewOf(sampleTests(ids, now), now)
    for (const x of check(FEEDS.tests, v)) if (x.state === 'missing' || x.state === 'wrong') bad.add(x.at)
    for (const r of v.runs) {
      steps.add(r.step)
      if (r.result) ends.add(r.result)
      if (r.wait) waits.add(r.wait)
      folds = Math.max(folds, r.folds)
      if (was.get(r.id) === 'checks' && r.step === 'queued') back = true
    }
    was = new Map(v.runs.map((r) => [r.id, r.step]))
  }
  assert.deepEqual([...bad], [])
  assert.deepEqual([...steps].map(String).sort(), [
    'checks',
    'judging',
    'null',
    'preparing',
    'queued',
    'result',
    'suites',
    'tracing',
  ])
  assert.deepEqual([...ends].sort(), ['cancelled', 'conflict', 'env-broken', 'green', 'red'])
  assert.deepEqual([...waits].sort(), ['merge', 'slot'])
  assert.ok(back, 'one goes back to the queue')
  assert.equal(folds, 1)
})
