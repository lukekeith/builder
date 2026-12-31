// Approving a view is the owner's alone: the restructure takes over what was approved, and changes none of it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { named } from './ids.mjs'
import { make } from './trees.mjs'
import { listed } from '../../monitor/approval.mjs'

test('the views approved are exactly those that were', async () => {
  const { SCENES } = await import(pathToFileURL(join(make('pin'), 'mockups', 'lib', 'scenes.js')).href),
    of = (l) => l.filter((v) => v.approved).map((v) => v.name ?? named(v.id))
  assert.equal(of(SCENES).length, 17)
  assert.deepEqual(of(await listed()), of(SCENES))
})
