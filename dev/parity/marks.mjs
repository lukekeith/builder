#!/usr/bin/env node
// The work list's mark says what is picked: one picked elsewhere on the dashboard is marked there and not gone to, one
// cleared elsewhere leaves no mark, and a link the page was opened on is still taken. "All running" is marked while
// nothing is picked, and a click on it lets go of the run and the project (once Running now is approved). And a pick
// that takes the clock back says so (`took`), there and in the agent timeline, so that "All running" can bring it to
// now again.
//   node dev/parity/marks.mjs
import { chromium } from 'playwright'
import { T0, seed, start } from './serve.mjs'
import { make } from './trees.mjs'

seed()
make('next')
const side = await start('next'),
  b = await chromium.launch({
    args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'],
  }) // a page made up here may open a socket to this machine

/** in the page: a work list on a dashboard of its own, and what is picked moved from outside it → [[what, ok]] */
const followed = async (at) => {
  const [{ loaded, makePanel }, { VIEWS }, { cellHost }, { domainOf }, { Session }, { asRun, itemsOf }] =
    await Promise.all(
      [
        '/lib/panel.js',
        '/views/index.js',
        '/lib/cell.js',
        '/stores/root.js',
        '/stores/session/index.js',
        '/lib/items.js',
      ].map((p) => import(p)),
    )
  const view = await loaded(VIEWS.worklist),
    domain = domainOf(window),
    checks = [],
    check = (what, ok) => checks.push([what, !!ok])
  // records that arrive when asked for here: what the panel listens with is kept, and they are stamped anew
  const read = domain.feeds.read.bind(domain.feeds),
    on = domain.feeds.on.bind(domain.feeds),
    listening = []
  let stamp = null
  domain.feeds.read = async (feed, params) => {
    const value = await read(feed, params)
    return feed === 'work' && stamp ? { ...value, exported: stamp } : value
  }
  domain.feeds.on = (what, fn) => {
    if (what === 'work') listening.push(fn)
    return on(what, fn)
  }
  const mountLinked = async (linked, shown = view) => {
    const box = document.createElement('div')
    box.className = 'box'
    document.body.append(box)
    const session = new Session()
    session.clock.setTime(at, 1)
    session.selection.provide(['project', 'run'])
    await makePanel(shown, cellHost(box, { domain, session, linked })).mount()
    return { box, session }
  }
  const { box, session } = await mountLinked([])
  const marks = () => [...box.querySelectorAll('.wl-row.sel b')].map((e) => e.textContent),
    settle = () => new Promise((yes) => requestAnimationFrame(() => requestAnimationFrame(yes)))

  const [first, second] = itemsOf(await domain.feeds.read('work')).filter((i) => i.k === 'session')
  session.selection.pick({ run: asRun(first) })
  await settle()
  check('picked elsewhere, it is marked', marks().join() === first.title)
  check('and not gone to', session.clock.live() - session.clock.now() < 1000 && session.timelines.viewEnd == null)
  session.selection.pick({ run: asRun(first), more: [asRun(second)] })
  await settle()
  check('several picked elsewhere are all marked', marks().sort().join() === [first.title, second.title].sort().join())
  session.selection.pick({ run: null })
  await settle()
  check('cleared, there is none', marks().length === 0)
  stamp = 'later'
  await Promise.all(listening.map((fn) => fn()))
  await settle()
  check('records that arrive after bring none back', listening.length && marks().length === 0)
  stamp = null
  const all = box.querySelector('.wl-all'),
    lit = () => all.classList.contains('sel')
  if (!(await import('/views/approved.js')).approved.includes('running-now'))
    check('until Running now is approved there is no row of everything', !all)
  else {
    check('with nothing picked, all is marked', lit())
    session.selection.pick({ project: 'p', run: asRun(first) })
    await settle()
    check('with a run picked, only the run is', !lit() && marks().length === 1)
    const search = box.querySelector('input')
    search.value = 'no such thing'
    search.dispatchEvent(new Event('input'))
    await settle()
    check('a search that finds nothing leaves it there', !marks().length && all.getBoundingClientRect().height > 40)
    all.click()
    await settle()
    const { scope, run } = session.selection.context
    check('a click on it picks all, in all projects', lit() && scope === 'all' && !run)
  }
  const linked = await mountLinked([second.key])
  await settle()
  check('a link wins over an empty pick', linked.session.selection.context.run?.at === second.a)
  const items = itemsOf(await domain.feeds.read('work')),
    old = items.find((i) => i.k === 'session' && !i.open && i.b < at - 2 * 3600000),
    fresh = items.find((i) => i.k !== 'fleet' && (i.open || i.b >= at - 3600000))
  for (const [what, item, took] of [
    ['a pick of an old run says the clock was taken to it', old, true],
    ['a pick that stays live does not', fresh, false],
  ]) {
    const picked = await mountLinked([item.key]) // a link is gone to as a click on its row is
    await settle()
    check(what, picked.session.selection.now.run && picked.session.selection.now.took === took)
  }
  const strip = await mountLinked([], await loaded(VIEWS['agent-timeline']))
  await settle()
  strip.box.querySelector('[title="the fleet run before"]').click()
  check(
    'in the agent timeline, going back to a fleet run says so too',
    strip.session.selection.now.run?.kind === 'fleet' && strip.session.selection.now.took === true,
  )
  return checks
}

const page = await b.newPage({ viewport: { width: 400, height: 640 } }),
  errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.route('**/blank.html*', (r) =>
  r.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><link rel="stylesheet" href="/ui/tokens.css"><style>.box{position:fixed;inset:0}</style><body></body>',
  }),
)
await page.goto(`${side.url}/blank.html`)
const checks = await page.evaluate(followed, T0)
await b.close()
await side.stop()
for (const [what, ok] of checks) console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
if (errors.length) console.log(errors.join('\n'))
const failed = checks.filter(([, ok]) => !ok).length + errors.length
console.log(`what is picked: ${checks.length} checks, ${failed} failed`)
process.exit(failed ? 1 : 0)
