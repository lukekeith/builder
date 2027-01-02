import test from 'node:test'
import assert from 'node:assert/strict'
import { readDetail } from '../agents/detail.mjs'

const T0 = Date.parse('2026-12-01T10:00:00.000Z')
const line = (s, o) =>
  JSON.stringify({ cwd: '/Users/x/www/shop', timestamp: new Date(T0 + s * 1000).toISOString(), ...o })
const says = (s, ...content) => line(s, { type: 'assistant', message: { content } })
const back = (s, id, result, extra = {}) =>
  line(s, {
    type: 'user',
    message: { content: [{ type: 'tool_result', tool_use_id: id, ...extra }] },
    toolUseResult: result,
  })
const use = (id, name, input) => ({ type: 'tool_use', id, name, input })

test('steps are kept in the database and the view is drawn from it alone', async () => {
  const { Store } = await import('../core/store.mjs')
  const { writeSteps } = await import('../agents/detail.mjs'),
    { detailView, detailIds } = await import('./detail.mjs')
  const db = new Store(':memory:'),
    now = T0 + 60000
  db.put('project', { id: 'p1', identity: 'shop', name: 'shop', first_seen: T0, last_seen: T0 })
  db.put('agent', { id: 's1', project_id: 'p1', kind: 'session', a: T0, b: T0 + 50000, calls: 3 })
  db.put('agent', {
    id: 's1/agent-abc',
    project_id: 'p1',
    kind: 'agent',
    parent_id: 's1',
    a: T0,
    b: T0 + 30000,
    calls: 1,
  })
  db.put('agent', { id: 's2', project_id: 'p1', kind: 'session', a: T0, b: T0, calls: 1 })
  assert.deepEqual(detailIds(db, { ids: ['s1', 's2'] }), ['s1', 's2']) // neither has been read for its steps
  writeSteps(
    db,
    's1',
    readDetail(
      [
        JSON.stringify({ type: 'ai-title', aiTitle: 'Cart totals' }),
        line(0, { type: 'user', message: { content: 'add a total' } }),
        says(4, use('e1', 'Edit', { file_path: '/Users/x/www/shop/src/cart.js', old_string: 'a', new_string: 'b' })),
        back(5, 'e1', { structuredPatch: [{ lines: ['-a', '+b', '+c'] }] }),
        says(10, use('a1', 'Agent', { description: 'Review the total', subagent_type: 'reviewer' })),
        back(40, 'a1', { agentId: 'abc' }),
        says(45, use('b9', 'Bash', { command: 'sleep 9', description: 'Wait for the build' })),
      ].join('\n'),
    ),
  )
  writeSteps(
    db,
    's1/agent-abc',
    readDetail(
      [
        line(11, { type: 'user', message: { content: 'review it' } }),
        says(12, use('r1', 'Read', { file_path: '/Users/x/www/shop/src/cart.js' })),
      ].join('\n'),
    ),
  )
  assert.deepEqual(detailIds(db, { ids: ['s1', 's2'] }), ['s2'])
  const v = detailView(db, { ids: ['s1'] }, now),
    p = v.parts[0]
  assert.deepEqual([v.kind, v.title, v.project, p.going], ['session', 'Cart totals', 'shop', true])
  assert.deepEqual(
    p.items.map((i) => i.kind),
    ['ask', 'edit', 'agent', 'shell'],
  )
  assert.deepEqual([p.items[1].file, p.items[1].added, p.items[1].removed], ['src/cart.js', 2, 1])
  assert.deepEqual(
    p.items[2].items.map((i) => i.kind),
    ['read'],
  ) // the agent it sent out, by its own steps (what it was asked is left out)
  assert.equal(p.items[3].running, true)
  assert.deepEqual([p.totals.files, p.totals.added, p.totals.agents], [1, 2, 1])
  // the same steps over time, for the session's timeline: what was asked runs to the last thing done for it
  const { sessionView } = await import('./views.mjs'),
    t = sessionView(db, ['s1'], now)
  assert.deepEqual(t.asks, [{ a: 0, b: 0.75, text: 'add a total' }])
  assert.deepEqual(
    t.did.map((d) => [d[2], d[3], d[4]]),
    [
      ['edit', 'src/cart.js', ''],
      ['agent', 'Review the total', ''],
      ['shell', 'Wait for the build', 'running'],
    ],
  )
  assert.deepEqual(t.did[1].slice(0, 2), [0.167, 0.667])
  assert.equal(
    detailView(db, { ids: ['s1'] }, now + 3600000).parts[0].items.some((i) => i.running),
    false,
  ) // long quiet: nothing is running
  // in brief: the latest steps, an agent by what it came to, and the totals of all of it
  const b = detailView(db, { ids: ['s1'], brief: true }, now).parts[0]
  assert.deepEqual([b.items.length, b.cut, b.items[2].items, b.items[2].totals.steps], [4, 0, undefined, 1])
  assert.deepEqual(b.totals, p.totals)
  // a feature: the runs that built it, and no other
  db.put('feature', { id: 'p1/cart', project_id: 'p1', name: 'cart', open: 1 })
  db.put('run', { id: 'r1', project_id: 'p1', feature_id: 'p1/cart', lane: 'build', n: 1, a: T0, b: T0 })
  db.put('agent', { id: 's1', run_id: 'r1', kind: 'run', project_id: 'p1' })
  const f = detailView(db, { feature: 'p1/cart' }, now)
  assert.deepEqual([f.kind, f.title, f.parts.map((x) => x.id)], ['feature', null, ['s1']])
  assert.equal(detailView(db, { feature: 'p1/nothing' }, now), null)
  db.close()
})

test('the sample records fill every view the catalog draws, and nothing in them is in the future', async () => {
  const { sampleDb } = await import('../sample.mjs')
  const V = await import('./views.mjs'),
    { detailView } = await import('./detail.mjs')
  const now = T0,
    db = sampleDb(now),
    shop = db.get("select * from project where name = 'shop'")
  const work = V.workView(db, { now }),
    fleet = V.fleetView(db, shop, now),
    act = V.activityView(db, shop, now),
    spend = V.spendView(db, shop, now)
  assert.ok(work.units.length > 300 && work.fleets.some((f) => f.open)) // a month of work, and a fleet running now
  const live = fleet.sessions.at(-1)
  assert.ok(
    live.open && live.features.some((f) => f.open && f.status === 'building') && live.features.some((f) => !f.open),
  )
  assert.ok(
    act.stops.length >= 5 && spend.cells.length > 0 && Object.keys(act.sessions).length === fleet.sessions.length,
  )
  assert.ok(detailView(db, { fleetRun: db.get('select id from fleet_run where open = 1').id }, now).totals.files > 0)
  const going = db.get("select id from agent where kind = 'session' order by b desc limit 1").id
  assert.ok(detailView(db, { ids: [going] }, now).parts[0].going && V.sessionView(db, [going], now).parts.length === 1)
  for (const [table, col] of [
    ['stop', 'at'],
    ['run', 'a'],
    ['run', 'b'],
    ['agent', 'b'],
    ['step', 'at'],
    ['call', 'at'],
  ])
    assert.equal(db.get(`select count(*) n from ${table} where ${col} > ?`, now).n, 0, `${table}.${col}`)
  assert.deepEqual(
    db.all('select name from project order by name').map((p) => p.name),
    ['billing', 'blog', 'docs', 'mobile', 'shop'],
  )
  db.close()
})

test('a commit in a session is sized by what was changed since the one before it', async () => {
  const { Store } = await import('../core/store.mjs'),
    { writeSteps } = await import('../agents/detail.mjs'),
    { sessionView } = await import('./views.mjs')
  const db = new Store(':memory:')
  db.put('project', { id: 'p1', identity: 'shop', name: 'shop', first_seen: T0, last_seen: T0 })
  db.put('agent', { id: 's1', project_id: 'p1', kind: 'session', a: T0, b: T0 + 60000, calls: 4 })
  const edit = (t, id, f, hunk) => [
    says(t, use(id, 'Edit', { file_path: `/Users/x/www/shop/${f}`, old_string: 'a', new_string: 'b' })),
    back(t + 1, id, { structuredPatch: [{ lines: hunk }] }),
  ]
  writeSteps(
    db,
    's1',
    readDetail(
      [
        ...edit(1, 'e1', 'src/a.js', ['-a', '+b', '+c']),
        ...edit(4, 'e2', 'src/a.js', ['+d']),
        says(8, use('c1', 'Bash', { command: 'git commit -am "one"' })),
        back(9, 'c1', {}),
        ...edit(12, 'e3', 'b.js', ['-z']),
        says(15, use('c2', 'Bash', { command: 'git commit -am "two"' })),
        back(16, 'c2', {}),
      ].join('\n'),
    ),
  )
  assert.deepEqual(
    sessionView(db, ['s1'], T0 + 60000)
      .did.filter((d) => d[2] === 'commit')
      .map((d) => [d[3], d[5], d[6]]),
    [
      ['one', ['a.js'], [1, 3, 1]],
      ['two', ['b.js'], [1, 0, 1]],
    ],
  )
})
