// What a panel is given by the element it sits in (lib/seat.js): a cell of a dashboard or a grid, the catalog's stage,
// a picture of a view.
//
//   cellHost(seat, { domain, session, form, linked, cell, id, title, preview, pin, memory, bar, live, waiting,
//   settings, actions }) → a host for makePanel (lib/panel.js)
//     seat     the element the view is drawn in, under or over the title bar · cell: what holds both
//     linked   the runs the page was opened on
//   inTurn(fn) fn() in a turn of its own, after those asked for before it: ten views begun at once would hold the page
//   still
import { dataFor } from './api.js'
import { onPage } from './onpage.js'

/**
 * what may pass the panel's edge is drawn over every cell, in an element with the view's own classes, so its styles are
 * there too
 */
function over(panel) {
  const { doc } = panel.page,
    el = doc.createElement('div')
  el.className = `${panel.el.className} panel-over`
  doc.body.append(el)
  panel.cleanup(() => el.remove())
  return { el, at: (e) => ({ x: e.clientX, y: e.clientY }), size: panel.page.size }
}
/** or, in a view with a heading of its own, inside it, in its own pixels */
export const inside = (panel) => ({
  el: panel.el,
  at: (e) => panel.point(e),
  size: () => ({ w: panel.el.clientWidth, h: panel.el.clientHeight }),
})

// Which panel has the keyboard: the one last in focus. What was in focus in it may be drawn anew and gone, and the keys
// with it, to nothing on the page: they are still that panel's, until something else takes them.
const panels = new WeakSet()
let holder = null
function keyboard(el) {
  const win = el.ownerDocument?.defaultView
  panels.add(el)
  if (!win || win.builderKeyboard) return
  win.builderKeyboard = true
  const of = (e) => {
    const p = e.target.closest?.('.panel')
    return panels.has(p) ? p : null
  }
  win.addEventListener(
    'focusin',
    (e) => {
      holder = of(e)
    },
    true,
  )
  win.addEventListener('mousedown', (e) => {
    if (!e.defaultPrevented && !of(e)) holder = null
  }) // what takes no focus itself still takes it away
  for (const type of ['keydown', 'keyup'])
    win.addEventListener(
      type,
      (e) => {
        if (e.target !== win.document.body || !holder?.isConnected) return
        e.stopImmediatePropagation()
        if (!holder.dispatchEvent(new KeyboardEvent(type, e))) e.preventDefault()
      },
      true,
    )
}

export function cellHost(
  seat,
  {
    domain,
    session,
    form = 'widget',
    linked = [],
    cell = null,
    id = null,
    title = null,
    preview = false,
    pin = null,
    snapped = null,
    memory = null,
    bar = null,
    live = true,
    waiting = null,
    settings = null,
    actions = null,
  },
) {
  return {
    form,
    id,
    title,
    preview,
    pin,
    session,
    linked,
    bar,
    live,
    memory,
    waiting,
    settings,
    actions,
    layer: form === 'widget' ? over : inside,
    page: onPage({ cell, snapped }),
    data: (panel) => dataFor(panel, { domain, session, pin }),
    /** it takes the keyboard when it is pressed, and a key pressed in it is its own: the page never hears of one */
    element(name) {
      const el = document.createElement('div')
      el.className = `panel ${name}${form === 'widget' ? ' widget' : ''}`
      el.tabIndex = -1
      for (const type of ['keydown', 'keyup']) el.addEventListener(type, (e) => e.stopPropagation())
      keyboard(el)
      seat.append(el)
      return el
    },
  }
}

let last = Promise.resolve()
// a message, not a timer: the page may draw and answer in between, and nothing is waited out
const turn = () =>
  new Promise((/** @type {(v?: any) => void} */ resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(0)
  })
export const inTurn = (fn) =>
  (last = last
    .then(turn)
    .then(fn)
    .catch((e) => console.error(e)))
