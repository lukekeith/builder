import assert from 'node:assert/strict'
import { test } from 'node:test'
import { actOf, groups, named } from './stages.js'

const step = (a, act, text = act, files = []) => ({ a, b: a + 0.1, act, text, files })

test('most of what a shell is used for is reading; one that changed files is an edit', () => {
  assert.equal(actOf({ kind: 'shell', text: 'Read the 2.0 Modal' }), 'explore')
  assert.equal(actOf({ kind: 'shell', text: 'git diff · grep' }), 'explore')
  assert.equal(actOf({ kind: 'shell', text: 'Start the server' }), 'run')
  assert.equal(actOf({ kind: 'shell', text: 'Add the limit', files: ['a.js'] }), 'edit')
  assert.equal(actOf({ kind: 'tool', text: 'in chrome · navigate' }), 'browser')
})
test('steps close together are one bar, told by how many; a gap ends it', () => {
  const g = groups(
    [step(0, 'explore'), step(0.5, 'explore'), step(1, 'explore'), step(9, 'explore', 'Read the grid')],
    { near: 1, least: 0.2 },
  )
  assert.deepEqual(
    g.map((x) => [x.a, x.steps.length]),
    [
      [0, 3],
      [9, 1],
    ],
  )
  assert.deepEqual(g.map(named), ['3 looks', 'Read the grid'])
})
test('bars never begin closer than their words need; a new request ends one only where there is that room', () => {
  const steps = [step(0, 'test'), step(1, 'test'), step(2, 'test')]
  assert.deepEqual(
    groups(steps, { near: 5, least: 0.5, breaks: [0.9] }).map((g) => g.steps.length),
    [1, 2],
  )
  assert.deepEqual(
    groups(steps, { near: 0, least: 3, breaks: [0.9] }).map((g) => g.steps.length),
    [3],
  )
})
test('changed files are named', () => {
  assert.equal(
    named({ steps: [step(0, 'edit', 'x', ['a.js', 'b.js']), step(1, 'edit', 'y', ['c.js', 'a.js'])] }),
    'a.js, b.js +1',
  )
})
