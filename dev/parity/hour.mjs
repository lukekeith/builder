#!/usr/bin/env node
// A dashboard left open for an hour of real time while the fleet works: a feature is picked up, and its run ends as the
// next begins, all the while. The ten panels, old and new side by side.
//   node dev/parity/hour.mjs [--minutes 60] [--every 30]     --every: seconds from one run to the next
// Afterwards the new page has to be on the project at work, with the windows its timelines had, and show the last run
// there was; it has said nothing wrong that the old one did not, and holds no more memory.
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

/** what is written for run i, at a time: the one before is over and landed; its name is added to `written` */
export function hourly(i, t, written) {
  const P = 'sample-docs',
    name = (n) => `chapter-${n}`, // a list says it as Chapter 1
    id = (n) => `${P}/${name(n)}`,
    before =
      i > 1
        ? [
            ['feature', { id: id(i - 1), project_id: P, status: 'merged', open: 0, landed_at: t, pct: 100 }],
            ['run', { id: `${id(i - 1)}#build#1`, project_id: P, open: 0, b: t, turns: 12, cost_usd: 0.5 }],
            ['fleet_run', { id: `${P}@${name(i - 1)}`, project_id: P, open: 0, b: t }],
          ]
        : []
  written.push(`Chapter ${i}`)
  return [
    ...before,
    ['fleet_run', { id: `${P}@${name(i)}`, project_id: P, a: t, open: 1, feats: [name(i)] }],
    ['feature', { id: id(i), project_id: P, name: name(i), open: 1, status: 'building', picked_up: t }],
    [
      'run',
      {
        id: `${id(i)}#build#1`,
        feature_id: id(i),
        project_id: P,
        n: 1,
        lane: 'build',
        stage: 'build',
        a: t,
        open: 1,
        turns: 1,
        cost_usd: 0,
      },
    ],
  ]
}

async function main() {
  const { start, seed, T0 } = await import('./serve.mjs'),
    { make } = await import('./trees.mjs')
  const args = process.argv.slice(2),
    opt = (name, or) => (args.includes(`--${name}`) ? +args[args.indexOf(`--${name}`) + 1] || or : or),
    MINUTES = opt('minutes', 60),
    EVERY = opt('every', 30),
    real = (ms) => new Promise((yes) => setTimeout(yes, ms))
  seed()
  make('pin')
  make('next')
  const b = await chromium.launch({ args: ['--enable-precise-memory-info'] })
  const sides = await Promise.all([start('pin', { own: 'hour-pin' }), start('next', { own: 'hour-next' })])
  const open = async (side) => {
    const { adapter } = await import(`./adapters/${side.side}.mjs`),
      board = (await side.get('/api/dashboards'))[1].id,
      page = await b.newPage({ viewport: { width: 1600, height: 1000 } }),
      errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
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
    }, T0 - Date.now())
    await page.goto(`${side.url}/d/${board}`)
    await real(4000)
    await adapter.row(await adapter.view(page, 0), 0).click()
    await real(2000)
    const text = async (n) => (await adapter.view(page, n)).innerText()
    return { side, page, errors, looks: () => adapter.looks(page), text, written: [] }
  }
  const pages = await Promise.all(sides.map(open)),
    before = await Promise.all(pages.map((p) => p.looks())),
    from = Date.now()
  let told = from,
    i = 0
  while (Date.now() - from < MINUTES * 60000) {
    const now = Date.now()
    await Promise.all(sides.map((s) => s.tick(now - told)))
    told = now
    if (now - from >= i * EVERY * 1000) {
      i++
      await Promise.all(pages.map((p) => p.side.put(...hourly(i, p.side.now(), p.written))))
    }
    await real(1000)
  }
  for (let k = 0; k < 12; k++) {
    await Promise.all(sides.map((s) => s.tick(1000)))
    await real(1000)
  }
  // what went wrong, without where; a view that has nothing to show says so there too
  const said = (p) => [...new Set(p.errors.map((e) => e.split('\n')[0].replace(/^\w+: /, '')))]
  const used = []
  let bad = 0
  for (const [k, p] of pages.entries()) {
    const after = await p.looks(),
      last = p.written.at(-1),
      wrong = said(p).filter((x) => !k || !said(pages[0]).includes(x))
    if (after.project !== 'sample-docs' || `${after.windows}` !== `${before[k].windows}`)
      wrong.push(`it looks at ${JSON.stringify(after)}, not ${JSON.stringify(before[k])}`)
    if (!(await p.text(0)).includes(last)) wrong.push(`${last}, the last run, is not in its work list`)
    const c = await p.page.context().newCDPSession(p.page)
    await c.send('Performance.enable')
    for (let n = 0; n < 3; n++) await c.send('HeapProfiler.collectGarbage')
    used.push((await c.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value / 1e6)
    console.log(
      `${p.side.side}   ${p.written.length} runs · ${JSON.stringify(after)} · ${used[k].toFixed(1)} MB${wrong.map((x) => `\n  WRONG ${x}`).join('')}`,
    )
    if (k && wrong.length) bad++
  }
  if (used[1] > used[0]) bad++
  console.log(
    `after ${MINUTES} minutes: memory ×${(used[1] / used[0]).toFixed(3)}, ${bad ? 'NOT as it should be' : 'and the page is right'}`,
  )
  await b.close()
  await Promise.all(sides.map((s) => s.stop()))
  process.exit(bad ? 1 : 0)
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
