import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { api } from '../web/api.mjs'
import { ownersOf } from '../web/owners.mjs'
import { waitsView, commandOf, recordOf } from './waits.mjs'

const T0 = Date.parse('2026-12-01T10:00:00.000Z'),
  MIN = 60000
const OVERLAP = 'needs you: your uncommitted changes overlap this feature — 1 file: a.js — next: /builder:fleet:status'
function seeded() {
  const root = mkdtempSync(join(tmpdir(), "monitor-it's-")),
    db = new Store(':memory:')
  mkdirSync(join(root, '.builder', 'fleet'), { recursive: true })
  mkdirSync(join(root, 'docs', 'features', 'cart'), { recursive: true })
  writeFileSync(join(root, 'docs/features/cart/MANIFEST.md'), '# cart\n')
  mkdirSync(join(root, '.builder/fleet/parked/cart'), { recursive: true })
  writeFileSync(
    join(root, '.builder/fleet/parked/cart/PARKED.md'),
    '# cart — parked\n\n## What is stuck\nThe total is wrong\nafter a refund.\n\n## Recommended next step\nRule on D4.\n',
  )
  writeFileSync(
    join(root, '.builder/fleet/fleet.json'),
    JSON.stringify({
      features: {
        cart: { status: 'parked', reason: 'a decision is open — next: answer D4' },
        tax: { status: 'parked', reason: OVERLAP },
      },
    }),
  )
  db.put('project', { id: 'p1', identity: 'name:shop', name: 'shop' })
  db.run("insert into project_path (machine, root, project_id) values ('m', ?, 'p1')", root)
  for (const [name, status] of [
    ['cart', 'parked'],
    ['tax', 'parked'],
    ['returns', 'building'],
  ])
    db.put('feature', { id: `p1/${name}`, project_id: 'p1', name, open: true, status, picked_up: T0 })
  db.put('stop', { id: 's0', project_id: 'p1', feature: 'cart', at: T0, status: 'parked', why: 'an old one' })
  db.put('run', {
    id: 'r1',
    feature_id: 'p1/cart',
    project_id: 'p1',
    n: 2,
    lane: 'build',
    a: T0 + 10 * MIN,
    b: T0 + 20 * MIN,
  })
  db.put('stop', {
    id: 's1',
    project_id: 'p1',
    feature: 'cart',
    at: T0 + 20 * MIN,
    status: 'parked',
    why: 'a decision is open',
    next: 'answer D4',
  })
  db.put('stop', { id: 's2', project_id: 'p1', feature: 'tax', at: T0 + 30 * MIN, status: 'parked', why: 'overlap' })
  return {
    db,
    root,
    done: () => {
      db.close()
      rmSync(root, { recursive: true, force: true })
    },
  }
}

test('what is waiting: only what has stopped, with why, its record and the choices the fleet gives it', () => {
  const { db, done } = seeded()
  try {
    const v = waitsView(db, T0 + 60 * MIN),
      cart = v.open[0]
    assert.deepEqual(
      v.open.map((w) => w.feature),
      ['cart', 'tax'],
    ) // the longest waiting first; one being built is not waiting
    assert.deepEqual(
      [cart.why, cart.next, cart.stuck, cart.step],
      ['a decision is open', 'answer D4', 'The total is wrong\nafter a refund.', 'Rule on D4.'],
    )
    assert.deepEqual(
      cart.choices.map((c) => c.label),
      ['Retry it with agents', 'Dig in yourself, in a session'],
    ) // the step by hand is said, not offered as a button that would skip it
    assert.ok(
      cart.choices.some((c) => c.command === '/builder:resume --path docs/features/cart') &&
        cart.choices.every((c) => c.command),
    )
    assert.deepEqual(
      v.open[1].choices.map((c) => c.asks),
      [true, false],
    )
    assert.deepEqual(v.past, [
      [T0, T0 + 10 * MIN],
      [T0 + 20 * MIN, null],
      [T0 + 30 * MIN, null],
    ])
    assert.equal(JSON.stringify(v).includes('monitor-it'), false) // where a project is kept stays here
  } finally {
    done()
  }
})

test('one that is ignored is not counted, until it stops again', () => {
  const { db, done } = seeded(),
    { fleets } = ownersOf(db)
  try {
    assert.equal(fleets.ignore('p1/cart', true, T0 + 40 * MIN), true)
    assert.equal(fleets.ignore('p1/none'), false)
    const v = waitsView(db)
    assert.deepEqual([v.open.map((w) => w.feature), v.ignored.map((w) => w.feature)], [['tax'], ['cart']])
    db.put('stop', { id: 's3', project_id: 'p1', feature: 'cart', at: T0 + 50 * MIN, status: 'parked', why: 'again' })
    assert.deepEqual(waitsView(db).ignored, [])
    fleets.ignore('p1/tax', true)
    fleets.ignore('p1/tax', false)
    assert.equal(waitsView(db).open.length, 2)
  } finally {
    done()
  }
})

test('a choice is a command made here: quoted, and only for something waiting', () => {
  const { db, root, done } = seeded(),
    at = { builder: '/opt/b' }
  try {
    const n = waitsView(db).open[0].choices.findIndex((c) => c.command.startsWith('/builder:resume'))
    assert.deepEqual(commandOf(db, 'p1/cart', n), { root, line: "claude '/builder:resume --path docs/features/cart'" })
    assert.match(commandOf(db, 'p1/tax', 0, ' ', at).why, /message/)
    assert.equal(
      commandOf(db, 'p1/tax', 0, `it's "done" $(rm x) $&`, at).line,
      `node '/opt/b/scripts/fleet.mjs' --land tax --commit-mine 'it'\\''s "done" $(rm x) $&'`,
    )
    assert.ok(
      commandOf(db, 'p1/returns', 0).why && commandOf(db, 'p1/cart', 99).why && commandOf(db, 'p1/cart', NaN).why,
    )
  } finally {
    done()
  }
})

test('over the API: only a page of the monitor can ignore a wait or run a choice', async () => {
  const { db, root, done } = seeded(),
    ran = [],
    handle = api(ownersOf(db), {
      launch: async (c) => {
        ran.push(c)
      },
    })
  const server = createServer(async (req, res) => {
    if ((await handle(req, res, new URL(req.url, 'http://x'))) === false) res.writeHead(404).end()
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  const post = async (body, headers = { origin: base }) =>
    (
      await fetch(`${base}/api/waits`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
      })
    ).status
  try {
    const run = { do: 'run', id: 'p1/tax', choice: 1 }
    assert.deepEqual(
      [
        await post(run, { origin: 'https://elsewhere.example' }),
        await post(run, {}),
        await post(run, { origin: base, 'content-type': 'text/plain' }),
      ],
      [403, 403, 403],
    )
    assert.equal(ran.length, 0)
    assert.equal(await post(run), 200)
    assert.deepEqual([ran.length, ran[0].root, /--land tax --set-aside$/.test(ran[0].line)], [1, root, true])
    assert.equal(await post({ do: 'run', id: 'p1/returns', choice: 0 }), 409)
    assert.equal(await post({ do: 'ignore', id: 'p1/tax' }), 200)
    assert.deepEqual(
      (await (await fetch(`${base}/api/waits`)).json()).open.map((w) => w.feature),
      ['cart'],
    )
    assert.equal(await post({ do: 'dance', id: 'p1/tax' }), 400)
  } finally {
    server.close()
    server.closeAllConnections?.()
    done()
  }
})

test('a park record: its two parts, or nothing', () => {
  assert.deepEqual(recordOf(null), { stuck: null, step: null })
  assert.deepEqual(recordOf('# x\n\n## Recommended next step\ndo it'), { stuck: null, step: 'do it' })
})
