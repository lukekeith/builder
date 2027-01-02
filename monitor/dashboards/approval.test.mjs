import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { marked, approve, listed, using } from './approval.mjs'
import { Store } from '../core/store.mjs'
import { Dashboards } from './dashboards.mjs'

const LIST = join(import.meta.dirname, '..', '..', 'app', 'views', 'approved.js')
const copy = () => {
  const dir = mkdtempSync(join(tmpdir(), 'approval-')),
    file = join(dir, 'approved.js')
  copyFileSync(LIST, file)
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  return { dir, file }
}
const VIEWS = await listed(),
  NAMES = VIEWS.map((v) => v.name)

test('the views and which are approved, read anew each time', async () => {
  assert.equal(VIEWS.length, 24)
  assert.ok(VIEWS.every((v) => typeof v.approved === 'boolean'))
  assert.deepEqual(
    (await listed(1)).map((v) => [v.id, v.approved]),
    VIEWS.map((v) => [v.id, v.approved]),
  )
})
test('every view can be approved and taken back, and the file ends as it was', () => {
  const text = readFileSync(LIST, 'utf8')
  for (const s of VIEWS) {
    const other = marked(text, s.name, !s.approved)
    assert.notEqual(other, text, s.name)
    assert.equal(marked(other, s.name, s.approved), text, s.name)
    assert.equal(marked(text, s.name, s.approved), text, `${s.name}: asked for what it is`)
  }
  assert.equal(marked(text, "x' }", true), null)
  assert.equal(marked(text + 'more\n', 'focus', true), null)
})
test('it writes the one mark, and leaves nothing behind', async () => {
  const { dir, file } = copy(),
    text = readFileSync(file, 'utf8'),
    s = VIEWS[0]
  assert.deepEqual(await approve(file, s.name, !s.approved, NAMES), { approved: !s.approved })
  assert.notEqual(readFileSync(file, 'utf8'), text)
  assert.deepEqual(await approve(file, s.name, !s.approved, NAMES), { approved: !s.approved })
  await approve(file, s.name, s.approved, NAMES)
  assert.equal(readFileSync(file, 'utf8'), text)
  assert.equal((await approve(file, 'nope', true, NAMES)).status, 404)
  assert.deepEqual(readdirSync(dir).sort(), ['approved.js', 'package.json'])
})
test('a list it cannot read is left alone', async () => {
  const { file } = copy(),
    broken = `export const = 1\n${readFileSync(file, 'utf8')}`
  writeFileSync(file, broken)
  assert.equal((await approve(file, VIEWS[0].name, !VIEWS[0].approved, NAMES)).status, 409)
  assert.equal(readFileSync(file, 'utf8'), broken)
})
test('it counts the panels that have the view', () => {
  const db = new Store(':memory:')
  new Dashboards(db).create({ title: 'A', tree: { split: 'row', parts: [{ m: 'fleet-run' }, { m: 'fleet-run' }] } })
  new Dashboards(db).create({ title: 'B', tree: { m: 'fleet-run' } })
  assert.deepEqual(
    [using(db, 'fleet-run'), using(db, 'tunnel')],
    [
      { panels: 3, dashboards: 2 },
      { panels: 0, dashboards: 0 },
    ],
  )
  db.close()
})
