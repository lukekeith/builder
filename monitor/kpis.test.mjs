import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { open } from './store.mjs'
import { counted, hours, figureOf, kpisView, commitsOf } from './kpis.mjs'

const H = 36e5, DAY = 24 * H, NOW = Date.parse('2026-12-29T12:00:00.000Z')

test('what is counted, and hours of stretches: overlapping ones once or each', () => {
  const at = counted([[10, 2], [20, 3], [20, 1]])
  assert.deepEqual([at(0, 9), at(0, 10), at(10, 20), at(0, 99)], [0, 2, 4, 6])
  const spans = [[0, 2 * H], [H, 3 * H], [5 * H, 6 * H]]
  assert.deepEqual([hours(spans)(0, 9 * H), hours(spans, true)(0, 9 * H), hours(spans, true)(2.5 * H, 5.5 * H), hours([])(0, 9)], [5, 4, 1, 0])
})

test('a figure: the period before only where the records reach back over all of it', () => {
  const k = { sum: true, at: counted([[NOW - 8 * DAY, 4], [NOW - 6 * DAY, 2], [NOW - H, 1]]), since: NOW - 20 * DAY }, f = figureOf(k, 7, NOW)
  assert.deepEqual([f.cur, f.prev, f.detail.length, f.before.length], [3, 4, 84, 84])
  assert.equal(f.detail.at(-1), 12) // one in two hours is a pace of twelve a day
  assert.ok(Math.abs(f.detail.reduce((a, b) => a + b, 0) * (2 / 24) - 3) < 1e-9)
  assert.deepEqual([figureOf(k, 30, NOW).prev, figureOf(k, 30, NOW).before], [null, []])
  assert.deepEqual(figureOf({ at: () => null, since: null }, 7, NOW).detail, []) // nothing on record: no line, not a line of noughts
})

test('the KPIs from the records', () => {
  const db = open(':memory:')
  try {
    for (const [id, root] of [['p', '/home/me/shop'], ['t', '/private/tmp/try']]) { db.put('project', { id, identity: `n:${id}`, name: id }); db.run("insert into project_path values ('m', ?, ?)", root, id) }
    db.meta('first_read', NOW - DAY)
    const agent = (id, kind, a, b, more = {}) => { db.put('agent', { id, project_id: 'p', kind, a, b, ...more }); db.run('insert into stretch (agent_id, idx, a, b, n) values (?, 0, ?, ?, 1)', id, a, b) }
    agent('s', 'session', NOW - 4 * H, NOW - 2 * H)
    agent('i1', 'agent', NOW - 4 * H, NOW - 3 * H, { role: 'implement', task: 'T1', feature: 'cart' })
    agent('i1b', 'agent', NOW - 3 * H, NOW - 2 * H, { role: 'implement', task: 'T1', feature: 'cart' }) // the same task again
    agent('f1', 'agent', NOW - 3 * H, NOW - 2 * H, { role: 'fix', task: 'T1', feature: 'cart' })
    agent('i2', 'agent', NOW - 2 * H, NOW - H, { role: 'implement', task: 'T2', feature: 'cart' })
    agent('i3', 'agent', NOW - H, NOW, { role: 'implement', task: 'T3', feature: 'cart' }) // still at it
    db.put('agent', { id: 'x', project_id: 't', kind: 'agent', role: 'implement', task: 'T1', a: NOW - 2 * H, b: NOW - H }) // in a throwaway copy
    for (const [n, h] of [['a', 2], ['b', 4], ['c', 9]]) db.put('feature', { id: n, project_id: 'p', name: n, picked_up: NOW - (h + 1) * H, landed_at: NOW - H })
    db.run("insert into spend values ('s', ?, 'implement', 'opus', 2.5)", Math.floor((NOW - H) / 6e5))
    const { kpis: k } = kpisView(db, { now: NOW, commits: [NOW - 2 * DAY, NOW - H] }), cur = (id, d = 1) => k[id][d].cur
    assert.deepEqual(['active-time', 'leverage', 'spend', 'features-landed', 'lead-time', 'tasks-done', 'first-pass', 'commits'].map((id) => cur(id)), [4, 2.5, 2.5, 3, 240, 2, 50, 1])
    assert.equal(cur('commits', 7), 2)
    assert.equal(k['active-time'][7].prev, null) // read for a day: no saying what the week before held
    const lasting = kpisView(db, { now: NOW, lasting: [[NOW - 9 * DAY, 0.4], [NOW - 2 * DAY, 1], [NOW - H, 0.5]] }).kpis['lasting-code']
    assert.deepEqual([lasting[7].cur, lasting[7].prev, lasting[7].n, lasting[1].cur, lasting[1].n], [75, 40, 2, 50, 1]) // each commit the same, whatever its size
    assert.equal(kpisView(db, { now: NOW, lasting: [] }).kpis['lasting-code'][7].cur, null)
    assert.equal(kpisView(db, { now: NOW, lasting: null }).kpis['lasting-code'], undefined) // git could not be read
    assert.deepEqual([kpisView(db, { now: NOW, lasting: 'reading' }).kpis['lasting-code'][7]].map((f) => [f.cur, f.reading]), [[null, true]])
    assert.equal(kpisView(db, { now: NOW }).kpis.commits, undefined) // no git to ask: no figure, rather than nought
  } finally { db.close() }
})

test('commits: the person\'s own, on every branch, one picked onto another counted once', async () => {
  const root = mkdtempSync(join(homedir(), '.builder-kpis-')), db = open(':memory:')
  const git = (args, env = {}) => execFileSync('git', ['-C', root, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', ...env }, stdio: 'ignore' })
  try {
    git(['init', '-q']); git(['config', 'user.email', 'me@example.com']); git(['config', 'user.name', 'me']); git(['config', 'commit.gpgsign', 'false'])
    const commit = (m, more = []) => git(['commit', '-q', '--allow-empty', '-m', m, ...more])
    commit('one'); git(['branch', 'other']); commit('two'); commit('theirs', ['--author=x <x@example.com>'])
    git(['checkout', '-q', 'other']); git(['cherry-pick', '--allow-empty', 'HEAD@{1}~1'])
    db.put('project', { id: 'p', identity: 'n:p', name: 'p' }); db.run("insert into project_path values ('m', ?, 'p')", root)
    assert.equal((await commitsOf(db)).length, 2)
    const none = open(':memory:'); assert.equal(await commitsOf(none), null); none.close()
  } finally { db.close(); rmSync(root, { recursive: true, force: true }) }
})
