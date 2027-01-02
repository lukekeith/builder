// Panel frame: where one view is, on a dashboard or a grid.
//   panelframe(into, { view, bar, at, empty, onChoose, unknown }) → { el, cover, set(), dispose() }
//     view      the element the view is drawn in · bar: its title bar (titlebar.js), or null · at: 'top' | 'bottom'
//     empty nothing in it yet: it says so, and offers the choice where there is one (onChoose) · unknown: the name of a
//     view there is none of
//   cover { start, done }: a dark cover over it while its view loads, and a ring in the middle when that takes a moment
import { h } from '../../el.js'
import { seat } from '../titlebar/titlebar.js'

const GIVE_UP = 20000 // ms: a view that never says it is done is not covered for longer
/** the cover by itself, for a view that is in no frame: { over: what goes on top of it, start(), done() } */
export function covering() {
  const over = h('div', { class: 'wait panelframe-wait' }, h('i', { role: 'status', 'aria-label': 'loading' }))
  let timer = 0
  const done = () => {
    clearTimeout(timer)
    over.classList.remove('on')
    over.parentElement?.removeAttribute('aria-busy')
  }
  const start = () => {
    clearTimeout(timer)
    timer = setTimeout(done, GIVE_UP)
    over.classList.add('on')
    over.parentElement?.setAttribute('aria-busy', 'true')
  }
  return { over, start, done }
}
export function panelframe(
  into,
  { view = null, bar = null, at = 'top', empty = false, onChoose = null, unknown = null },
) {
  const el = h('div', { class: `panelframe${empty ? ' empty' : ''}` }),
    { over, start, done } = covering()
  if (empty)
    el.append(
      h('div', {}, h('b', {}, 'Empty panel'), onChoose ? h('button', { onclick: onChoose }, 'Choose a view') : null),
    )
  else if (unknown) el.append(`no view called ${unknown}`)
  else {
    el.append(view, over)
    start()
    if (bar) {
      seat(view, bar, at)
      el.append(bar.el)
    }
  }
  into?.append(el)
  return {
    el,
    cover: { start, done },
    set() {},
    dispose() {
      done()
      bar?.dispose()
      el.remove()
    },
  }
}
