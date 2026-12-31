import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.location ??= { search: '', protocol: 'http:', host: 'x' }
globalThis.window ??= globalThis
globalThis.addEventListener ??= () => {}
const { line, figureOf } = await import('./waits.js')

test('the line of open waits: the most at once in each bucket, short ones too', () => {
  const at = [0, 10, 20, 30] // the last ends at 40
  assert.deepEqual(line([[12, 14]], at, 40), [0, 1, 0, 0])
  assert.deepEqual(
    line(
      [
        [12, 14],
        [15, 18],
      ],
      at,
      40,
    ),
    [0, 1, 0, 0],
  ) // one after the other is one at a time
  assert.deepEqual(
    line(
      [
        [12, 33],
        [25, null],
      ],
      at,
      40,
    ),
    [0, 1, 2, 2],
  )
  assert.deepEqual(line([], [0, 10], 20), [0, 0])
})
test('the figure: what waits now, against what waited a period ago', () => {
  const DAY = 864e5,
    now = 100 * DAY,
    f = figureOf(
      {
        open: [{}],
        past: [
          [now - 8 * DAY, now - 6.5 * DAY],
          [now - DAY, null],
        ],
      },
      7,
      now,
    )
  assert.deepEqual([f.cur, f.prev, f.by, f.detail.length, f.detail.at(-1), f.before.length], [1, 1, 'day', 7, 1, 7])
  // over: the line ends where the figure is
  assert.equal(figureOf({ open: [], past: [[now - 5000, now - 10]] }, 7, now).detail.at(-1), 0)
})
