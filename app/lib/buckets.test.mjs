import test from 'node:test'
import assert from 'node:assert/strict'
process.env.TZ = 'America/New_York'
process.env.LC_ALL = 'en_US.UTF-8'
const { bucketsOf, nameOf, rangeOf, usual, daysSoFar, daysIn } = await import('./buckets.js')
const t = (...a) => new Date(...a).getTime()

test('a day is broken down by the hour, a week and a month by the day, 90 days by the week — on the clock and the calendar', () => {
  const now = t(2026, 11, 30, 15, 42),
    of = (d) => bucketsOf(d, now)
  assert.deepEqual(
    [1, 7, 30, 90].map((d) => [of(d).by, of(d).at.length, of(d).before.length]),
    [
      ['hour', 24, 24],
      ['day', 7, 7],
      ['day', 30, 30],
      ['week', 13, 13],
    ],
  )
  assert.deepEqual([of(1).at[0], of(1).at.at(-1)], [t(2026, 11, 29, 16), t(2026, 11, 30, 15)])
  assert.deepEqual([of(7).at[0], of(7).at.at(-1)], [t(2026, 11, 24), t(2026, 11, 30)])
  assert.deepEqual([of(90).at.at(-1), new Date(of(90).at[0]).getDay()], [t(2026, 11, 28), 1]) // weeks begin on a Monday
  for (const d of [1, 7, 30, 90]) assert.ok(of(d).before.at(-1) < of(d).at[0])
})
test('a day the clocks change is one day still', () => {
  const { at } = bucketsOf(7, t(2026, 10, 3, 9)) // they went back on November 1
  assert.ok(at.every((a) => new Date(a).getHours() === 0))
  assert.equal(Math.max(...at.slice(1).map((a, i) => a - at[i])), 25 * 36e5)
})
test('a point says the time it covers, whatever its bucket', () => {
  const now = t(2026, 11, 30, 14, 14),
    of = (d, i, more) => rangeOf({ ...bucketsOf(d, now), ...more }, i, now).replace(/\u202f/g, ' ')
  assert.deepEqual([of(1, 0), of(1, 23)], ['Tue, Dec 29, 3 PM – 4 PM', 'Wed, Dec 30, 2 PM – 2:14 PM · so far'])
  assert.deepEqual([of(7, 0), of(7, 6)], ['Thu, Dec 24, 12 AM – 11:59 PM', 'Wed, Dec 30, 12 AM – 2:14 PM · so far'])
  assert.deepEqual([of(90, 11), of(90, 12)], ['Mon, Dec 21 – Sun, Dec 27', 'Mon, Dec 28 – Wed, Dec 30 · so far'])
  // a rate by the hour is over the day up to then
  assert.equal(of(1, 0, { look: 864e5 }), 'Mon, Dec 28, 4 PM – Tue, Dec 29, 4 PM')
  assert.deepEqual(
    [nameOf('hour', t(2026, 11, 30, 15)).replace(/\u202f/g, ' '), nameOf('week', t(2026, 11, 28))],
    ['3 PM', 'Dec 28'],
  )
  // what is counted: without the one that is not over
  assert.deepEqual([usual([2, 4, 0], true), usual([2, 4, 0], false)], [3, 2])
})
test('the days of a period: so far, and on the calendar', () => {
  const now = t(2026, 11, 30, 12),
    of = (d) => bucketsOf(d, now)
  assert.deepEqual([daysSoFar(of(7).at, now), daysSoFar(of(1).at, now)], [6.5, 1])
  assert.deepEqual(
    [1, 7, 30, 90].map((d) => daysIn(of(d), now)),
    [1, 7, 30, 87],
  ) // twelve weeks, and Monday to Wednesday
})
