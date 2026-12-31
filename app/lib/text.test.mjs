import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import * as text from './text.js'

test('esc covers both quotes', () => {
  assert.equal(text.esc(`<a b="c" d='e'>&`), '&lt;a b=&quot;c&quot; d=&#39;e&#39;&gt;&amp;')
  assert.deepEqual([text.esc(null), text.esc(undefined), text.esc(0)], ['', '', '0'])
})
// what the views printed before they shared these
const AT = new Date(2026, 11, 16, 14, 5, 9),
  H = 3600000
const KEPT = [
  ['clock', AT, '14:05'],
  ['clock', new Date(2026, 11, 16, 0, 3), '00:03'],
  ['clockSeconds', AT, '14:05:09'],
  ['monthDay', +AT, 'Dec 16'],
  ['weekday', AT, 'Wed, Dec 16'],
  ['duration', 1565.4, '26 h 05 m'],
  ['duration', 60, '1 h 00 m'],
  ['duration', 12.4, '12 min'],
  ['duration', 0.66, '40 s'],
  ['duration', 0, '0 s'],
  ['durationDays', 1565, '1 d 2 h'],
  ['durationDays', 125, '2 h 05 m'],
  ['durationDays', 0.5, '30 s'],
  ['durationMinutes', 26.1 * H, '1 d 2 h'],
  ['durationMinutes', 3.09 * H, '3 h 05 m'],
  ['durationMinutes', 12 * 60000, '12 min'],
  ['durationMinutes', 10, '1 min'],
]
test('each format prints what its view printed', () => {
  for (const [fn, value, was] of KEPT) assert.equal(text[fn](value), was, `${fn}(${value})`)
})
test('a count and its word', () =>
  assert.deepEqual(
    [text.count(1, 'run'), text.count(1204, 'run'), text.count(2, 'reply', 'replies')],
    ['1 run', '1,204 runs', '2 replies'],
  ))

// the catalog's sample of an address in a page (pages/catalog/code.js) shows &amp; itself
test('no view keeps an escape of its own', () => {
  const at = join(import.meta.dirname, '..')
  assert.deepEqual(
    readdirSync(at, { recursive: true }).filter(
      (f) =>
        /\.js$/.test(f) &&
        !/vendor|lib\/text\.js|catalog\/code\.js/.test(f) &&
        /&amp;/.test(readFileSync(join(at, f), 'utf8')),
    ),
    [],
  )
})
