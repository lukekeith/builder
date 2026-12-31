// A browser page whose time, randomness and animations are set from outside, so what it draws is the same on every run.
//
//   const b = await browser(); const p = await b.open(side, '/catalog', { size: [1200, 700], tab: 1 })
//   p.pass(ms)    its time moves on, a tenth of a second at a time, and what it asked for in each is answered first
//   p.shot()      a picture, with every animation at the same point      p.errors: what its console said was wrong
import { chromium } from 'playwright'
import { address } from './ids.mjs'
import { T0, ZONE } from './serve.mjs'

const STEP = 100 // ms of the page's time: one frame is drawn in each, not the six there would be
const CALM = 60 // ms, real ones

// in the page and every frame in it, before its own code: time as the clock has it, and random numbers that are the
// same all through a tab and not those of another (a page tells its own edits from another tab's by one)
const fixed = ({ t0, tab }) => {
  Math.random = () => 0.5 + tab / 1000
  performance.now = () => Date.now() - t0
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (fn) => raf(() => fn(Date.now() - t0))
}
const still = () => {
  const roots = [document, ...[...document.querySelectorAll('*')].map((e) => e.shadowRoot).filter(Boolean)]
  for (const a of roots.flatMap((r) => r.getAnimations())) {
    try {
      a.pause()
      a.currentTime = 250
    } catch {
      /* it is over */
    }
  }
}

export async function browser() {
  // some Linux machines draw text with colored edges, and only where the page is one flat layer: the pin's frames and
  // the page that has none are layered differently, so their letters would differ though nothing else does
  const b = await chromium.launch({ args: ['--disable-lcd-text'] })
  return {
    close: () => b.close(),
    async open(side, path, { size = [1200, 700], tab = 1, context = null } = {}) {
      const own = !context // the page belongs to this call alone, and its context with it
      context ??= await b.newContext({
        viewport: { width: size[0], height: size[1] },
        deviceScaleFactor: 1,
        timezoneId: ZONE,
        locale: 'en-US',
      })
      context.setDefaultTimeout(12000)
      const page = await context.newPage(),
        errors = [],
        busy = new Set()
      let last = performance.now() // when something was last asked for, answered or heard
      const stir = () => (last = performance.now())
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      page.on('request', (r) => {
        stir()
        if (r.resourceType() !== 'eventsource') busy.add(r)
      })
      for (const over of ['requestfinished', 'requestfailed'])
        page.on(over, (r) => {
          stir()
          busy.delete(r)
        })
      // nothing but the side itself is ever asked for anything
      // — and what it answers arrives only while time stands still, so an answer never lands a different number of
      // frames in
      let moving = false
      const held = []
      const when = (fn, now = false) => {
        stir()
        moving && !now ? held.push(fn) : fn()
      }
      await page.route('**/*', (r) =>
        when(
          () =>
            (r.request().url().startsWith(side.url) || /^(data|blob):/.test(r.request().url())
              ? r.continue()
              : r.abort()
            ).catch(() => {}),
          r.request().isNavigationRequest(),
        ),
      ) // a document is never held: moving time waits for it, and would wait for ever
      let cut = false,
        tries = 0
      const socks = new Set()
      await page.routeWebSocket(/.*/, (ws) => {
        tries++
        if (cut) return void ws.close({ code: 1001 })
        socks.add(ws)
        const to = ws.connectToServer()
        ws.onMessage((m) => {
          stir()
          to.send(m)
        })
        to.onMessage((m) => when(() => ws.send(m)))
      })
      const now = side.now()
      // it runs until it is stopped: started early, it is stopped on time
      await page.clock.install({ time: now - 60000 })
      await page.addInitScript(fixed, { t0: T0, tab })
      await page.clock.pauseAt(now)
      // one answer often leads to the next question (a module and what it imports): time stands still until nothing has
      // stirred for a while
      const quiet = async (calm = CALM) => {
        for (const began = performance.now(); ;) {
          while (busy.size || performance.now() - last < calm) {
            if (performance.now() - began > 15000)
              throw new Error(
                `never quiet: ${
                  [...busy]
                    .slice(0, 3)
                    .map((r) => new URL(r.url()).pathname)
                    .join(' ') || 'something keeps stirring'
                }`,
              )
            await new Promise((yes) => setTimeout(yes, 5))
          }
          const was = last
          // the page has done what it had to do (every frame shares its thread)
          await page.evaluate(() => 0).catch(() => {})
          if (was === last && !busy.size) return
        }
      }
      const pass = async (ms) => {
        for (let t = 0; t < ms; t += STEP) {
          await quiet()
          moving = true
          await page.clock.fastForward(STEP)
          moving = false
          for (const fn of held.splice(0)) fn()
        }
        await quiet()
      }
      const waiting = () =>
        Promise.all(
          page
            .frames()
            .map((f) => f.evaluate(() => document.querySelectorAll('[aria-busy="true"]').length).catch(() => 0)),
        ).then((n) => n.reduce((a, b) => a + b, 0))
      await page.goto(side.url + (side.side === 'next' ? address(path) : path), { waitUntil: 'load' })
      stir()
      await quiet(400) // the view itself is read and started before time moves at all
      await pass(1500)
      // still loading: as long again, never a part of it
      for (let i = 0; i < 10 && (await waiting()); i++) await pass(1500)
      /** the socket: closed, and every new one refused, until it is let back; tries: how many were made */
      const line = {
        tries: () => tries,
        async cut() {
          cut = true
          for (const s of socks) await s.close({ code: 1001 })
          socks.clear()
        },
        mend() {
          cut = false
        },
      }
      return {
        line,
        page,
        context,
        errors,
        pass,
        waiting,
        async shot(clip) {
          for (const f of page.frames()) await f.evaluate(still).catch(() => {})
          return page.screenshot({ clip, animations: 'allow', caret: 'hide' })
        },
        close: () => (own ? context.close() : page.close()),
      }
    },
  }
}
