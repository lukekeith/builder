import test from 'node:test'
import assert from 'node:assert/strict'
import { doingNow, stretches, taskOf } from './digest.js'

const MIN = 60000
const at = (m, kind, o = {}) => ({ at: m * MIN, ms: 1000, kind, ...o })
const words = (s) => s.said.map((x) => (x.bad ? `!${x.text}` : x.text)).join(' · ')

test('steps in a row are one stretch, in words, the most telling first', () => {
  const [one, ...more] = stretches([
    at(0, 'read', { files: ['a.js', 'b.js'] }),
    at(1, 'edit', { file: 'a.js', added: 3, removed: 1 }),
    at(2, 'edit', { file: 'a.js', added: 2, removed: 0 }),
    at(3, 'tests', { failed: true }),
    at(4, 'tests', {}),
    at(5, 'shell', { text: 'Format', files: [{ file: 'b.js', added: 1, removed: 1 }] }),
  ])
  assert.equal(more.length, 0)
  assert.equal(words(one), 'edited 2 files +6 −2 · ran tests twice · !1 failed · ran 1 command · read 2 files')
  assert.deepEqual([one.a, one.b, one.items.length], [0, 5 * MIN + 1000, 6])
})
test('a commit, something asked, a pause and a long time each begin another', () => {
  const count = (...items) => stretches(items).map((s) => s.items.length)
  assert.deepEqual(count(at(0, 'edit', { file: 'a' }), at(1, 'commit'), at(2, 'read', { files: ['a'] })), [2, 1])
  assert.deepEqual(count(at(0, 'shell'), at(1, 'ask', { text: 'go on' }), at(2, 'shell')), [1, 2])
  assert.deepEqual(count(at(0, 'shell'), at(11, 'shell')), [1, 1])
  assert.deepEqual(count(at(0, 'shell', { ms: 12 * MIN }), at(13, 'shell')), [2]) // it was at work all the while
  assert.deepEqual(count(...Array.from({ length: 8 }, (_, i) => at(i * 5, 'shell'))), [7, 1])
  assert.deepEqual(stretches([]), [])
})
test('a question to you is said first, and talk alone is said to be that', () => {
  assert.equal(words(stretches([at(0, 'shell'), at(1, 'question')])[0]), 'asked you a question · ran 1 command')
  assert.equal(words(stretches([at(0, 'say', { text: 'Done.' })])[0]), 'talked it through')
})
test('what it is at, and what it was asked', () => {
  assert.equal(doingNow([at(0, 'tests', { running: true })]), 'running tests')
  assert.equal(doingNow([at(0, 'shell', { text: 'Build the site', running: true })]), 'Build the site')
  assert.equal(doingNow([at(0, 'tests')]), null)
  assert.equal(taskOf([at(0, 'ask', { text: 'one' }), at(1, 'ask', { text: 'two\nmore' })]), 'two')
  assert.equal(taskOf([]), null)
})
