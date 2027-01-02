import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../core/store.mjs'
import { pass, readersOf } from '../monitor.mjs'
import { ownersOf } from '../web/owners.mjs'
import { Projects } from './index.mjs'
import { normalRemote } from './projects.mjs'

const T0 = Date.parse('2026-12-01T10:00:00.000Z'),
  at = (min) => new Date(T0 + min * 60000).toISOString(),
  NOW = T0 + 300 * 60000

/** a config folder with one session, in a project folder that has fleet records with one feature in flight */
function flying() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'monitor-'))),
    config = join(base, 'claude'),
    proj = join(base, 'shop'),
    sess = join(config, 'projects', '-x-shop')
  mkdirSync(sess, { recursive: true })
  mkdirSync(join(proj, '.builder', 'fleet'), { recursive: true })
  writeFileSync(
    join(sess, 'aaaa0000-1.jsonl'),
    JSON.stringify({
      timestamp: at(1),
      type: 'assistant',
      cwd: proj,
      message: { id: 'm1', model: 'claude-sonnet-5-6', content: [{ type: 'tool_use', id: 't1', name: 'Read' }] },
    }) + '\n',
  )
  writeFileSync(
    join(proj, '.builder', 'fleet', 'fleet.json'),
    JSON.stringify({ features: { search: { status: 'building', runStartedAt: at(200), pgid: 1, timing: [] } } }),
  )
  return { base, opts: { configDir: config, now: NOW, since: 0, temp: [] } }
}

test('this machine is named when it is first needed, and known only from then', () => {
  const s = new Store(':memory:'),
    p = new Projects(s),
    named = () => s.get("select count(*) n from meta where key like 'machine:%'").n
  assert.deepEqual([p.known, named()], [null, 0])
  const id = p.machine
  assert.deepEqual([p.known, named(), new Projects(s).known, new Projects(s).machine], [id, 1, null, id])
})

test('a project is its remote, however it was cloned and wherever it sits', () => {
  assert.equal(normalRemote('git@github.com:Acme/Shop.git\n'), 'github.com/acme/shop')
  assert.equal(normalRemote('https://token@github.com/acme/shop/'), 'github.com/acme/shop')
  assert.equal(normalRemote('ssh://git@host:2222/acme/shop.git'), 'host:2222/acme/shop')
  const db = new Store(':memory:'),
    projects = new Projects(db)
  const a = projects.idOf('/nowhere/one/shop'),
    b = projects.idOf('/nowhere/two/shop'),
    c = projects.idOf('/nowhere/two/other')
  assert.equal(a, b)
  assert.notEqual(a, c)
  assert.equal(db.get('select count(*) n from project_path where project_id = ?', a).n, 2)
})

test("a project's first fleet is read before anything has landed", () => {
  const m = flying(),
    db = new Store(':memory:'),
    owners = ownersOf(db)
  assert.equal(pass(owners, readersOf(owners, { ...m.opts, alive: () => true }), m.opts).fleets, 1)
  assert.deepEqual(db.all('select name, open, status from feature'), [{ name: 'search', open: 1, status: 'building' }])
  assert.equal(db.get('select count(*) n from fleet_run where open = 1').n, 1)
  rmSync(m.base, { recursive: true, force: true })
})
