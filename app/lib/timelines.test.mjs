// node --test app/lib/timelines.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  TIMELINE,
  spanOf,
  spanName,
  timelineOf,
  timelinesIn,
  shownOn,
  placed,
  carried,
  zoomed,
  ticks,
  LEAST,
} from './timelines.js'

const H = 3600000,
  D = 24 * H,
  NOW = +new Date(2026, 11, 20, 15, 30)
const day = { ...timelineOf('a', { params: {} }) },
  week = timelineOf('b', { params: { span: '7d' } }),
  month = timelineOf('c', { title: 'Month', params: { span: '30d', zoom: 'off' } })

test('a length is read and said', () => {
  assert.deepEqual(['12h', '30d', '45m', '0h', 'x', ''].map(spanOf), [12 * H, 30 * D, 45 * 60000, null, null, null])
  assert.deepEqual([12 * H, H, 1.5 * H, 24 * H, 30 * D, 2.5 * D, 10 * 60000].map(spanName), [
    '12 hours',
    '1 hour',
    '1 h 30 min',
    '24 hours',
    '30 days',
    '2.5 days',
    '10 min',
  ])
})
test('a panel is a timeline by its settings, the ones of a long view as it used to be written too', () => {
  assert.deepEqual([day.span, day.zoom, month.title, month.zoom], [12 * H, true, 'Month', false])
  assert.equal(timelineOf('x', { params: { overview: '30d' } }).home, 30 * D)
  assert.deepEqual(
    timelinesIn([
      { m: 'fleet-run', id: 'r' },
      { m: TIMELINE, id: 't', params: { span: '3h' } },
    ]).map((t) => [t.id, t.span]),
    [['t', 3 * H]],
  )
})
test('a timeline shows the shorter ones, and none it was told to leave out', () => {
  const all = [day, week, month],
    ids = (l) => l.map((t) => t.id).join('')
  assert.equal(ids(shownOn(month, all)), 'ba')
  assert.equal(ids(shownOn(week, all)), 'a')
  assert.equal(ids(shownOn(day, all)), '')
  assert.equal(ids(shownOn(month, all, ['b', 'gone'])), 'a')
  assert.equal(ids(shownOn(week, [day, { ...week, id: 'w' }])), 'a') // one as long is not on it
})
test('a window that reaches now follows now', () => {
  assert.equal(placed(day, NOW, NOW), null)
  assert.equal(placed(day, NOW - 5000, NOW), null)
  assert.equal(placed(day, NOW - H, NOW), NOW - H)
  assert.equal(placed(day, null, NOW), null)
})
test('the longer ones move with a window that would leave them, and no further', () => {
  assert.deepEqual(carried({ ...day, end: NOW - 2 * D }, [day, week, month], NOW), []) // it is on both
  assert.deepEqual(carried({ ...day, end: NOW - 10 * D }, [day, week, month], NOW), [
    ['b', NOW - 10 * D - 12 * H + 7 * D],
  ])
  // back at now, it brings the other along
  assert.deepEqual(carried(day, [{ ...week, end: NOW - 9 * D }], NOW), [['b', null]])
})
test('a zoom keeps the moment under the pointer where it is, within bounds', () => {
  const at = NOW - 9 * H,
    z = zoomed({ ...day, end: NOW - 3 * H }, 6 * H, at, 0.5, NOW)
  assert.deepEqual(z, { span: 6 * H, end: at + 3 * H })
  assert.equal(zoomed(day, 1000, NOW, 1, NOW).span, LEAST)
  assert.equal(zoomed(day, 6 * H, NOW, 1, NOW).end, null)
  assert.equal(zoomed(day, 9999 * D, NOW, 1, NOW).span, 90 * D)
})
test('lines are hours over hours and days over weeks, named where there is room', () => {
  const short = ticks(NOW - 12 * H, NOW, 1000),
    long = ticks(NOW - 30 * D, NOW, 1000)
  assert.ok(short.filter((t) => t.named).length >= 11)
  assert.ok(short.every((t) => t.t > NOW - 12 * H && t.t < NOW))
  assert.equal(long.length, long.filter((t) => t.day).length + long.filter((t) => !t.day).length)
  assert.equal(long.filter((t) => t.day).length, 30)
  assert.ok(long.filter((t) => t.day && t.named).length >= 14)
  assert.ok(long.filter((t) => t.named).every((t) => t.day))
  const later = ticks(NOW - 29 * D, NOW + D, 1000)
    .filter((t) => t.named)
    .map((t) => t.t)
  // the same ones as the window moves
  for (const t of long.filter((x) => x.named && x.t > NOW - 29 * D)) assert.ok(later.includes(t.t))
})
