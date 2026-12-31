import test from 'node:test'
import assert from 'node:assert/strict'
import { heightOf, pulse, speedOf, topOf } from './pulse.js'

const TEN = 600000,
  T = 1000 * TEN
/** a panel with these records, and the feed to send to */
function panelOf(measure) {
  const sent = {}
  return {
    sent,
    panel: { data: { read: async () => measure, watch: (feed, fn) => (sent[feed] = fn), on() {} } },
  }
}
const run = (id, kind, a) => ({
  id,
  kind,
  p: 0,
  model: 'm',
  b: a + 3 * TEN,
  spells: [{ a, b: a + 3 * TEN, heard: a + 3 * TEN, n: 1, bins: [] }],
})

test('live: tokens a second for each, of the project asked for', () => {
  let heard = 0
  const { sent, panel } = panelOf({ step: TEN, runs: {} }),
    p = pulse(panel, { heard: () => heard++ }),
    ask = (project) => Object.fromEntries(p.tokens({ at: null, runs: [], project, keyOf: (r) => r.work }))
  assert.deepEqual(ask(null), {})
  p.want()
  sent.tokensNow({
    runs: [
      { project: 'x', work: 'building', model: 'm', v: [90, 10] },
      { project: 'y', work: 'building', model: 'm', v: [0, 5] },
      { project: 'y', work: 'fixing', model: 'm', v: [7, 0] },
    ],
  })
  assert.equal(heard, 1)
  assert.deepEqual(ask(null), { building: { now: 15, most: 95 }, fixing: { now: 0, most: 7 } })
  assert.deepEqual(ask('y'), { building: { now: 5, most: 5 }, fixing: { now: 0, most: 7 } })
})
test('looking back: by the ten minutes of that moment', async () => {
  const { panel } = panelOf({ step: TEN, runs: { a: [1000, 6000, 1001, 60000], b: [1002, 600] } }),
    p = pulse(panel, { heard() {} }),
    runs = [run('a', 'building', T), run('b', 'fixing', T + 2 * TEN)]
  p.want()
  await new Promise((r) => setTimeout(r))
  const ask = (at) => Object.fromEntries(p.tokens({ at, runs, project: null, keyOf: (r) => r.work }))
  assert.deepEqual(ask(T + 5000), { building: { now: 10, most: 10 } })
  assert.deepEqual(ask(T + 2 * TEN + 5000), { building: { now: 0, most: 100 }, fixing: { now: 1, most: 1 } })
})
test('a peak rises with what goes on, and never goes away', () => {
  const at = [0, 1, 25, 100, 400].map((v) => heightOf(v, 100))
  assert.ok(at[0].tall > 0 && at[0].warm > 0)
  for (let i = 1; i < 4; i++) assert.ok(at[i].tall > at[i - 1].tall)
  assert.deepEqual(
    [at[3], at[4]],
    [
      { tall: 1, warm: 1 },
      { tall: 1, warm: 1 },
    ],
  )
  assert.equal(topOf(new Map()), 40)
  assert.equal(topOf(new Map([['a', { now: 1, most: 300 }]])), 300)
})
test('what flows is slow for nothing and faster for more, to a point', () => {
  assert.ok(speedOf(0) > 0 && speedOf(0) < speedOf(50) && speedOf(50) < speedOf(400))
  assert.equal(speedOf(1e9), 3)
})
