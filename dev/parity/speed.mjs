#!/usr/bin/env node
// How long the ten-panel dashboard takes to be drawn, and what it keeps in memory, old against new.
//   node dev/parity/speed.mjs [--pairs 15] [--memory [pairs]] [--minutes 5] [--self]
// Load: pages opened in turn, old then new, then new then old. What counts is each pair's own ratio, so a machine that
// slows down slows both. It fails when the median ratio is over 1.10 and the interval around it lies above 1.
// Memory: after five minutes open and a forced collection, both open at once; it fails over 1.10.
import { chromium } from 'playwright'
import { start, seed, T0 } from './serve.mjs'
import { make } from './trees.mjs'

const args = process.argv.slice(2),
  opt = (name, or) => {
    const i = args.indexOf(`--${name}`)
    return i < 0 ? null : +args[i + 1] || or
  }
const self = args.includes('--self'),
  PAIRS = opt('pairs', 15) ?? 15,
  MEMORY = opt('memory', 1) ?? 0,
  MINUTES = opt('minutes', 5) ?? 5,
  MOST = 1.1,
  CALM = 400
const wait = (ms) => new Promise((yes) => setTimeout(yes, ms)),
  median = (l) => {
    const s = l.toSorted((a, b) => a - b),
      m = s.length >> 1
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
  }

seed()
make('pin')
if (!self) make('next')
const sides = await Promise.all([start('pin'), start(self ? 'pin' : 'next', { own: 'other' })])
const b = await chromium.launch({ args: ['--enable-precise-memory-info'] })

/** the dashboard opened in a page of its own; ms: from asking for it to the last moment a panel was still loading */
async function open(side) {
  const id = (await side.get('/api/dashboards'))[1].id,
    context = await b.newContext({ viewport: { width: 1600, height: 1000 } }),
    page = await context.newPage()
  await page.addInitScript((off) => {
    const Real = Date
    globalThis.Date = class extends Real {
      constructor(...a) {
        a.length ? super(...a) : super(Real.now() + off)
      }
      static now() {
        return Real.now() + off
      }
    }
  }, T0 - Date.now()) // the records' day; time itself is left alone
  const loading = async () =>
    (
      await Promise.all(
        page
          .frames()
          .map((f) =>
            f
              .evaluate(() => document.readyState !== 'complete' || !!document.querySelector('[aria-busy="true"]'))
              .catch(() => true),
          ),
      )
    ).some(Boolean)
  const from = performance.now()
  await page.goto(`${side.url}/d/${id}`, { waitUntil: 'commit' })
  let last = performance.now()
  while (performance.now() - last < CALM) {
    if (await loading()) last = performance.now()
    if (last - from > 60000) throw new Error(`${side.side} is still loading after a minute`)
    await wait(5)
  }
  const panels = await page.locator('.cell, .panelframe').count()
  if (panels !== 10) throw new Error(`${side.side} shows ${panels} panels, not ten`)
  return { ms: last - from, page, close: () => context.close() }
}
const timed = async (side) => {
  const o = await open(side)
  await o.close()
  return o.ms
}
/** the middle 95% of the medians of samples drawn from these with replacement; the draw is the same every run */
function interval(list) {
  let s = 1
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647
  const m = Array.from({ length: 4000 }, () => median(list.map(() => list[Math.floor(r() * list.length)]))).sort(
    (a, c) => a - c,
  )
  return [m[100], m[3899]]
}

let bad = 0
for (const s of sides) await timed(s) // the first of each fills the caches
const pairs = []
for (let i = 0; i < PAIRS; i++) {
  const [x, y] = i % 2 ? [1, 0] : [0, 1],
    t = []
  t[x] = await timed(sides[x])
  t[y] = await timed(sides[y])
  pairs.push(t)
}
const ratios = pairs.map(([o, n]) => n / o),
  mid = median(ratios),
  [lo, hi] = interval(ratios),
  slow = mid > MOST && lo > 1
if (slow) bad++
console.log(
  `load    ${slow ? 'SLOWER ' : ''}×${mid.toFixed(3)} (${lo.toFixed(3)}–${hi.toFixed(3)}) · ${Math.round(median(pairs.map((p) => p[0])))} ms → ${Math.round(median(pairs.map((p) => p[1])))} ms · ${PAIRS} pairs`,
)

for (let i = 0; i < MEMORY; i++) {
  const open2 = await Promise.all(sides.map(open))
  await wait(MINUTES * 60000)
  const used = await Promise.all(
    open2.map(async ({ page }) => {
      const c = await page.context().newCDPSession(page)
      await c.send('Performance.enable')
      for (let k = 0; k < 3; k++) await c.send('HeapProfiler.collectGarbage')
      return (await c.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value
    }),
  )
  await Promise.all(open2.map((o) => o.close()))
  const r = used[1] / used[0]
  if (r > MOST) bad++
  console.log(
    `memory  ${r > MOST ? 'MORE ' : ''}×${r.toFixed(3)} · ${(used[0] / 1e6).toFixed(1)} MB → ${(used[1] / 1e6).toFixed(1)} MB after ${MINUTES} min`,
  )
}
await b.close()
await Promise.all(sides.map((s) => s.stop()))
process.exit(bad ? 1 : 0)
