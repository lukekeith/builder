import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:net'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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

test('a side shows only the invented records, and its time moves when told to', async () => {
  const s = await start('next')
  try {
    assert.deepEqual((await s.get('/api/projects')).map((p) => p.name).sort(), PROJECTS)
    await s.tick(60000)
    assert.equal(s.now(), T0 + 60000)
  } finally {
    await s.stop()
  }
})
// the first pass is put off, so that a side handed over before it is done is caught every time
const late = (at) => {
  const f = join(at, 'monitor', 'serve.mjs'),
    [first, ...rest] = readFileSync(f, 'utf8').split('\n'),
    slow = 'const soon = setTimeout; globalThis.setTimeout = (fn, ms, ...a) => soon(fn, ms === 50 ? 1000 : ms, ...a)'
  writeFileSync(f, [first, slow, ...rest].join('\n'))
}
test('a side is handed over only when its first pass is done', async () => {
  const s = await start('next', { change: late })
  try {
    const db = new DatabaseSync(join(s.folder, 'config', 'builder', 'monitor.db'), { readOnly: true })
    try {
      assert.equal(db.prepare("select value from meta where key = 'last_pass'").get()?.value, String(T0))
    } finally {
      db.close()
    }
  } finally {
    await s.stop()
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
