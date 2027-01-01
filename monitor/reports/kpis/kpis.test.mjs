import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../../core/store.mjs'
import { KPIS, GROUPS, SOURCES, TOPICS, UNITS } from '../../../app/schema/kpi.js'
import { paceView } from '../../agents/pace.mjs'
import { waitsView } from '../../fleets/waits.mjs'
import { commitsOf, commitsBy } from '../commits.mjs'
import { focusOf } from '../focus.mjs'
import { DEFINITIONS, ORDER, kpisView } from './index.mjs'
import { counted, hours, figureOf, most } from './math.mjs'
import { ROWS } from './rows.mjs'
import { ownersOf } from '../../web/owners.mjs'

process.env.TZ = 'UTC' // the buckets are of this machine's days
const H = 36e5,
  DAY = 24 * H,
  NOW = Date.parse('2026-12-29T12:00:00.000Z')

test('what is counted, and hours of stretches: overlapping ones once or each', () => {
  const at = counted([
    [10, 2],
    [20, 3],
    [20, 1],
  ])
  assert.deepEqual([at(0, 9), at(0, 10), at(10, 20), at(0, 99)], [0, 2, 4, 6])
  const spans = [
    [0, 2 * H],
    [H, 3 * H],
    [5 * H, 6 * H],
  ]
  assert.deepEqual(
    [hours(spans)(0, 9 * H), hours(spans, true)(0, 9 * H), hours(spans, true)(2.5 * H, 5.5 * H), hours([])(0, 9)],
    [5, 4, 1, 0],
  )
})

test('a figure: the period before only where the records reach back over all of it', () => {
  const k = {
      sum: true,
      at: counted([
        [NOW - 8 * DAY, 4],
        [NOW - 6 * DAY, 2],
        [NOW - H, 1],
      ]),
      since: NOW - 20 * DAY,
    },
    f = figureOf(k, 7, NOW)
  assert.deepEqual([f.cur, f.prev, f.detail.length, f.before.length], [3, 4, 7, 7])
  assert.deepEqual(
    [f.detail, f.before],
    [
      [2, 0, 0, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 4, 0],
    ],
  ) // each day holds what fell in it
  const late = {
      sum: true,
      at: counted([
        [NOW - 13 * DAY, 1],
        [NOW - 7 * DAY - H, 2],
        [NOW - 7 * DAY + H, 8],
        [NOW - 6.6 * DAY, 16],
      ]),
      since: 0,
    },
    g = figureOf(late, 7, NOW)
  assert.deepEqual(
    [g.cur, g.detail.reduce((a, b) => a + b, 0), g.prev, g.before.reduce((a, b) => a + b, 0)],
    [0, 0, 3, 27],
  ) // today and the six days before; those before them up to this time of day
  assert.deepEqual(figureOf(k, 1, NOW).detail.slice(-3), [0, 1, 0]) // by the hour: the one at 11 is in the hour from 11
  const rate = (a, b) => (b - a) / H
  assert.deepEqual(
    [
      figureOf({ at: rate, since: 0 }, 1, NOW).detail[5],
      figureOf({ at: rate, since: 0 }, 7, NOW).detail,
      figureOf({ at: rate, since: 0 }, 1, NOW).look,
    ],
    [24, [24, 24, 24, 24, 24, 24, 12], DAY],
  ) // a rate by the hour is over the day up to then
  assert.deepEqual([figureOf(k, 30, NOW).prev, figureOf(k, 30, NOW).before], [null, []])
  // nothing on record: no line, not a line of noughts
  assert.deepEqual(figureOf({ at: () => null, since: null }, 7, NOW).detail, [])
})

test('the KPIs from the records', () => {
  const db = new Store(':memory:')
  try {
    for (const [id, root] of [
      ['p', '/home/me/shop'],
      ['t', '/private/tmp/try'],
    ]) {
      db.put('project', { id, identity: `n:${id}`, name: id })
      db.run("insert into project_path values ('m', ?, ?)", root, id)
    }
    db.meta('first_read', NOW - DAY)
    const agent = (id, kind, a, b, more = {}) => {
      db.put('agent', { id, project_id: 'p', kind, a, b, ...more })
      db.run('insert into stretch (agent_id, idx, a, b, n) values (?, 0, ?, ?, 1)', id, a, b)
    }
    agent('s', 'session', NOW - 4 * H, NOW - 2 * H)
    agent('i1', 'agent', NOW - 4 * H, NOW - 3 * H, { role: 'implement', task: 'T1', feature: 'cart' })
    // the same task again
    agent('i1b', 'agent', NOW - 3 * H, NOW - 2 * H, { role: 'implement', task: 'T1', feature: 'cart' })
    agent('f1', 'agent', NOW - 3 * H, NOW - 2 * H, { role: 'fix', task: 'T1', feature: 'cart' })
    agent('i2', 'agent', NOW - 2 * H, NOW - H, { role: 'implement', task: 'T2', feature: 'cart' })
    agent('i3', 'agent', NOW - H, NOW, { role: 'implement', task: 'T3', feature: 'cart' }) // still at it
    db.put('agent', {
      id: 'x',
      project_id: 't',
      kind: 'agent',
      role: 'implement',
      task: 'T1',
      a: NOW - 2 * H,
      b: NOW - H,
    }) // in a throwaway copy
    for (const [n, h] of [
      ['a', 2],
      ['b', 4],
      ['c', 9],
    ])
      db.put('feature', { id: n, project_id: 'p', name: n, picked_up: NOW - (h + 1) * H, landed_at: NOW - H })
    db.run("insert into spend values ('i1', ?, 'implement', 'opus', 2.5)", Math.floor((NOW - H) / 6e5))
    const { kpis: k } = kpisView(db, { now: NOW, commits: [NOW - 2 * DAY, NOW - H] }),
      cur = (id, d = 1) => k[id][d].cur
    assert.deepEqual(
      ['active-time', 'leverage', 'spend', 'features-landed', 'lead-time', 'tasks-done', 'first-pass', 'commits'].map(
        (id) => cur(id),
      ),
      [4, 2.5, 2.5, 3, 240, 2, 50, 1],
    )
    assert.equal(cur('commits', 7), 2)
    assert.equal(k['active-time'][7].prev, null) // read for a day: no saying what the week before held
    const lasting = kpisView(db, {
      now: NOW,
      lasting: [
        [NOW - 9 * DAY, 0.4],
        [NOW - 2 * DAY, 1],
        [NOW - H, 0.5],
      ],
    }).kpis['lasting-code']
    // each commit the same, whatever its size
    assert.deepEqual([lasting[7].cur, lasting[7].prev, lasting[7].n, lasting[1].cur, lasting[1].n], [75, 40, 2, 50, 1])
    assert.equal(kpisView(db, { now: NOW, lasting: [] }).kpis['lasting-code'][7].cur, null)
    assert.equal(kpisView(db, { now: NOW, lasting: null }).kpis['lasting-code'], undefined) // git could not be read
    assert.deepEqual(
      [kpisView(db, { now: NOW, lasting: 'reading' }).kpis['lasting-code'][7]].map((f) => [f.cur, f.reading]),
      [[null, true]],
    )
    assert.equal(kpisView(db, { now: NOW }).kpis.commits, undefined) // no git to ask: no figure, rather than nought
  } finally {
    db.close()
  }
})

test("commits: the person's own, on every branch, one picked onto another counted once", async () => {
  const root = mkdtempSync(join(homedir(), '.builder-kpis-')),
    db = new Store(':memory:')
  const git = (args, env = {}) =>
    execFileSync('git', ['-C', root, ...args], {
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', ...env },
      stdio: 'ignore',
    })
  try {
    git(['init', '-q'])
    git(['config', 'user.email', 'me@example.com'])
    git(['config', 'user.name', 'me'])
    git(['config', 'commit.gpgsign', 'false'])
    const commit = (m, more = []) => git(['commit', '-q', '--allow-empty', '-m', m, ...more])
    commit('one')
    git(['branch', 'other'])
    commit('two')
    commit('theirs', ['--author=x <x@example.com>'])
    git(['checkout', '-q', 'other'])
    git(['cherry-pick', '--allow-empty', 'HEAD@{1}~1'])
    db.put('project', { id: 'p', identity: 'n:p', name: 'p' })
    db.run("insert into project_path values ('m', ?, 'p')", root)
    assert.equal((await commitsOf(db)).length, 2)
    assert.deepEqual(
      (await commitsBy(db)).map((c) => c[1]),
      ['p', 'p'],
    )
    const none = new Store(':memory:')
    assert.equal(await commitsOf(none), null)
    none.close()
  } finally {
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('the KPIs of the fleet, of steps and of attention', () => {
  const db = new Store(':memory:')
  try {
    for (const p of ['p', 'q']) db.put('project', { id: p, identity: `n:${p}`, name: p })
    db.meta('first_read', NOW - 60 * DAY)
    const agent = (id, kind, a, b, more = {}) => {
      db.put('agent', { id, project_id: 'p', kind, a, b, ...more })
      db.run('insert into stretch (agent_id, idx, a, b, n, bins) values (?, 0, ?, ?, 3, ?)', id, a, b, '[0,2,1,1]')
    }
    agent('s', 'session', NOW - 4 * H, NOW - 2 * H)
    agent('z', 'session', NOW - 2 * H, NOW - H, { project_id: 'q' })
    const task = { role: 'implement', feature: 'cart', fleet: 1 }
    agent('r', 'run', NOW - 4 * H, NOW - H, { fleet: 1, feature: 'cart' })
    agent('i1', 'agent', NOW - 4 * H, NOW - 3 * H, { ...task, task: 'T1' })
    agent('i2', 'agent', NOW - 2 * H, NOW - H, { ...task, task: 'T2' })
    agent('f1', 'agent', NOW - 3 * H, NOW - 2.9 * H, { ...task, role: 'fix', task: 'T1' })
    db.put('feature', { id: 'c', project_id: 'p', name: 'cart', picked_up: NOW - 5 * H, landed_at: NOW - 0.5 * H })
    db.put('feature', { id: 'w', project_id: 'p', name: 'wish', picked_up: NOW - 5 * H, open: 1, status: 'parked' })
    db.put('stop', { id: 'x', project_id: 'p', feature: 'cart', at: NOW - 2.5 * H, status: 'parked' })
    db.put('stop', { id: 'y', project_id: 'p', feature: 'wish', at: NOW - H, status: 'parked' })
    db.put('run', { id: 'r2', feature_id: 'c', project_id: 'p', lane: 'build', a: NOW - 2 * H, b: NOW - H })
    db.run("insert into spend values ('r', ?, 'implement', 'opus', 6)", Math.floor((NOW - H) / 6e5))
    const step = Math.floor((NOW - H) / 6e5)
    db.run('insert into tally values (?, ?, 10, 1, 4, 50)', 'i2', step)
    db.run('insert into tally values (?, ?, 10, 0, 0, 7)', 'i1', step - 6)
    for (const [a, n, f] of [
      ['i2', step, 'a.js'],
      ['i2', step, 'b.js'],
      ['i1', step - 6, 'a.js'],
    ])
      db.run('insert into touched values (?, ?, ?)', a, n, f)
    for (const [a, h] of [
      ['s', 4],
      ['s', 3],
      ['z', 2],
      ['s', 1],
    ])
      db.run('insert into asked values (?, ?)', a, NOW - h * H)
    const { kpis: k } = kpisView(db, { now: NOW }),
      cur = (id) => +k[id][1].cur.toFixed(2)
    const want = {
      sessions: 2,
      'agent-runs': 4,
      'tool-calls': 18,
      'active-days': 1,
      consistency: 100,
      'fix-rounds': 0.5,
      waiting: 90,
      response: 30,
      'cost-per-feature': 6,
      'cost-per-task': 3,
      autonomy: 50,
      projects: 2,
      'files-changed': 2,
      'lines-added': 57,
      'test-runs': 4,
      'failed-steps': 5,
      switches: 2,
      'focus-share': 75,
      'tasks-per-hour': 0.67,
    }
    assert.deepEqual(Object.fromEntries(Object.keys(want).map((id) => [id, cur(id)])), want)
    assert.equal(k.forecast[1].cur, null) // nothing had landed before it to go by
    const f = focusOf(db, { agents: ownersOf(db).agents, now: NOW, commits: [[NOW - H, 'q']] })[1]
    // three hours in all: for one of them both projects were at work, half of it each's; the rows of any grouping add
    // up to it
    const sum = (key, of) => {
      const m = {}
      for (const r of f.rows) if (r[of]) m[r[key]] = +((m[r[key]] ?? 0) + r[of]).toFixed(3)
      return m
    }
    assert.deepEqual(sum('project', 'time'), { p: 2.5, q: 0.5 })
    assert.ok(Math.abs(Object.values(sum('work', 'time')).reduce((a, b) => a + b, 0) - 3) < 0.002)
    assert.ok(f.rows.every((r) => !r.act || Math.abs(r.act.reduce((a, b) => a + b, 0) - r.time) < 0.01))
    assert.deepEqual([sum('work', 'spend'), sum('project', 'commits'), f.had.time], [{ building: 6 }, { q: 1 }, true])
    // what is counted comes to what its KPI says
    for (const id of [
      'tool-calls',
      'agent-runs',
      'sessions',
      'tasks-done',
      'features-landed',
      'files-changed',
      'lines-added',
      'test-runs',
    ])
      assert.ok(Math.abs(f.rows.reduce((n, r) => n + (r[id] ?? 0), 0) - cur(id)) < 0.01, id)
    db.meta('untallied', 3)
    const early = focusOf(db, { agents: ownersOf(db).agents, now: NOW })
    assert.ok(early.reading.includes('lines-added') && !early[1].rows.some((r) => r['lines-added']))
    const again = kpisView(db, { now: NOW }).kpis
    // still being counted: said so, never nought
    assert.deepEqual([again.switches[1].cur, again.switches[1].reading, again.sessions[1].cur], [null, true, 2])
  } finally {
    db.close()
  }
})

test('forecasts: made from what had landed by then, the shorter time over the longer', () => {
  const db = new Store(':memory:')
  try {
    db.put('project', { id: 'p', identity: 'n:p', name: 'p' })
    const f = (id, a, took, tasks, build) => {
      db.put('feature', {
        id,
        project_id: 'p',
        name: id,
        picked_up: a,
        landed_at: a + took * H,
        size: JSON.stringify({ tasks }),
      })
      db.put('run', {
        id: `r${id}`,
        feature_id: id,
        project_id: 'p',
        lane: 'build',
        stage: 'build',
        a,
        b: a + build * H,
      })
    }
    // half an hour a task, an hour round it
    for (const [i, id] of ['a', 'b', 'c'].entries()) f(id, NOW - (60 - i * 10) * H, 3, 4, 2)
    f('d', NOW - 10 * H, 8, 6, 5) // so 4 hours were to be expected
    const k = kpisView(db, { now: NOW }).kpis.forecast
    assert.equal(k[1].cur, 50)
  } finally {
    db.close()
  }
})

test('the most at once', () => {
  const at = most([
    [0, 10],
    [5, 15],
    [10, 20],
  ])
  assert.deepEqual([at(0, 20), at(11, 14), at(16, 30), at(25, 30)], [2, 2, 1, 0])
})

test('every KPI has a figure from its source, and there is no figure without a KPI', () => {
  const dir = mkdtempSync(join(homedir(), '.kpi-all-')),
    db = new Store(join(dir, 'm.db'))
  try {
    const from = {
      kpis: kpisView(db, { now: NOW, commits: [], lasting: [] }).kpis,
      now: paceView(db, NOW).values,
      waits: waitsView(db, NOW),
    }
    for (const k of KPIS) if (k.source !== 'waits') assert.notEqual(from[k.source][k.id], undefined, k.id)
    for (const s of ['kpis', 'now'])
      assert.deepEqual(
        Object.keys(from[s]).sort(),
        KPIS.filter((k) => k.source === s)
          .map((k) => k.id)
          .sort(),
        s,
      )
    assert.deepEqual(
      KPIS.filter((k) => k.source === 'waits').map((k) => k.id),
      ['open-waits'],
    )
    assert.ok(from.waits)
  } finally {
    db.close()
    rmSync(dir, { recursive: true })
  }
})
test('every KPI says all that is asked of it, in words that are known', () => {
  assert.equal(new Set(KPIS.map((k) => k.id)).size, KPIS.length)
  for (const k of KPIS) {
    assert.ok(k.title && k.about && k.group in GROUPS && UNITS.includes(k.unit) && SOURCES.includes(k.source), k.id)
    assert.ok(
      ['up', 'down', 'none'].includes(k.good) && ['sum', 'rate', 'mid', 'max', 'days', 'last'].includes(k.how),
      k.id,
    )
    assert.ok(k.topics.length && k.topics.every((t) => TOPICS.includes(t)), k.id)
    assert.equal(!!k.motion, k.source === 'now', k.id)
  }
})

test('one KPI can be worked out by itself', () => {
  const k = DEFINITIONS.find((d) => d.id === 'first-pass'),
    made = k.make({ tasks: { all: () => 4, clean: () => 3, since: 9 } })
  assert.deepEqual([k.reads, made.at(0, 1), made.since], [['tasks'], 75, 9])
})
test('the definitions are the KPIs there are, both ways, and read rows there are', () => {
  const ids = DEFINITIONS.map((d) => d.id).sort()
  assert.deepEqual(
    ids,
    KPIS.filter((k) => k.source === 'kpis')
      .map((k) => k.id)
      .sort(),
  )
  assert.deepEqual([...ORDER].sort(), ids)
  for (const d of DEFINITIONS)
    for (const name of d.reads) assert.equal(typeof ROWS[name], 'function', `${d.id}: ${name}`)
})
