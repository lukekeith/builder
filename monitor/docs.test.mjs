// The catalog's docs hold together: every view has them, and what they name is there.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SCENES } from '../mockups/lib/scenes.js'
import { FEEDS } from '../mockups/lib/feeds.js'

const pages = join(import.meta.dirname, '..', 'mockups')
test('every view has docs, and nothing else has', () => assert.deepEqual(readdirSync(join(pages, 'docs')).sort(), SCENES.map((s) => `${s.id}.js`).sort()))
for (const s of SCENES) test(`${s.id}: what its docs name is there`, async () => {
  const d = (await import(`../mockups/docs/${s.id}.js`)).default
  assert.ok(d.answers.length > 20 && d.use.length && d.avoid.length)
  // (that its examples fit the view: mockups/schema/shipped.test.mjs)
  assert.ok(d.examples.every((e) => e.name && e.about))
  for (const need of d.data) { const has = FEEDS[need.feed]?.fields.map((f) => f.at); assert.ok(has, need.feed); for (const f of need.fields) assert.ok(has.includes(f), `${need.feed} has no ${f}`) }
  assert.ok(d.data.length, 'a view a panel can have says what it needs')
})
