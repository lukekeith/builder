import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defineView } from './view.js'
import { VIEWS } from '../views/index.js'

const NAMES = JSON.parse(readFileSync(new URL('./names.json', import.meta.url), 'utf8'))

test('every definition loads with no page', () => {
  assert.equal(Object.keys(VIEWS).length, 18)
  assert.equal(typeof document, 'undefined')
  for (const [id, v] of Object.entries(VIEWS)) {
    assert.equal(v.id, id)
    assert.ok(Object.isFrozen(v) && Object.isFrozen(v.options))
  }
})
test('the words settings are chosen by are what they were: a panel keeps what was chosen by them', () => {
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        Object.fromEntries(
          Object.values(VIEWS).map((v) => [
            v.id,
            {
              title: v.title,
              options: Object.fromEntries(
                v.options.map((o) => [o.key, { title: o.title, values: o.values, names: o.names }]),
              ),
            },
          ]),
        ),
      ),
    ),
    NAMES,
  )
})
test('a definition that is wrong says so at once', () => {
  const ok = { n: '99', id: '99-x', title: 'X', question: 'What?', scope: 'machine', options: [] },
    c = { key: 'a', title: 'A', type: 'choice', values: ['1', '2'], default: '1' }
  assert.equal(defineView(ok).addressing.length, 0)
  const bad = [
    [{ id: 'x' }, /its id/],
    [{ title: '' }, /title is missing/],
    [{ colour: 1 }, /colour is not part/],
    [{ scope: 'all' }, /scope/],
    [{ options: [{ ...c, type: 'chioce' }] }, /no type/],
    [{ options: [{ ...c, default: '3' }] }, /default/],
    [{ options: [c, c] }, /twice/],
    [{ options: [{ ...c, names: ['one'] }] }, /a name for each/],
    [{ options: [{ ...c, when: { z: ['1'] } }] }, /waits for z/],
  ]
  for (const [part, why] of bad) assert.throws(() => defineView({ ...ok, ...part }), why)
})
