#!/usr/bin/env node
// Every view is drawn, goes, and is drawn again — two of it at once on one page — and holds on to nothing. So is every
// component, in all of its states at once, as the catalog shows it.
//   node dev/parity/mounts.mjs [--only <text>]
// What it leaves is counted after each round: timers, frames asked for, listeners on the page, observers, and what it
// put
// on the page. What the first round sets up for good (the page's one connection to the records) is there after it;
// every
// round after that has to leave exactly as much as it found.
import { chromium } from 'playwright'
import { start, seed } from './serve.mjs'
import { make } from './trees.mjs'
import { LISTED } from '../../app/lib/views.js'
import { SHOWCASE } from '../../app/ui/showcase.js'

const args = process.argv.slice(2),
  only = args.includes('--only') ? args[args.indexOf('--only') + 1] : ''
seed()
make('next')
const side = await start('next'),
  b = await chromium.launch({
    args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'],
  }) // a page made up here may open a socket to this machine

/** in the page, before anything else: counts of what is held on to */
const counting = () => {
  const timers = new Set(),
    listeners = new Map(),
    observers = new Map()
  let frames = 0
  const every = setInterval,
    stop = clearInterval,
    raf = requestAnimationFrame
  window.setInterval = (...a) => {
    const t = every(...a)
    timers.add(t)
    return t
  }
  window.clearInterval = (t) => {
    timers.delete(t)
    stop(t)
  }
  window.requestAnimationFrame = (fn) => {
    frames++
    return raf(fn)
  }
  for (const on of [window, document]) {
    const add = on.addEventListener,
      off = on.removeEventListener,
      held = new Map()
    listeners.set(on, held)
    const key = (type, o) => `${type}:${!!(o === true || o?.capture)}`
    on.addEventListener = function (type, fn, o) {
      if (!fn) return
      const k = key(type, o)
      held.set(k, (held.get(k) ?? new Set()).add(fn))
      return add.call(on, type, fn, o)
    }
    on.removeEventListener = function (type, fn, o) {
      held.get(key(type, o))?.delete(fn)
      return off.call(on, type, fn, o)
    }
  }
  const Real = ResizeObserver
  window.ResizeObserver = class extends Real {
    observe(e, o) {
      observers.set(this, (observers.get(this) ?? new Set()).add(e))
      super.observe(e, o)
    }
    disconnect() {
      observers.delete(this)
      super.disconnect()
    }
  }
  window.held = async () => {
    await new Promise((yes) => setTimeout(yes, 300))
    const from = frames
    await new Promise((yes) => setTimeout(yes, 200))
    return {
      timers: timers.size,
      listeners: [...listeners.values()]
        .flatMap((m) => [...m].map(([k, s]) => [k, s.size]))
        .filter(([, n]) => n)
        .sort()
        .join(' '),
      // one whose elements have gone goes with them
      observers: [...observers.values()].filter((on) => [...on].some((e) => e.isConnected)).length,
      'frames asked for with nothing drawn': frames - from,
      'on the page': document.body.querySelectorAll('*').length,
    }
  }
}
const BLANK =
  '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/ui/tokens.css"><link rel="stylesheet" href="/lib/kit.css"><link rel="stylesheet" href="/lib/flat.css"><style>.box{position:fixed;top:0;height:600px;width:600px}</style><body></body>'

async function check(id, form) {
  const context = await b.newContext({ viewport: { width: 1240, height: 640 } }),
    page = await context.newPage(),
    wrong = []
  page.on('pageerror', (e) => wrong.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') wrong.push(m.text())
  })
  await page.addInitScript(counting)
  await page.route('**/blank.html*', (r) => r.fulfill({ contentType: 'text/html', body: BLANK }))
  await page.goto(`${side.url}/blank.html?${form}`)
  wrong.push(
    ...(await page.evaluate(
      async ([id, form]) => {
        const [{ pageHost }, { loaded, makePanel }, { VIEWS }, { cellHost }, { domain, session }] = await Promise.all(
          ['/lib/pagehost.js', '/lib/panel.js', '/views/index.js', '/lib/cell.js', '/lib/here.js'].map(
            (p) => import(p),
          ),
        )
        const out = [],
          rounds = [],
          view = await loaded(VIEWS[id])
        for (let round = 0; round < 3; round++) {
          const boxes = [0, 610].map((left) => {
            const e = document.createElement('div')
            e.className = 'box'
            e.style.left = `${left}px`
            document.body.append(e)
            return e
          })
          const panels = boxes.map((box) => makePanel(view, form ? cellHost(box, { domain, session }) : pageHost(box)))
          await Promise.all(panels.map((p) => p.mount()))
          if (!round) {
            const ids = [...document.querySelectorAll('[id]')].map((e) => e.id),
              twice = ids.find((x, i) => ids.indexOf(x) !== i)
            if (twice) out.push(`two of it on one page share the id ${twice}`)
            for (const box of boxes) if (!box.firstElementChild?.childElementCount) out.push('it drew nothing')
          }
          if (round === 2) {
            // one goes: the other stays, and goes on
            panels[0].dispose()
            await new Promise((yes) => setTimeout(yes, 200))
            if (!boxes[1].firstElementChild?.childElementCount) out.push('one of two went, and took the other with it')
          }
          for (const p of panels) p.dispose()
          for (const box of boxes) {
            if (box.childElementCount) out.push('its element stays when it goes')
            box.remove()
          }
          rounds.push(await window.held())
        }
        for (const [i, now] of rounds.entries())
          if (i)
            for (const [k, v] of Object.entries(now))
              if (v !== rounds[i - 1][k]) out.push(`${k}: ${rounds[i - 1][k]} → ${v} after round ${i + 1}`)
        if (rounds.at(-1)['frames asked for with nothing drawn']) out.push('it still asks for frames when it is gone')
        return out
      },
      [id, form],
    )),
  )
  await context.close()
  return wrong
}

async function component(id) {
  const context = await b.newContext({ viewport: { width: 1240, height: 640 } }),
    page = await context.newPage(),
    wrong = []
  page.on('pageerror', (e) => wrong.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') wrong.push(m.text())
  })
  await page.addInitScript(counting)
  await page.route('**/blank.html*', (r) => r.fulfill({ contentType: 'text/html', body: BLANK }))
  await page.goto(`${side.url}/blank.html`)
  wrong.push(
    ...(await page.evaluate(async (id) => {
      const { states } = await import('/pages/catalog/components.js'),
        shown = states(),
        out = [],
        rounds = []
      document.body.append(shown.el)
      for (let round = 0; round < 3; round++) {
        shown.show(id)
        await new Promise((yes) => setTimeout(yes, 200))
        for (const s of shown.el.querySelectorAll('section'))
          if (!s.lastElementChild.childElementCount) out.push(`${s.getAttribute('aria-label')}: it drew nothing`)
        shown.leave()
        rounds.push(await window.held())
      }
      for (const [i, now] of rounds.entries())
        if (i)
          for (const [k, v] of Object.entries(now))
            if (v !== rounds[i - 1][k]) out.push(`${k}: ${rounds[i - 1][k]} → ${v} after round ${i + 1}`)
      return out
    }, id)),
  )
  await context.close()
  return wrong
}

const ids = LISTED.map((v) => v.id)
const jobs = ids
  .flatMap((id) => ['', 'widget'].map((form) => ({ id, form, name: `${id}${form ? ' · in a panel' : ''}` })))
  .concat(Object.keys(SHOWCASE).map((id) => ({ id, part: true, name: `component ${id}` })))
  .filter((j) => j.name.includes(only))
let bad = 0
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let j; (j = jobs.shift());) {
      const wrong = await (j.part ? component(j.id) : check(j.id, j.form)).catch((e) => [e.message])
      if (wrong.length) {
        bad++
        console.log(`HOLDS ON  ${j.name}\n    ${[...new Set(wrong)].join('\n    ')}`)
      }
    }
  }),
)
console.log(`every view and component drawn three times over: ${bad} of them left something behind`)
await b.close()
await side.stop()
process.exit(bad ? 1 : 0)
