import test from 'node:test'
import assert from 'node:assert/strict'
import { DAYS, HOURS, dayAs, hourAs } from './when.js'
const at = (h, m = 0) => new Date(2026, 11, 7, h, m).getTime()

test('the names of the formats are what they write', () => {
  for (const [how, says] of Object.entries(HOURS)) assert.equal(hourAs(how, at(13)), says)
  for (const [how, says] of Object.entries(DAYS)) assert.equal(dayAs(how, at(9)), says)
})
test('midnight, the morning and noon', () => {
  const day = (how) => [0, 1, 10, 12].map((h) => hourAs(how, at(h)))
  assert.deepEqual(day('ampm'), ['12 AM', '1 AM', '10 AM', '12 PM'])
  assert.deepEqual(day('short'), ['12a', '01a', '10a', '12p'])
  assert.deepEqual(day('military'), ['000', '100', '1000', '1200'])
  assert.deepEqual(day('two'), ['24', '01', '10', '12'])
  assert.deepEqual(day('colon'), ['00:00', '01:00', '10:00', '12:00'])
})
test('past the hour', () =>
  assert.deepEqual(
    Object.keys(HOURS).map((how) => hourAs(how, at(0, 20))),
    ['12:20 AM', '12:20a', '020', '00:20', '00:20'],
  ))
