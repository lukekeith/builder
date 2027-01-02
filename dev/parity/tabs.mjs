#!/usr/bin/env node
// Another dashboard is opened where the page is: with the monitor answering nothing, a click on a tab shows its panels
// at once, each under its cover or with the records there are. Back and Forward do the same, what was done to a
// dashboard is there on coming back, and however often it is gone to and fro nothing of the last one stays behind.
// The catalog is the same: a view chosen in its list is marked, named and on the stage at once, and what is said of it
// comes when it comes.
//   node dev/parity/tabs.mjs
import { chromium } from 'playwright'
import { T0, seed, start } from './serve.mjs'
import { make } from './trees.mjs'

const TIMES = 30 // how often it goes to and fro
seed()
make('next')
const side = await start('next'),
  b = await chromium.launch(),
  ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } }),
  page = await ctx.newPage(),
  checks = [],
  errors = [],
  check = (what, ok, more = '') => checks.push([what, !!ok, more])
page.on('pageerror', (e) => errors.push(String(e)))
await page.clock.install({ time: T0 })
/** what the page listens with and runs, counted from before any of it is there */
await page.addInitScript(() => {
  const on = new Map(),
    add = window.addEventListener,
    drop = window.removeEventListener
  const key = (type, fn, o) => `${type}:${typeof o === 'object' ? !!o?.capture : !!o}`
  window.addEventListener = function (type, fn, o) {
    if (this === window || this == null) {
      const k = key(type, fn, o)
      if (!on.has(k)) on.set(k, new Set())
      on.get(k).add(fn)
    }
    return add.call(this ?? window, type, fn, o)
  }
  window.removeEventListener = function (type, fn, o) {
    if (this === window || this == null) on.get(key(type, fn, o))?.delete(fn)
    return drop.call(this ?? window, type, fn, o)
  }
  window.listening = () => [...on.values()].reduce((n, s) => n + s.size, 0)
})
const list = await side.get('/api/dashboards'),
  tab = (i) => page.locator('.strip .tab[data-go]').nth(i),
  look = () =>
    page.evaluate(() => ({
      path: location.pathname,
      on: document.querySelector('.strip .tab.on')?.dataset.go,
      panels: document.querySelectorAll('#grid .panelframe').length,
      title: document.title,
      stays: window.stays === true,
    })),
  calm = async (ms = 1500) => {
    for (let i = 0; i < 8; i++) {
      await page.clock.runFor(ms / 2)
      await new Promise((yes) => setTimeout(yes, 60))
      if (!(await page.locator('#grid .wait.on').count())) return
    }
  }
const panels = []
for (const d of list) {
  const leaves = (n) => (n.split ? n.parts.flatMap(leaves) : [n])
  panels.push(leaves((await side.get(`/api/dashboards/${d.id}`)).layout).length)
}

await page.goto(`${side.url}/d/${list[0].id}`)
await page.waitForSelector('#grid .panelframe')
await calm()
await page.evaluate(() => (window.stays = true))
check('it opens on the dashboard the address names', (await look()).panels === panels[0])

// the monitor answers nothing from here
const asked = []
await ctx.route('**/api/**', (r) => void asked.push(new URL(r.request().url()).pathname))
/** in the page: the click, and what there is before anything else has had a turn */
const click = (i) =>
  page.evaluate((n) => {
    const t = performance.now()
    document.querySelectorAll('.strip .tab[data-go]')[n].click()
    const ms = performance.now() - t,
      all = [...document.querySelectorAll('#grid .panelframe')]
    return {
      ms,
      panels: all.length,
      covered: document.querySelectorAll('#grid .wait.on').length,
      on: document.querySelector('.strip .tab.on')?.dataset.go,
      path: location.pathname,
      title: document.title,
    }
  }, i)
const went = await click(1)
check('a click shows the other at once', went.on === list[1].id && went.panels === panels[1], JSON.stringify(went))
check('with its address and its name', went.path === `/d/${list[1].id}` && went.title.startsWith(list[1].title))
check('each panel says it is loading', went.covered > 0)
check('and the page was not loaded again', (await look()).stays)
check('no dashboard was asked for', !asked.some((p) => p.startsWith('/api/dashboards')), asked.join())
await page.goBack()
const back = await look()
check(
  'Back is the first again',
  back.stays && back.on === list[0].id && back.panels === panels[0],
  JSON.stringify(back),
)
await page.goForward()
check('Forward the second', (await look()).on === list[1].id)
await ctx.unroute('**/api/**')
await click(0)
await calm()

// what was done to one is there on coming back, and is written
const line = await page.locator('.split-line').first().boundingBox(),
  [x, y] = [line.x + line.width / 2, line.y + line.height / 2]
await page.mouse.move(x, y)
await page.mouse.down()
await page.mouse.move(x + 30, y + 30, { steps: 4 })
await page.mouse.move(x + 60, y + 60, { steps: 4 })
await page.mouse.up()
const at = async () => {
    const r = await page.locator('.split-line').first().boundingBox()
    return [Math.round(r.x), Math.round(r.y)].join()
  },
  moved = await at()
await click(1)
await click(0)
check(
  'a line dragged is where it was left',
  moved !== [Math.round(line.x), Math.round(line.y)].join() && (await at()) === moved,
)
await click(1)
await calm()
await page.clock.runFor(1000)
await new Promise((yes) => setTimeout(yes, 150))
await page.reload()
await page.waitForSelector('#grid .panelframe')
await page.evaluate(() => (window.stays = true))
await click(0)
await calm()
check('and that was saved, though another was open', (await at()) === moved)

// a name, then away
await tab(0).dblclick()
await page.getByRole('textbox', { name: 'dashboard name' }).fill('Uno')
await page.keyboard.press('Enter')
await click(1)
check('a new name is on its tab from another', (await tab(0).textContent()) === 'Uno')
// one changed elsewhere while another is open
const other = await side.get(`/api/dashboards/${list[0].id}`),
  panel = Object.keys(other.panels)[0]
await fetch(`${side.url}/api/panels/${panel}`, {
  method: 'PATCH',
  headers: { 'content-type': 'application/json', origin: side.url },
  body: JSON.stringify({ title: 'Changed elsewhere' }),
})
for (let i = 0; i < 5; i++) {
  await new Promise((yes) => setTimeout(yes, 100))
  await page.clock.runFor(1000)
}
await click(0)
await calm()
check('a change made elsewhere is there', await page.getByText('Changed elsewhere').count())
check('still the same page', (await look()).stays)

// Back while something is open over the panels
await click(1)
await click(0)
await calm()
const over = () =>
  page.evaluate(() => ['.dialog', '.outline', '.cfgo'].map((q) => document.querySelectorAll(q).length).join())
await page.locator('.panelframe').first().hover()
await page
  .getByRole('button', { name: /^settings for/ })
  .first()
  .click()
await calm(400)
const opened = await over()
await page.goBack()
await page.clock.runFor(600)
check('settings that are open go with their dashboard', opened.startsWith('1') && (await over()) === '0,0,0', opened)
await page.goForward()
await page.locator('.strip .more').click()
await page.getByRole('menuitem', { name: 'Configure' }).click()
await page.clock.runFor(600)
const covers = await over()
await page.goBack()
await page.clock.runFor(600)
check(
  'so does configure mode',
  covers === `0,1,${panels[0]}` && (await over()) === '0,0,0',
  `${covers} ${await over()}`,
)
await page.goForward()
await calm(600)
check('which is on again when it comes back', (await over()) === covers, await over())
await page.keyboard.press('Escape')
await calm(600)
check('and is left as ever', (await over()) === '0,0,0', await over())
// a copy is opened where the page is
await page.locator('.strip .more').click()
await page.getByRole('menuitem', { name: 'Duplicate' }).click()
await new Promise((yes) => setTimeout(yes, 200))
await calm(600)
const copy = await look()
check(
  'a copy is open at once, with a tab of its own',
  copy.stays && copy.panels === panels[0] && copy.title.startsWith('Uno copy'),
  JSON.stringify(copy),
)
await click(0)

// to and fro: nothing piles up
const cdp = await ctx.newCDPSession(page),
  weigh = async () => {
    await calm()
    await page.clock.runFor(25000) // what was still on its way has come, or has been given up
    await cdp.send('HeapProfiler.collectGarbage')
    const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    return {
      nodes,
      listeners: jsEventListeners,
      own: await page.evaluate(() => window.listening()),
      over: await page.evaluate(() => document.body.children.length),
      mb: +(usedSize / 1e6).toFixed(1),
    }
  }
const turn = async (n) => {
  for (let i = 0; i < n; i++) {
    await click(1)
    await page.clock.runFor(120)
    await click(0)
    await page.clock.runFor(120)
  }
}
await turn(3)
const was = await weigh()
await turn(TIMES)
const now = await weigh(),
  said = `${JSON.stringify(was)} → ${JSON.stringify(now)}`
check('no listener of the window is left', now.own <= was.own, said)
check('nothing is left over the page', now.over <= was.over, said)
// one dashboard is hundreds of elements: were any kept, it would be that many for every time
check('nor elements', now.nodes - was.nodes < 80 * TIMES, said)
check('nor what listens on them', now.listeners - was.listeners < 50 * TIMES, said) // one dashboard has over 100
check('nor much else', now.mb - was.mb < 5, said)
check('and no error was thrown', !errors.length, errors.join(' | '))

// ── the catalog ──
const cat = await ctx.newPage()
cat.on('pageerror', (e) => errors.push(String(e)))
await cat.clock.install({ time: T0 })
const held = []
const silent = (on) => cat[on ? 'route' : 'unroute']('**/{api/**,docs.js}', on ? (r) => void held.push(r) : undefined)
await cat.goto(`${side.url}/catalog#river`)
await cat.waitForSelector('.stage-view .panel')
await silent(true) // before the rest is read behind it
const pick = (id) =>
  cat.evaluate((to) => {
    document.querySelector(`.list-rows a[data-id="${to}"]`).click()
    return new Promise((yes) =>
      addEventListener(
        'hashchange',
        () =>
          yes({
            on: document.querySelector('.list-rows .on')?.dataset.id,
            name: document.querySelector('.top h2').textContent,
            title: document.title,
            stage: document.querySelectorAll('.stage > .stage-view').length,
            covered: document.querySelectorAll('.stage .wait.on').length,
          }),
        { once: true },
      ),
    )
  }, id)
const kpis = await pick('spread')
check('a view chosen in the catalog is there at once', kpis.on === 'spread' && kpis.stage === 1, JSON.stringify(kpis))
check('by its name, and says it is loading', kpis.name === 'Spread' && kpis.title.startsWith('Spread') && kpis.covered)
const next = await pick('bars')
check('and so is the one chosen before it came', next.on === 'bars' && next.covered === 1, JSON.stringify(next))
await silent(false)
for (const r of held) await r.continue().catch(() => {})
for (let i = 0; i < 30 && (await cat.locator('.stage .wait.on, .top-row[hidden]').count()); i++) {
  await cat.clock.runFor(400)
  await new Promise((yes) => setTimeout(yes, 60))
}
check(
  'once the monitor answers it is drawn',
  (await cat.locator('.stage .panel.v-bars').count()) && !(await cat.locator('.stage .wait.on').count()),
)
check('with its examples over it', await cat.locator('.top-sets label', { hasText: 'Preset' }).count())
check('the catalog threw no error', !errors.length, errors.join(' | '))

for (const [what, ok, more] of checks)
  console.log(`${ok ? '✓' : '✗'} ${what}${ok && !process.env.SAY ? '' : ` ${more}`}`)
const bad = checks.filter(([, ok]) => !ok).length
console.log(`${checks.length} checks, ${bad} failed`)
await b.close()
await side.stop()
process.exit(bad ? 1 : 0)
