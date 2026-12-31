import test from 'node:test'
import assert from 'node:assert/strict'
import { testRuns } from './testruns-sample.js'
import { FEEDS, check } from './feeds.js'

test('as many as are asked for, whenever; every step there is; as the feed is described', () => {
  const steps = new Set(),
    bad = new Set()
  for (const n of [0, 1, 7, 150])
    for (let s = 0; s < 120; s += 3) {
      const d = testRuns(n, 1800000000000 + s * 1000)
      assert.equal(new Set(d.runs.map((r) => r.id)).size, n)
      for (const r of d.runs) steps.add(r.step)
      if (n) for (const x of check(FEEDS.tests, d)) if (['missing', 'wrong'].includes(x.state)) bad.add(x.at)
    }
  assert.deepEqual([...bad], [])
  assert.equal(steps.size, 7)
})
test('more of them are the same ones, and some more', () => {
  const ids = (n) => new Set(testRuns(n, 1800000000000).runs.map((r) => r.id)),
    all = ids(40)
  for (const id of ids(12)) assert.ok(all.has(id))
})
