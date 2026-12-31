import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SHOWCASE } from './showcase.js'

const GROUPS = ['primitive', 'layout', 'chart']
const folders = (group) =>
  readdirSync(join(import.meta.dirname, group), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
const componentFolders = () => GROUPS.flatMap(folders)

test('no component is missing from the tab', () => {
  assert.deepEqual(Object.keys(SHOWCASE).sort(), componentFolders().sort())
  for (const [id, c] of Object.entries(SHOWCASE)) {
    assert.ok(folders(c.group).includes(id), `${id} is not in ${c.group}`)
    assert.ok(c.about && c.states.length, id)
  }
})
test('a component is shown in every look it has, and no state is there twice', async () => {
  for (const [id, c] of Object.entries(SHOWCASE)) {
    const names = c.states.map((s) => s.name),
      { LOOKS = {} } = await import(`./${c.group}/${id}/${id}.js`)
    assert.deepEqual(
      Object.keys(LOOKS).filter((look) => !names.includes(look)),
      [],
      id,
    )
    assert.equal(new Set(names).size, names.length, id)
  }
})
