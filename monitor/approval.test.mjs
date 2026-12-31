import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { marked, approve, listed, using } from './approval.mjs'
import { open } from './store.mjs'
import * as D from './repo/dashboards.mjs'

const LIST = join(import.meta.dirname, '..', 'app', 'views', 'approved.js')
const copy = () => {
  const dir = mkdtempSync(join(tmpdir(), 'approval-')),
    file = join(dir, 'approved.js')
  copyFileSync(LIST, file)
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  return { dir, file }
}
const VIEWS = await listed(),
  IDS = VIEWS.map((v) => v.id)

test('the views and which are approved, read anew each time', async () => {
  assert.equal(VIEWS.length, 18)
  assert.ok(VIEWS.every((v) => typeof v.approved === 'boolean'))
  assert.deepEqual(
    (await listed(1)).map((v) => [v.id, v.approved]),
    VIEWS.map((v) => [v.id, v.approved]),
  )
})
test('every view can be approved and taken back, and the file ends as it was', () => {
  const text = readFileSync(LIST, 'utf8')
  for (const s of VIEWS) {
    const other = marked(text, s.id, !s.approved)
    assert.notEqual(other, text, s.id)
    assert.equal(marked(other, s.id, s.approved), text, s.id)
    assert.equal(marked(text, s.id, s.approved), text, `${s.id}: asked for what it is`)
  }
  assert.equal(marked(text, "x' }", true), null)
  assert.equal(marked(text + 'more\n', '26-focus', true), null)
})
test('it writes the one mark, and leaves nothing behind', async () => {
  const { dir, file } = copy(),
    text = readFileSync(file, 'utf8'),
    s = VIEWS[0]
  assert.deepEqual(await approve(file, s.id, !s.approved, IDS), { id: s.id, approved: !s.approved })
  assert.notEqual(readFileSync(file, 'utf8'), text)
  assert.deepEqual(await approve(file, s.id, !s.approved, IDS), { id: s.id, approved: !s.approved })
  await approve(file, s.id, s.approved, IDS)
  assert.equal(readFileSync(file, 'utf8'), text)
  assert.equal((await approve(file, 'nope', true, IDS)).status, 404)
  assert.deepEqual(readdirSync(dir).sort(), ['approved.js', 'package.json'])
})
test('a list it cannot read is left alone', async () => {
  const { file } = copy(),
    broken = `export const = 1\n${readFileSync(file, 'utf8')}`
  writeFileSync(file, broken)
  assert.equal((await approve(file, VIEWS[0].id, !VIEWS[0].approved, IDS)).status, 409)
  assert.equal(readFileSync(file, 'utf8'), broken)
})
test('it counts the panels that have the view', () => {
  const db = open(':memory:')
  D.create(db, { title: 'A', tree: { split: 'row', parts: [{ m: '16-run' }, { m: '16-run' }] } })
  D.create(db, { title: 'B', tree: { m: '16-run' } })
  assert.deepEqual(
    [using(db, '16-run'), using(db, '17-tunnel')],
    [
      { panels: 3, dashboards: 2 },
      { panels: 0, dashboards: 0 },
    ],
  )
  db.close()
})
