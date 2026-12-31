// A panel in the page itself: what a cell of a dashboard or a grid gives the view in it (lib/gridview.js), the same that a
// frame of its own gives one (lib/frame.js).
//
//   cellHost(seat, { domain, session, linked, cell, id, title, pin, memory, bar, live, waiting, settings }) → a host for makePanel (lib/panel.js)
//     seat     the element the view is drawn in, under or over the title bar · cell: what holds both
//     linked   the runs the page was opened on
//   inTurn(fn)   fn() in a turn of its own, after those asked for before it: ten views begun at once would hold the page still
import { dataFor } from './api.js'
import { onPage } from './onpage.js'

/** what may pass the panel's edge is drawn over every cell, in an element with the view's own classes, so its styles are there too */
function layer(panel) {
  const { doc } = panel.page, el = doc.createElement('div')
  el.className = `${panel.el.className} panel-over`; doc.body.append(el)
  panel.cleanup(() => el.remove())
  return { el, at: (e) => ({ x: e.clientX, y: e.clientY }), size: panel.page.size }
}

export function cellHost(seat, { domain, session, linked = [], cell = null, id = null, title = null, pin = null, memory = null, bar = null, live = true, waiting = null, settings = null }) {
  return {
    form: 'widget', id, title, preview: false, pin, session, linked, bar, live, memory, waiting, settings, layer, page: onPage({ cell }),
    data: (panel) => dataFor(panel, { domain, session, pin }),
    /** it takes the keyboard when it is pressed, and a key pressed in it is its own: the page never hears of one */
    element(name) {
      const el = document.createElement('div')
      el.className = `panel ${name} widget`; el.tabIndex = -1
      for (const type of ['keydown', 'keyup']) el.addEventListener(type, (e) => e.stopPropagation())
      seat.append(el)
      return el
    },
  }
}

let last = Promise.resolve()
const turn = () => new Promise((resolve) => { setTimeout(resolve) })
export const inTurn = (fn) => (last = last.then(turn).then(fn).catch((e) => console.error(e)))
