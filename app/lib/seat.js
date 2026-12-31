// A view in an element of the page: a panel of a dashboard or a grid, the catalog's stage, a picture of a view.
//
//   const v = seatView(el, { view, set, domain, … })
//     view · set    its name, and its settings · domain   whose records (stores/domain)
//     session       the clock, the timelines and what is picked: one of its own unless it is given one
//     form          'widget' (the view alone) · 'embed' (with its own heading and player)
//     and what else the host of a panel has (lib/cell.js): cell, id, title, preview, pin, linked, bar, live, memory,
//     waiting, settings, actions, snapped
//   v.drawn         settles once it has been drawn the first time · v.shown  is it drawn now?
//   v.change(set)   other settings, taken as it is → false: it can't, and is to be drawn again
//   v.pause(on)     its frames stop, and go on where they were
//   v.dispose()     it goes, and leaves nothing behind
//   goesWith(el, fn)   fn() once el has left the page: for what is not told when it goes
import { VIEWS } from '../views/index.js'
import { Session } from '../stores/session/index.js'
import { cellHost, inTurn } from './cell.js'
import { loaded, makePanel } from './panel.js'

/** @param {any} el @param {any} given what cellHost takes too (lib/cell.js) */
export function seatView(el, { view: name, set = {}, session = new Session(), ...given }) {
  let panel = null,
    gone = false,
    still = false,
    shown = false
  const draw = (again = '') =>
    inTurn(async () => {
      if (gone) return
      try {
        const view = await loaded(VIEWS[name], again)
        if (gone) return
        panel?.dispose()
        panel = makePanel(view, cellHost(el, { session, ...given }), set)
        if (still) panel.pause(true)
        return {
          done: panel.mount().then(() => {
            shown = true
          }),
        } // the next one's turn comes while this one waits for its records
      } catch (e) {
        console.error(e)
        given.waiting?.done()
      }
    })
  const drawn = draw().then((one) => one?.done)
  // for development: its view was saved, and is drawn again where it is (lib/hot.js)
  const saved = ({ detail: { names, at } }) => {
    if (names.includes(name)) {
      given.bar?.fresh()
      draw(`?at=${at}`)
    }
  }
  addEventListener('builder:saved', /** @type {any} */ (saved))
  return {
    drawn,
    get shown() {
      return shown
    },
    change(to) {
      if (!shown || !panel?.change(to)) return false
      set = to
      return true
    },
    pause(on) {
      still = on
      panel?.pause(on)
    },
    dispose() {
      gone = true
      shown = false
      removeEventListener('builder:saved', /** @type {any} */ (saved))
      panel?.dispose()
    },
  }
}

/** an element that leaves the page is no size at all, and that is told */
export function goesWith(el, fn) {
  const seen = new ResizeObserver(() => {
    if (!el.isConnected) {
      seen.disconnect()
      fn()
    }
  })
  seen.observe(el)
}
