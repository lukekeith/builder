// Outline: what is being edited, marked on the page it is on: a blue line round it, and everything else dark. A press
// on the dark leaves. The dark is a thing of its own with a hole where that is, so a press on it is caught there even
// where something that would take it is underneath.
//   outline(into, { around, onLeave, look, onPlace }) → { el, set(props), dispose() }
//     around   the element the line goes round, followed as it changes size
//     look     one of LOOKS: a panel, over everything on the page; or the page's own (page), under its dialogs
//     onPlace  told where the line is each time it is placed, for what hangs on it: (its box)
import { h, names } from '../../el.js'

export const LOOKS = { panel: '', page: 'outline-page' }
/**
 * @param {any} into
 * @param {{ around?: any, look?: string, onLeave?: () => void, onPlace?: (box: DOMRect) => void }} [props]
 */
export function outline(into, props = {}) {
  let p = { look: 'panel', ...props }
  const doc = into.ownerDocument,
    win = doc.defaultView
  const el = h('div', { class: names('outline', LOOKS, p.look) }),
    off = h('div', { class: `outline-off${p.look === 'page' ? ' outline-page-off' : ''}` })
  into.append(off, el)
  const place = () => {
    const r = p.around.getBoundingClientRect(),
      o = off.getBoundingClientRect(), // the page, or a box on it that holds what is fixed
      x = r.left - o.left,
      y = r.top - o.top,
      X = x + r.width,
      Y = y + r.height
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${r.width}px`, height: `${r.height}px` })
    off.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x}px ${y}px, ${X}px ${y}px, ${X}px ${Y}px, ${x}px ${Y}px, ${x}px ${y}px)`
    p.onPlace?.(r)
  }
  place()
  void el.offsetWidth
  el.classList.add('in')
  const watch = new win.ResizeObserver(place)
  watch.observe(p.around)
  watch.observe(doc.documentElement)
  // once the press is over: gone any sooner, the letting go would be for what is under it
  off.addEventListener('click', () => p.onLeave?.())
  return {
    el,
    set(more) {
      p = { ...p, ...more }
      place()
    },
    dispose() {
      watch.disconnect()
      off.remove()
      el.classList.remove('in')
      win.setTimeout(() => el.remove(), 180)
    },
  }
}
