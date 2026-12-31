import { isDeepStrictEqual } from 'node:util'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { REPO, WORK, folder } from './trees.mjs'
import { PROJECTS, T0, env, flags, freePort, seed, start } from './serve.mjs'

const run = (code) => {
  mkdirSync(join(folder('pin'), 'home'), { recursive: true })
  return execFileSync(process.execPath, [...flags(), '--input-type=module', '-e', code], {
    env: env('pin'),
    cwd: WORK,
    encoding: 'utf8',
  }).trim()
}

test('both sides show only the invented records, and the same ones', async () => {
  const [pin, next] = await Promise.all([start('pin'), start('next')])
  try {
    for (const s of [pin, next]) assert.deepEqual((await s.get('/api/projects')).map((p) => p.name).sort(), PROJECTS)
    // each tallies its old agents just after it starts, and one may be done before the other
    const same = async (path) => {
      const [a, b] = await Promise.all([next.get(path), pin.get(path)])
      return isDeepStrictEqual(a, b) || [a, b]
    }
    for (const path of ['/api/dashboards', '/api/projects', '/api/work']) {
      let is
      for (let i = 0; i < 50 && (is = await same(path)) !== true; i++) await new Promise((r) => setTimeout(r, 100))
      if (is !== true) assert.deepEqual(...is, path)
    }
    await pin.tick(60000)
    assert.equal(pin.now(), T0 + 60000)
  } finally {
    await Promise.all([pin.stop(), next.stop()])
  }
})
test('a side cannot read a file outside its folder, whatever its code asks for', () => {
  seed()
  const read = (f) =>
    run(
      `import { readFileSync } from 'node:fs'; try { readFileSync(${JSON.stringify(f)}); console.log('read') } catch (e) { console.log(e.code) }`,
    )
  assert.equal(read(join(REPO, 'package.json')), 'ERR_ACCESS_DENIED')
  assert.equal(read(join(WORK, 'preload.mjs')), 'read')
})
test('a side starts no process, and its time, ids and names are fixed', () => {
  assert.equal(
    run(
      `import { execFileSync } from 'node:child_process'; try { execFileSync('git', ['--version']); console.log('ran') } catch (e) { console.log(e.code) }`,
    ),
    'EPERM',
  )
  assert.equal(
    run(
      `import { randomUUID } from 'node:crypto'; import { hostname } from 'node:os'; console.log(Date.now(), randomUUID().slice(0, 8), hostname())`,
    ),
    `${T0} 00000001 parity`,
  )
})
test('two seeds hold the same records', () => {
  const rows = (file) => {
    const db = new DatabaseSync(file, { readOnly: true })
    const tables = db
      .prepare("select name from sqlite_master where type = 'table' order by name")
      .all()
      .map((t) => t.name)
    return tables.map((t) => [t, db.prepare(`select * from "${t}"`).all()])
  }
  assert.deepEqual(rows(seed({ again: true, file: join(WORK, 'again.db') })), rows(seed()))
})
test("the real monitor's port is refused, and a port in use is an error", async () => {
  await assert.rejects(start('next', { port: 4517 }), /real monitor/)
  const port = await freePort(),
    s = createServer()
  await new Promise((yes) => s.listen(port, '127.0.0.1', yes))
  await assert.rejects(start('next', { port }), /in use/)
  await new Promise((yes) => s.close(yes))
})
