import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { marked, approve, using } from './approval.mjs'
import { open } from './store.mjs'
import * as D from './dashboards.mjs'
import { SCENES } from '../mockups/lib/scenes.js'

const LIST = join(import.meta.dirname, '..', 'mockups', 'lib', 'scenes.js')
const copy = () => { const dir = mkdtempSync(join(tmpdir(), 'approval-')), file = join(dir, 'scenes.js'); copyFileSync(LIST, file); writeFileSync(join(dir, 'package.json'), '{"type":"module"}'); return { dir, file } }

test('every view can be approved and taken back, and the file ends as it was', async () => {
  const text = readFileSync(LIST, 'utf8')
  for (const s of SCENES) {
    const other = marked(text, s.id, !s.approved)
    assert.notEqual(other, text, s.id); assert.equal(marked(other, s.id, !!s.approved), text, s.id)
    assert.equal(marked(text, s.id, !!s.approved), text, `${s.id}: asked for what it is`)
  }
  assert.equal(marked(text, 'nope', true), null); assert.equal(marked(text, "x' }", true), null)
})
test('it writes the one mark, and leaves nothing behind', async () => {
  const { dir, file } = copy(), text = readFileSync(file, 'utf8'), s = SCENES[0]
  assert.deepEqual(await approve(file, s.id, !s.approved), { id: s.id, approved: !s.approved })
  assert.notEqual(readFileSync(file, 'utf8'), text)
  assert.deepEqual(await approve(file, s.id, !s.approved), { id: s.id, approved: !s.approved })
  await approve(file, s.id, !!s.approved)
  assert.equal(readFileSync(file, 'utf8'), text)
  assert.equal((await approve(file, 'nope', true)).status, 404)
  assert.deepEqual(readdirSync(dir).sort(), ['package.json', 'scenes.js'])
})
test('a list it cannot read is left alone', async () => {
  const { file } = copy(), broken = readFileSync(file, 'utf8') + '\nexport const = 1\n'
  writeFileSync(file, broken)
  assert.equal((await approve(file, SCENES[0].id, !SCENES[0].approved)).status, 409)
  assert.equal(readFileSync(file, 'utf8'), broken)
})
test('it counts the panels that have the view', () => {
  const db = open(':memory:')
  D.create(db, { title: 'A', tree: { split: 'row', parts: [{ m: '16-run' }, { m: '16-run' }] } }); D.create(db, { title: 'B', tree: { m: '16-run' } })
  assert.deepEqual([using(db, '16-run'), using(db, '17-tunnel')], [{ panels: 3, dashboards: 2 }, { panels: 0, dashboards: 0 }])
  db.close()
})
