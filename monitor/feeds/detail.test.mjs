import test from 'node:test'
import assert from 'node:assert/strict'
import { readDetail } from './detail.mjs'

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

test('a transcript read as steps: what was done, never what was written', () => {
  const d = readDetail(
    [
      JSON.stringify({ type: 'ai-title', aiTitle: 'Cart totals' }),
      line(0, {
        type: 'user',
        message: { content: 'add a total to the cart <system-reminder>hidden</system-reminder>' },
      }),
      line(1, { type: 'user', isMeta: true, message: { content: 'not shown' } }),
      line(1, { type: 'user', isCompactSummary: true, message: { content: 'This session is being continued' } }),
      says(
        2,
        { type: 'text', text: 'Reading the cart first.\n```js\nconst secret = 1\n```\nThen the total.' },
        use('r1', 'Read', { file_path: '/Users/x/www/shop/src/cart.js' }),
        use('r2', 'Read', { file_path: '/Users/x/www/shop/src/total.js' }),
      ),
      back(3, 'r1', {}),
      back(3, 'r2', {}),
      says(4, use('e1', 'Edit', { file_path: '/Users/x/www/shop/src/cart.js', old_string: 'a', new_string: 'b\nc' })),
      back(6, 'e1', { structuredPatch: [{ lines: [' x', '-a', '+b', '+c', '+d'] }] }),
      says(
        7,
        use('b1', 'Bash', { command: 'npm test', description: 'Run the tests' }),
        use('b2', 'Bash', { command: "git commit -qm 'cart: a total' -m 'Co-Authored-By: x'" }),
        use('t1', 'ToolSearch', { query: 'x' }),
      ),
      back(9, 'b1', {}, { is_error: true }),
      back(9, 'b2', {
        bashEditDiff: {
          files: [{ filePath: '/Users/x/www/shop/a.txt', created: true, hunks: [{ lines: ['+1', '+2'] }] }],
        },
      }),
      says(
        9.5,
        use('b3', 'Bash', { command: "cd /x && git diff --stat | grep -n 'secret thing' ; SECRET=1 ./bin/run x" }),
      ),
      says(10, use('a1', 'Agent', { description: 'Review the total', subagent_type: 'reviewer', prompt: 'long' })),
      back(40, 'a1', { agentId: 'abc' }),
      says(41, use('b9', 'Bash', { command: 'sleep 9', description: 'Wait for the build' })),
    ].join('\n'),
  )
  assert.equal(d.title, 'Cart totals')
  assert.deepEqual(
    d.items.map((i) => i.kind),
    ['ask', 'say', 'read', 'edit', 'tests', 'commit', 'shell', 'agent', 'shell'],
  )
  assert.equal(d.items[0].text, 'add a total to the cart')
  assert.equal(d.items[1].text.includes('secret'), false) // code is left out of what it said
  // reads in a row are one step, paths from the project's root
  assert.deepEqual(d.items[2].files, ['src/cart.js', 'src/total.js'])
  // counted from the patch as recorded
  assert.deepEqual([d.items[3].file, d.items[3].added, d.items[3].removed, d.items[3].ms], ['src/cart.js', 3, 1, 2000])
  assert.deepEqual([d.items[4].text, d.items[4].failed], ['Run the tests', true])
  assert.deepEqual(
    [d.items[5].text, d.items[5].files],
    ['cart: a total', [{ file: 'a.txt', added: 2, removed: 0, created: true }]],
  )
  assert.deepEqual(
    [d.items[7].text, d.items[7].sub, d.agents.get('a1'), d.items[7].ms],
    ['Review the total', 'reviewer', 'abc', 30000],
  )
  assert.equal(d.items[6].text, 'git diff · grep · run') // undescribed: the programs it ran, not their arguments
  assert.deepEqual([d.items[8].running, d.items[7].running], [true, undefined]) // no result yet: still running
  assert.equal(JSON.stringify(d.items).includes('npm test'), false) // a shell step is its description, not its command
})

test('a request that is only a paste is named by the first line of it', () => {
  const asks = (content) => readDetail(line(0, { type: 'user', message: { content } })).items.map((i) => i.text)
  assert.deepEqual(asks('\n<pasted_content id="1">\n# Build a palette\n\nIt opens on K.\n</pasted_content id="1">'), [
    'Pasted: Build a palette',
  ])
  assert.deepEqual(asks('do this <pasted_content id="1">x</pasted_content>'), ['do this'])
})

test('a commit is named by its own message, not by a script that ran before it', () => {
  const name = (command) => readDetail(says(0, use('b', 'Bash', { command }))).items[0].text
  assert.equal(
    name('python3 - <<\'E\'\nimport json\nE\ngit add . && git commit -qm "cart: a total" -m "By: x"'),
    'cart: a total',
  )
  assert.equal(name('git commit -m "$(cat <<\'EOF\'\ncart: a total\n\nBy: x\nEOF\n)"'), 'cart: a total')
  assert.equal(name("git commit -F - <<'EOF'\ncart: a total\nEOF"), 'cart: a total')
  assert.equal(name('git commit --amend --no-edit'), 'a commit')
  assert.equal(name('cd app && git -C ../x -c user.name=me commit -m "cart: a total"'), 'cart: a total')
})

test('a command that only mentions a commit is not one', () => {
  const kind = (command) => readDetail(says(0, use('b', 'Bash', { command }))).items[0].kind
  assert.equal(kind("python3 - <<'E'\ntest(\"git add . && git commit -m 'x'\")\nE\nls"), 'shell')
  assert.equal(kind('grep -rn "git commit" src'), 'shell')
  assert.equal(kind('git log --oneline -3 && git show commit'), 'shell')
})

test('steps are kept in the database and the view is drawn from it alone', async () => {
  const { open } = await import('../core/store.mjs')
  const { writeSteps, detailView, detailIds } = await import('./detail.mjs')
  const db = open(':memory:'),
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
  const { open } = await import('../core/store.mjs'),
    { writeSteps } = await import('./detail.mjs'),
    { sessionView } = await import('./views.mjs')
  const db = open(':memory:')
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
