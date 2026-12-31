// The catalog's docs hold together: every view has them (beside it: app/views/<name>/docs.js), and what they name is
// there.
import test from 'node:test'
import assert from 'node:assert/strict'
import { LISTED } from '../app/lib/views.js'
import { FEEDS } from '../app/lib/feeds.js'

for (const s of LISTED)
  test(`${s.name}: what its docs name is there`, async () => {
    const d = (await import(`../app/views/${s.name}/docs.js`)).default
    assert.ok(d.answers.length > 20 && d.use.length && d.avoid.length)
    // (that its examples fit the view: app/schema/shipped.test.mjs)
    assert.ok(d.examples.every((e) => e.name && e.about))
    for (const need of d.data) {
      const has = FEEDS[need.feed]?.fields.map((f) => f.at)
      assert.ok(has, need.feed)
      for (const f of need.fields) assert.ok(has.includes(f), `${need.feed} has no ${f}`)
    }
    assert.ok(d.data.length, 'a view a panel can have says what it needs')
  })
