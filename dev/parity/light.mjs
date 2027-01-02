#!/usr/bin/env node
// How light Running now is with a great deal at work: twenty rows, twelve of them sessions of 2,000 steps, and 300
// landed features on record, all made up here. Two figures: how long from mounting it to the first drawing with all of
// that on it, and how long the page works on a frame while the wheel zooms (the 95th percentile of 200 of them). Each
// is the middle one of three pages. It fails over 1,000 ms, or over 8.
//   node dev/parity/light.mjs
import { chromium } from 'playwright'
import { start, seed } from './serve.mjs'
import { make } from './trees.mjs'

const ROWS = 20,
  SESSIONS = 12,
  STEPS = 2000,
  LANDED = 300,
  PAGES = 3,
  FRAMES = 200,
  FIRST = 1000, // ms
  FRAME = 8 // ms
const M = 60000,
  DAY = 1440 * M

/** the feeds the view reads, as they are at `now`: path → what it answers */
function records(now) {
  const projects = ['shop', 'blog', 'docs', 'billing', 'mobile'],
    ids = projects.map((_, i) => `p${i}`),
    units = [],
    fleets = [],
    features = []
  const unit = (id, k, p, a, b, o = {}) =>
    units.push({
      id,
      k,
      p,
      role: null,
      what: null,
      feature: null,
      title: null,
      model: 'm',
      a,
      b,
      n: 40,
      bins: [],
      ...o,
    })
  /** a feature with six runs, one after another, of eight agents each */
  const feature = (i, a, b, o) => {
    const p = i % projects.length,
      name = `feature-${i}`,
      long = (b - a) / 6
    const runs = ['build', 'build', 'build', 'build', 'walk', 'build'].map((lane, n) => ({
      id: `${name}-run-${n}`,
      n,
      lane,
      stage: lane,
      a: a + n * long,
      b: a + (n + 0.95) * long,
      disp: Array.from({ length: 8 }, (_, d) => ({
        k: n === 0 ? 'audit' : lane === 'walk' ? 'walk' : d % 2 ? 'task-review' : 'implement',
        t: n && lane === 'build' ? (n - 1) * 4 + (d >> 1) + 1 : null,
        ms: long / 9,
        d: 'what it was sent to do',
      })),
    }))
    if (o?.open) Object.assign(runs[5], { open: true, b })
    features.push({ id: `${ids[p]}/${name}`, name, project: ids[p], a, b, size: { tasks: 16 }, runs, ...o })
    for (const r of runs) {
      unit(r.id, 'run', p, r.a, r.b, { feature: name })
      unit(`${r.id}/agent-0`, 'agent', p, r.a, r.b, { feature: name, role: 'implement' })
    }
    return { p, name }
  }
  for (let i = 0; i < LANDED; i++) {
    const a = now - 34 * DAY + (i / LANDED) * 33 * DAY,
      { p, name } = feature(i, a, a + 200 * M)
    fleets.push({ id: `f${i}`, p, a, b: a + 200 * M, feats: [name] })
  }
  const going = Array.from({ length: ROWS - SESSIONS }, (_, i) => {
    const pct = 40 + i * 5,
      readings = Array.from({ length: pct }, (_, k) => [now - (pct - k) * 3 * M, k])
    return feature(LANDED + i, now - 200 * M, now, { open: true, status: 'building', progress: { pct }, readings })
  })
  for (const [p] of projects.entries())
    fleets.push({
      id: `open-${p}`,
      p,
      a: now - 200 * M,
      b: now,
      open: true,
      feats: going.filter((f) => f.p === p).map((f) => f.name),
    })
  const session = {},
    long = 20 * 60 * M // with a wheel turned all the way out, all of them are in sight
  for (let i = 0; i < SESSIONS; i++) {
    const id = `session-${i}`,
      a = now - long,
      every = long / M / STEPS,
      kinds = ['read', 'shell', 'edit', 'tests', 'read', 'edit', 'shell']
    unit(id, 'session', i % projects.length, a, now, { title: `Session ${i}`, n: STEPS })
    const agents = Array.from({ length: 40 }, (_, k) => ({
      role: ['implement', 'review', 'fix'][k % 3],
      what: 'what it was sent to do',
      a: (k * long) / M / 40,
      b: ((k + 1.5) * long) / M / 40,
    }))
    agents.forEach((g, k) =>
      unit(`${id}/agent-${k}`, 'agent', i % projects.length, a + g.a * M, Math.min(now, a + g.b * M)),
    )
    session[id] = {
      kind: 'session',
      a,
      b: now,
      agents,
      asks: [{ a: 0, b: 1, text: 'what it was asked' }],
      // four of a kind together, and a pause after some: bars to lay out, of many lengths
      did: Array.from({ length: STEPS }, (_, k) => [
        k * every,
        (k + (k % 24 ? 0.9 : 0.2)) * every,
        kinds[(k >> 2) % kinds.length],
        'npm run build',
        '',
      ]),
    }
  }
  return {
    '/api/view/work': { projects, ids, units, fleets },
    '/api/view/fleet': { project: null, sessions: [{ a: now - 34 * DAY, b: now, features }], off: [] },
    '/api/waits': { now, open: [], past: [] },
    '/api/sessions': {
      sessions: Object.fromEntries(Object.keys(session).map((id) => [id, { busy: true, since: now - M }])),
    },
    session,
  }
}

/** in the page, before anything else: how long it works on its frames, and when a canvas was last drawn on */
const watching = () => {
  const raf = requestAnimationFrame
  window.worked = 0
  window.drawn = 0
  window.requestAnimationFrame = (fn) =>
    raf((t) => {
      const from = performance.now()
      fn(t)
      window.worked += performance.now() - from
    })
  const clear = CanvasRenderingContext2D.prototype.setTransform
  CanvasRenderingContext2D.prototype.setTransform = function (...a) {
    window.drawn = performance.now()
    return clear.apply(this, a)
  }
}
/** in the page: the view mounted, and zoomed → { first, took }: ms, and ms for each frame */
const measured = async ({ id, sessions, frames }) => {
  const [{ cellHost }, { loaded, makePanel }, { VIEWS }, { domainOf }, { Session }] = await Promise.all(
    ['/lib/cell.js', '/lib/panel.js', '/views/index.js', '/stores/root.js', '/stores/session/index.js'].map(
      (p) => import(p),
    ),
  )
  const box = document.createElement('div')
  box.className = 'box'
  document.body.append(box)
  const view = await loaded(VIEWS[id]),
    panel = makePanel(view, cellHost(box, { domain: domainOf(window, true), session: new Session() })),
    next = () => new Promise((yes) => requestAnimationFrame(() => setTimeout(yes))),
    from = performance.now()
  await panel.mount()
  // whole once what every session did has come, and a drawing was made after the last of them
  const read = () => performance.getEntriesByType('resource').filter((r) => /\/view\/session\?/.test(r.name))
  while (read().length < sessions || window.drawn < Math.max(...read().map((r) => r.responseEnd))) {
    if (performance.now() - from > 20000) throw new Error(`only ${read().length} sessions were read`)
    await next()
  }
  // the steps of the last to come may be unpacked and drawn a frame later
  for (let was = 0; was !== window.drawn;) {
    was = window.drawn
    await new Promise((yes) => setTimeout(yes, 100))
  }
  const first = window.drawn - from
  const canvas = box.querySelector('canvas'),
    took = []
  // in and out and in again, from one end to the other: where it goes no further it is turned back
  let deltaY = -60,
    ends = 0
  while (took.length < frames) {
    window.worked = 0
    const began = performance.now(),
      was = window.drawn
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }))
    const wheel = performance.now() - began
    await next()
    if (window.drawn !== was) {
      took.push(wheel + window.worked)
      ends = 0
    } else if (ends++) throw new Error('the wheel drew nothing')
    else deltaY = -deltaY
  }
  panel.dispose()
  box.remove()
  return { first, took }
}

seed()
make('next')
const side = await start('next'),
  b = await chromium.launch(),
  runs = []
for (let i = 0; i < PAGES; i++) {
  const page = await b.newPage({ viewport: { width: 1240, height: 1100 } }),
    { session, ...feeds } = records(Date.now())
  page.on('pageerror', (e) => console.log(e.message))
  await page.addInitScript(watching)
  await page.route('**/blank.html*', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="stylesheet" href="/ui/tokens.css"><style>.box{position:fixed;inset:0}</style><body></body>',
    }),
  )
  await page.route('**/sample/api/**', (r) => {
    const { pathname, searchParams } = new URL(r.request().url()),
      path = pathname.replace('/sample', '')
    return r.fulfill({ json: path === '/api/view/session' ? session[searchParams.get('ids')] : feeds[path] })
  })
  await page.goto(`${side.url}/blank.html`)
  runs.push(await page.evaluate(measured, { id: 'running-now', sessions: SESSIONS, frames: FRAMES }))
  await page.close()
}
await b.close()
await side.stop()
const middle = (list) => list.toSorted((x, y) => x - y)[list.length >> 1],
  late = (list) => list.toSorted((x, y) => x - y)[Math.ceil(list.length * 0.95) - 1]
const first = middle(runs.map((r) => r.first)),
  frame = middle(runs.map((r) => late(r.took)))
console.log(`first drawing   ${first > FIRST ? 'SLOW ' : ''}${Math.round(first)} ms of ${FIRST}`)
console.log(
  `a frame, zooming ${frame > FRAME ? 'SLOW ' : ''}${frame.toFixed(1)} ms of ${FRAME} (95th percentile of ${FRAMES})`,
)
process.exit(first > FIRST || frame > FRAME ? 1 : 0)
